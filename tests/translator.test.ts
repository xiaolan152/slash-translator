import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  resolveEffectivePrompt,
} from '../src/shared/types.js';
import {
  buildLlmSystemPrompt,
  clearBingTokenCache,
  protectTechnicalTokens,
  restoreTechnicalTokens,
  sanitizeErrorBody,
  translateBatch,
  type HttpClientFn,
} from '../src/core/translator.js';

beforeEach(() => {
  clearBingTokenCache();
});

describe('translator', () => {
  it('protects and restores inline code, URIs, and slash commands', () => {
    const original = 'Run `/plan` with `npm test` and open sidecar://demo/app/ for details.';
    const { masked, tokens } = protectTechnicalTokens(original);
    expect(masked).not.toContain('`/plan`');
    expect(masked).not.toContain('`npm test`');
    expect(masked).not.toContain('sidecar://demo/app/');
    expect(tokens.length).toBeGreaterThanOrEqual(3);

    const restored = restoreTechnicalTokens(`运行 ${masked} 查看详情。`, tokens);
    expect(restored).toContain('`/plan`');
    expect(restored).toContain('`npm test`');
    expect(restored).toContain('sidecar://demo/app/');
  });

  it('uses Google clients5 batch primary and falls back to gtx, Bing, and MyMemory cleanly', async () => {
    // Case 1: clients5 succeeds in batch
    const clients5Mock: HttpClientFn = async (url) => {
      if (url.includes('clients5.google.com')) {
        return {
          status: 200,
          text: JSON.stringify([['自动翻译命令提示', 'en']]),
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    };
    const r1 = await translateBatch(
      [{ id: 'c1', text: 'Automatically translate slash commands' }],
      'zh-CN',
      { ...DEFAULT_SETTINGS, provider: 'auto' },
      clients5Mock,
    );
    expect(r1.engine).toBe('google-free');
    expect(r1.translations.c1).toBe('自动翻译命令提示');

    // Case 2: clients5 + gtx + Bing all fail -> MyMemory fallback succeeds!
    const fallbackMock: HttpClientFn = async (url) => {
      if (url.includes('clients5.google.com') || url.includes('translate.googleapis.com')) {
        return { status: 429, text: '<html><head><title>Sorry</title></head><body>Too many requests</body></html>' };
      }
      if (url.includes('edge.microsoft.com/translate/auth')) {
        return { status: 404, text: 'Not found' };
      }
      if (url.includes('api.mymemory.translated.net')) {
        return {
          status: 200,
          text: JSON.stringify({
            responseStatus: 200,
            responseData: { translatedText: 'MyMemory 兜底翻译' },
          }),
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const r2 = await translateBatch(
      [{ id: 'c1', text: 'Automatically translate slash commands' }],
      'zh-CN',
      { ...DEFAULT_SETTINGS, provider: 'auto' },
      fallbackMock,
    );
    expect(r2.engine).toBe('mymemory-free');
    expect(r2.translations.c1).toBe('MyMemory 兜底翻译');

    expect(
      sanitizeErrorBody('<html><style>body{color:red}</style><body>Rate limited</body></html>'),
    ).toBe('Rate limited');
  });

  it('batches via Bing free endpoint with proper language code mapping', async () => {
    let seenToParam = '';
    const mockHttp: HttpClientFn = async (url) => {
      if (url.includes('edge.microsoft.com/translate/auth')) {
        return { status: 200, text: 'fake-jwt-token' };
      }
      if (url.includes('api-edge.cognitive.microsofttranslator.com')) {
        seenToParam = new URL(url).searchParams.get('to') || '';
        return {
          status: 200,
          text: JSON.stringify([
            { translations: [{ text: '翻譯後的說明 XTOK0X' }] },
          ]),
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const res = await translateBatch(
      [{ id: 'c1', text: 'Translated description `SKILL.md`' }],
      'zh-TW',
      { ...DEFAULT_SETTINGS, provider: 'bing-free' },
      mockHttp,
    );

    expect(seenToParam).toBe('zh-Hant');
    expect(res.engine).toBe('bing-free');
    expect(res.translations.c1).toBe('翻譯後的說明 `SKILL.md`');
  });

  it('supports Gemini and OpenAI-compatible LLM JSON batch translation', async () => {
    const geminiMock: HttpClientFn = async () => ({
      status: 200,
      text: JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    translations: [{ id: 'a', text: 'Gemini 精翻结果' }],
                  }),
                },
              ],
            },
          },
        ],
      }),
    });

    const gRes = await translateBatch(
      [{ id: 'a', text: 'Audit accessibility' }],
      'zh-CN',
      { ...DEFAULT_SETTINGS, provider: 'llm-gemini', geminiApiKey: 'test-key' },
      geminiMock,
    );
    expect(gRes.engine).toBe('llm-gemini');
    expect(gRes.translations.a).toBe('Gemini 精翻结果');

    const openaiMock: HttpClientFn = async () => ({
      status: 200,
      text: JSON.stringify({
        choices: [
          {
            message: {
              content: '```json\n{"translations":[{"id":"a","text":"OpenAI 精翻结果"}]}\n```',
            },
          },
        ],
      }),
    });

    const oRes = await translateBatch(
      [{ id: 'a', text: 'Audit accessibility' }],
      'zh-CN',
      { ...DEFAULT_SETTINGS, provider: 'llm-openai', openaiApiKey: 'sk-test' },
      openaiMock,
    );
    expect(oRes.engine).toBe('llm-openai');
    expect(oRes.translations.a).toBe('OpenAI 精翻结果');
  });

  it('resolves default, compact-menu, summarize, and custom prompts while enforcing JSON output contract', () => {
    expect(DEFAULT_SETTINGS.compactMenuMode).toBe(false);
    expect(DEFAULT_SETTINGS.summarizeMode).toBe(false);
    expect(DEFAULT_SETTINGS.customPrompt).toBe('');

    const std = resolveEffectivePrompt({
      compactMenuMode: false,
      summarizeMode: false,
      customPrompt: '',
      targetLanguage: 'zh-CN',
    });
    expect(std).toContain('简体中文');
    expect(std).not.toContain('4-8 character');

    const compact = resolveEffectivePrompt({
      compactMenuMode: true,
      summarizeMode: false,
      customPrompt: '',
      targetLanguage: 'zh-CN',
    });
    expect(compact).toContain('4-8 character');

    const summarized = resolveEffectivePrompt({
      compactMenuMode: false,
      summarizeMode: true,
      customPrompt: '',
      targetLanguage: 'zh-CN',
    });
    expect(summarized).toContain('1-3 crisp, easy-to-understand sentences');

    const compactSummarized = resolveEffectivePrompt({
      compactMenuMode: true,
      summarizeMode: true,
      customPrompt: '',
      targetLanguage: 'zh-CN',
    });
    expect(compactSummarized).toContain('4-8 character');
    expect(compactSummarized).toContain('1-2 crisp, easy-to-understand sentences');

    const customWithBoth = buildLlmSystemPrompt('ja', {
      compactMenuMode: true,
      summarizeMode: true,
      customPrompt: 'Translate concisely into {{language}} [{{code}}] using polite tone.',
      targetLanguage: 'ja',
    });
    expect(customWithBoth).toContain('日本語');
    expect(customWithBoth).toContain('[ja]');
    expect(customWithBoth).toContain('[Summarize Mode Enabled]');
    expect(customWithBoth).toContain('[Compact Menu Mode Enabled]');
    expect(customWithBoth).toContain('Return STRICT JSON only');
  });
});
