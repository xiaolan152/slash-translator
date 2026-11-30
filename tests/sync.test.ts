import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseFrontmatter } from '../src/core/frontmatter.js';
import type { AntigravityRoots } from '../src/core/paths.js';
import { scanCommands } from '../src/core/scanner.js';
import { TranslatorStore } from '../src/core/store.js';
import {
  applyCustomTranslations,
  restoreCommands,
  switchTargetLanguage,
  syncCommands,
} from '../src/core/sync.js';
import type { HttpClientFn } from '../src/core/translator.js';

const tempDirs: string[] = [];

function setupWorkspace() {
  const root = mkdtempSync(join(tmpdir(), 'st-sync-'));
  tempDirs.push(root);
  const dataDir = join(root, 'data');
  const configDir = join(root, '.gemini', 'config');
  const pluginsDir = join(configDir, 'plugins');
  const globalSkillsDir = join(configDir, 'skills');
  const builtinSkillsDir = join(root, '.gemini', 'antigravity', 'builtin', 'skills');

  mkdirSync(join(pluginsDir, 'p1', 'skills', 'en-tool'), { recursive: true });
  mkdirSync(join(pluginsDir, 'p2', 'skills', 'cn-tool'), { recursive: true });
  mkdirSync(join(builtinSkillsDir, 'builtin-tool'), { recursive: true });

  const enSkillPath = join(pluginsDir, 'p1', 'skills', 'en-tool', 'SKILL.md');
  const cnSkillPath = join(pluginsDir, 'p2', 'skills', 'cn-tool', 'SKILL.md');
  const builtinPath = join(builtinSkillsDir, 'builtin-tool', 'SKILL.md');

  const enOriginalFile = [
    '---',
    'name: en-tool',
    'description: >-',
    '  Debug Core Web Vitals and optimize LCP.',
    '---',
    '',
    '# EN Tool Body',
  ].join('\n');

  const cnOriginalFile = [
    '---',
    'name: cn-tool',
    'description: 打开侧边栏预览文档和对话轨迹。',
    '---',
    '',
    '# CN Tool Body',
  ].join('\n');

  const builtinOriginalFile = [
    '---',
    'name: builtin-tool',
    'description: Manage Antigravity plugins.',
    '---',
    '',
    '# Builtin Body',
  ].join('\n');

  writeFileSync(enSkillPath, enOriginalFile, 'utf8');
  writeFileSync(cnSkillPath, cnOriginalFile, 'utf8');
  writeFileSync(builtinPath, builtinOriginalFile, 'utf8');

  const roots: AntigravityRoots = {
    homeDir: root,
    geminiDir: join(root, '.gemini'),
    configDir,
    pluginsDir,
    globalSkillsDir,
    globalWorkflowsDirs: [join(configDir, 'workflows')],
    builtinSkillsDir,
    builtinPluginsDir: join(root, '.gemini', 'antigravity', 'builtin', 'plugins'),
    configJsonPath: join(configDir, 'config.json'),
  };

  return {
    store: new TranslatorStore(dataDir),
    roots,
    enSkillPath,
    cnSkillPath,
    builtinPath,
    enOriginalFile,
    cnOriginalFile,
    builtinOriginalFile,
  };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('sync lifecycle and multilingual switching', () => {
  it('translates, switches zh-CN -> ja -> en -> zh-CN from original with instant cache hits, handles resets, and restores byte-identically', async () => {
    const env = setupWorkspace();
    let remoteCalls = 0;

    const mockHttp: HttpClientFn = async (url, opts) => {
      if (url.includes('clients5.google.com')) {
        remoteCalls++;
        const to = new URL(url).searchParams.get('tl') || 'zh-CN';
        const params = new URLSearchParams(opts?.body || '');
        const texts = params.getAll('q');
        return {
          status: 200,
          text: JSON.stringify(
            texts.map((text) => {
              if (to === 'zh-CN') return [`中文译文：${text}`, 'en'];
              if (to === 'ja') return [`日本語訳：${text}`, 'en'];
              if (to === 'en') return ['English version of sidebar preview tool', 'zh-CN'];
              return [`[${to}] ${text}`, 'auto'];
            }),
          ),
        };
      }
      throw new Error(`Unexpected URL ${url}`);
    };

    // 1. Initial sync to zh-CN
    const first = await syncCommands({
      store: env.store,
      roots: env.roots,
      httpClient: mockHttp,
    });
    expect(first.translated).toBe(2); // en-tool & builtin-tool (cn-tool is already zh-CN)
    expect(parseFrontmatter(readFileSync(env.enSkillPath, 'utf8')).description).toContain('中文译文：Debug Core Web Vitals');
    expect(readFileSync(env.cnSkillPath, 'utf8')).toBe(env.cnOriginalFile);

    // 2. Switch to Japanese (ja) -> translates ALL 3 from ORIGINAL text (never double-translated!)
    const toJa = await switchTargetLanguage({
      store: env.store,
      targetLanguage: 'ja',
      roots: env.roots,
      httpClient: mockHttp,
    });
    expect(toJa.syncResult.translated).toBe(3);
    const jaEnDesc = parseFrontmatter(readFileSync(env.enSkillPath, 'utf8')).description!;
    expect(jaEnDesc).toBe('日本語訳：Debug Core Web Vitals and optimize LCP.');
    expect(jaEnDesc).not.toContain('中文译文');

    // 3. Switch to English (en) -> en-tool & builtin-tool restore byte-identically to native EN; cn-tool translates to EN!
    const toEn = await switchTargetLanguage({
      store: env.store,
      targetLanguage: 'en',
      roots: env.roots,
      httpClient: mockHttp,
    });
    expect(toEn.syncResult.restoredToOriginal).toBe(2);
    expect(toEn.syncResult.translated).toBe(1);
    expect(readFileSync(env.enSkillPath, 'utf8')).toBe(env.enOriginalFile);
    expect(readFileSync(env.builtinPath, 'utf8')).toBe(env.builtinOriginalFile);
    expect(parseFrontmatter(readFileSync(env.cnSkillPath, 'utf8')).description).toBe(
      'English version of sidebar preview tool',
    );

    // 4. Switch back to zh-CN -> 0 remote calls! Instant cache hit for EN skills + native restore for CN skill!
    const callsBeforeBack = remoteCalls;
    const backToZh = await switchTargetLanguage({
      store: env.store,
      targetLanguage: 'zh-CN',
      roots: env.roots,
      httpClient: mockHttp,
    });
    expect(remoteCalls).toBe(callsBeforeBack);
    expect(backToZh.syncResult.fromCache).toBe(2);
    expect(backToZh.syncResult.restoredToOriginal).toBe(1);
    expect(readFileSync(env.cnSkillPath, 'utf8')).toBe(env.cnOriginalFile);

    // 5. Simulate Antigravity app update resetting builtin-tool back to English
    writeFileSync(env.builtinPath, env.builtinOriginalFile, 'utf8');
    const afterResetScan = scanCommands({
      roots: env.roots,
      settings: env.store.getSettings(),
      manifest: env.store.getManifest(),
      cacheMap: env.store.getCacheMap(),
    });
    const builtinEntry = afterResetScan.commands.find((c) => c.commandName === 'builtin-tool')!;
    expect(builtinEntry.status).toBe('builtin-reset');

    // Cache-only sync restores it instantly offline!
    const cacheRestore = await syncCommands({
      store: env.store,
      roots: env.roots,
      cacheOnly: true,
    });
    expect(cacheRestore.fromCache).toBe(1);
    expect(parseFrontmatter(readFileSync(env.builtinPath, 'utf8')).description).toContain('中文译文：Manage Antigravity plugins.');

    // 6. Manual edit locks description against background overwrite
    const enEntry = afterResetScan.commands.find((c) => c.commandName === 'en-tool')!;
    const manualRes = applyCustomTranslations({
      store: env.store,
      items: [{ id: enEntry.id, description: '核心网页指标与 LCP 优化调试。' }],
      source: 'manual',
      roots: env.roots,
    });
    expect(manualRes.applied).toBe(1);

    const postManualSync = await syncCommands({
      store: env.store,
      roots: env.roots,
      httpClient: mockHttp,
    });
    expect(postManualSync.translated).toBe(0);
    expect(parseFrontmatter(readFileSync(env.enSkillPath, 'utf8')).description).toBe(
      '核心网页指标与 LCP 优化调试。',
    );

    // 7. Restore all -> byte-exact original files!
    const restoredAll = restoreCommands({
      store: env.store,
      all: true,
      roots: env.roots,
    });
    expect(restoredAll.restored).toBeGreaterThanOrEqual(2);
    expect(readFileSync(env.enSkillPath, 'utf8')).toBe(env.enOriginalFile);
    expect(readFileSync(env.cnSkillPath, 'utf8')).toBe(env.cnOriginalFile);
    expect(readFileSync(env.builtinPath, 'utf8')).toBe(env.builtinOriginalFile);
  });
});
