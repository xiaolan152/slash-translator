import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/shared/types.js';
import { scanCommands } from '../src/core/scanner.js';
import type { AntigravityRoots } from '../src/core/paths.js';

const tempDirs: string[] = [];

function makeFakeEnv(): { roots: AntigravityRoots; workspace: string } {
  const root = mkdtempSync(join(tmpdir(), 'st-scan-'));
  tempDirs.push(root);
  const configDir = join(root, '.gemini', 'config');
  const pluginsDir = join(configDir, 'plugins');
  const globalSkillsDir = join(configDir, 'skills');
  const builtinSkillsDir = join(root, '.gemini', 'antigravity', 'builtin', 'skills');
  const builtinPluginsDir = join(root, '.gemini', 'antigravity', 'builtin', 'plugins');
  const workspace = join(root, 'my-workspace');

  // Plugin skill (EN)
  mkdirSync(join(pluginsDir, 'demo-plugin', 'skills', 'en-cmd'), { recursive: true });
  writeFileSync(
    join(pluginsDir, 'demo-plugin', 'plugin.json'),
    JSON.stringify({ name: 'demo-plugin', displayName: 'Demo Plugin' }),
  );
  writeFileSync(
    join(pluginsDir, 'demo-plugin', 'skills', 'en-cmd', 'SKILL.md'),
    '---\nname: en-cmd\ndescription: Run automated performance audits on web pages.\n---\n# Body\n',
  );

  // Plugin skill (already ZH)
  mkdirSync(join(pluginsDir, 'cn-plugin', 'skills', 'cn-cmd'), { recursive: true });
  writeFileSync(
    join(pluginsDir, 'cn-plugin', 'plugin.json'),
    JSON.stringify({ name: 'cn-plugin' }),
  );
  writeFileSync(
    join(pluginsDir, 'cn-plugin', 'skills', 'cn-cmd', 'SKILL.md'),
    '---\nname: cn-cmd\ndescription: 打开侧边栏文档预览工作台，支持 PDF 与 Office 实时渲染。\n---\n# Body\n',
  );

  // Self plugin (must be auto-excluded)
  mkdirSync(join(pluginsDir, 'slash-translator', 'skills', 'slash-translator'), { recursive: true });
  writeFileSync(
    join(pluginsDir, 'slash-translator', 'skills', 'slash-translator', 'SKILL.md'),
    '---\nname: slash-translator\ndescription: Self skill\n---\n',
  );

  // Global standalone skill
  mkdirSync(join(globalSkillsDir, 'global-en'), { recursive: true });
  writeFileSync(
    join(globalSkillsDir, 'global-en', 'SKILL.md'),
    '---\nname: global-en\ndescription: Generates a visual HTML explanation page.\n---\n',
  );

  // Workspace skill
  mkdirSync(join(workspace, '.agents', 'skills', 'ws-cmd'), { recursive: true });
  writeFileSync(
    join(workspace, '.agents', 'skills', 'ws-cmd', 'SKILL.md'),
    '---\nname: ws-cmd\ndescription: Deploy staging environment for this repository.\n---\n',
  );

  // Built-in skill
  mkdirSync(join(builtinSkillsDir, 'builtin-cmd'), { recursive: true });
  writeFileSync(
    join(builtinSkillsDir, 'builtin-cmd', 'SKILL.md'),
    '---\nname: builtin-cmd\ndescription: Manage Antigravity plugins and lifecycle settings.\n---\n',
  );

  return {
    roots: {
      homeDir: root,
      geminiDir: join(root, '.gemini'),
      configDir,
      pluginsDir,
      globalSkillsDir,
      globalWorkflowsDirs: [join(configDir, 'workflows')],
      builtinSkillsDir,
      builtinPluginsDir,
      configJsonPath: join(configDir, 'config.json'),
    },
    workspace,
  };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('scanner', () => {
  it('discovers plugin, global, workspace, and built-in skills and classifies statuses', () => {
    const { roots, workspace } = makeFakeEnv();
    const { commands, stats } = scanCommands({
      roots,
      extraWorkspaces: [workspace],
      settings: { ...DEFAULT_SETTINGS, targetLanguage: 'zh-CN' },
      manifest: {},
      cacheMap: {},
    });

    const byName = new Map(commands.map((c) => [c.commandName, c]));
    expect(byName.get('en-cmd')?.status).toBe('pending');
    expect(byName.get('en-cmd')?.pluginDisplayName).toBe('Demo Plugin');
    expect(byName.get('cn-cmd')?.status).toBe('already-target');
    expect(byName.get('slash-translator')?.status).toBe('excluded');
    expect(byName.get('global-en')?.sourceType).toBe('global-skill');
    expect(byName.get('ws-cmd')?.sourceType).toBe('workspace-skill');
    expect(byName.get('builtin-cmd')?.sourceType).toBe('builtin-skill');

    expect(stats.total).toBe(6);
    expect(stats.alreadyTarget).toBe(1);
    expect(stats.excluded).toBe(1);
    expect(stats.pending).toBe(4);
  });

  it('skips built-in skills when includeBuiltinSkills is false', () => {
    const { roots } = makeFakeEnv();
    const { commands } = scanCommands({
      roots,
      settings: { ...DEFAULT_SETTINGS, includeBuiltinSkills: false },
      manifest: {},
      cacheMap: {},
    });
    expect(commands.some((c) => c.commandName === 'builtin-cmd')).toBe(false);
  });

  it('respects config.json enabled=true overriding plugin.json disabled=true', () => {
    const { roots } = makeFakeEnv();
    writeFileSync(
      join(roots.pluginsDir, 'demo-plugin', 'plugin.json'),
      JSON.stringify({ name: 'demo-plugin', disabled: true }),
    );
    writeFileSync(
      roots.configJsonPath,
      JSON.stringify({ plugins: { 'demo-plugin': { enabled: true } } }),
    );
    const { commands } = scanCommands({
      roots,
      settings: DEFAULT_SETTINGS,
      manifest: {},
      cacheMap: {},
    });
    expect(commands.find((c) => c.commandName === 'en-cmd')?.pluginDisabled).toBe(false);
  });
});
