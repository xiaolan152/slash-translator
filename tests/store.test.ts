import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { TranslatorStore } from '../src/core/store.js';

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'st-store-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('TranslatorStore', () => {
  it('persists settings, manifest, per-language cache, and logs atomically', () => {
    const dir = createTempDir();
    const store = new TranslatorStore(dir);

    const defaults = store.getSettings();
    expect(defaults.targetLanguage).toBe('zh-CN');
    expect(defaults.autoTranslateOnLanguageSwitch).toBe(true);
    expect(defaults.compactMenuMode).toBe(false);
    expect(defaults.summarizeMode).toBe(false);
    expect(defaults.customPrompt).toBe('');

    store.saveSettings({
      targetLanguage: 'ja',
      provider: 'bing-free',
      compactMenuMode: true,
      summarizeMode: true,
      customPrompt: 'Custom {{language}} prompt',
    });
    expect(store.getSettings().targetLanguage).toBe('ja');
    expect(store.getSettings().provider).toBe('bing-free');
    expect(store.getSettings().compactMenuMode).toBe(true);
    expect(store.getSettings().summarizeMode).toBe(true);
    expect(store.getSettings().customPrompt).toBe('Custom {{language}} prompt');

    store.setCachedTranslations([
      {
        originalHash: 'hash1',
        targetLanguage: 'zh-CN',
        style: 'pure',
        compactMenuMode: false,
        summarizeMode: false,
        entry: { translatedText: '中文', engine: 'bing-free', updatedAt: new Date().toISOString() },
      },
      {
        originalHash: 'hash1',
        targetLanguage: 'zh-CN',
        style: 'pure',
        compactMenuMode: true,
        summarizeMode: true,
        entry: { translatedText: '【简】中文总结', engine: 'llm-gemini', updatedAt: new Date().toISOString() },
      },
      {
        originalHash: 'hash1',
        targetLanguage: 'ja',
        style: 'pure',
        entry: { translatedText: '日本語', engine: 'bing-free', updatedAt: new Date().toISOString() },
      },
    ]);

    expect(store.getCachedTranslation('hash1', 'zh-CN', 'pure', false, false)?.translatedText).toBe('中文');
    expect(store.getCachedTranslation('hash1', 'zh-CN', 'pure', true, true)?.translatedText).toBe('【简】中文总结');
    expect(store.getCachedTranslation('hash1', 'ja', 'pure')?.translatedText).toBe('日本語');

    const cleared = store.clearCache();
    expect(cleared).toBe(3);
    expect(store.getCachedTranslation('hash1', 'zh-CN', 'pure')).toBeUndefined();

    store.appendLog({ action: 'translate', summary: 'test log', count: 1 });
    expect(store.getLogs()).toHaveLength(1);
    expect(store.getLogs()[0].summary).toBe('test log');
  });
});
