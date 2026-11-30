import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, describe, expect, it } from 'vitest';
import type { AntigravityRoots } from '../src/core/paths.js';
import { APP_URI, createSlashTranslatorServer } from '../src/server/index.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('MCP server smoke test', () => {
  it('registers UI resource, model tools, and app-only tools and handles language switch', async () => {
    const root = mkdtempSync(join(tmpdir(), 'st-mcp-'));
    tempDirs.push(root);
    const htmlPath = join(root, 'app.html');
    writeFileSync(htmlPath, '<!doctype html><html><body>OK</body></html>');

    const pluginsDir = join(root, 'plugins');
    mkdirSync(join(pluginsDir, 'sample', 'skills', 'hello'), { recursive: true });
    writeFileSync(
      join(pluginsDir, 'sample', 'skills', 'hello', 'SKILL.md'),
      '---\nname: hello\ndescription: Say hello to the user.\n---\n# Hello\n',
    );

    const roots: Partial<AntigravityRoots> = {
      homeDir: root,
      geminiDir: root,
      configDir: root,
      pluginsDir,
      globalSkillsDir: join(root, 'skills'),
      globalWorkflowsDirs: [],
      builtinSkillsDir: join(root, 'builtin-skills'),
      builtinPluginsDir: join(root, 'builtin-plugins'),
      configJsonPath: join(root, 'config.json'),
    };

    const server = createSlashTranslatorServer({
      dataDir: join(root, 'data'),
      htmlPath,
      roots,
    });
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    const tools = await client.listTools();
    const names = tools.tools.map((t) => t.name);
    expect(names).toContain('open_slash_translator');
    expect(names).toContain('scan_commands');
    expect(names).toContain('switch_language');
    expect(names).toContain('app_switch_language');
    expect(names).toContain('apply_translations');
    expect(names).toContain('restore_commands');

    const resource = await client.readResource({ uri: APP_URI });
    expect(resource.contents[0].mimeType).toBe('text/html;profile=mcp-app');

    const openRes = await client.callTool({ name: 'open_slash_translator', arguments: {} });
    const sc = openRes.structuredContent as { commands: Array<{ id: string; commandName: string }> };
    expect(sc.commands).toHaveLength(1);
    expect(sc.commands[0].commandName).toBe('hello');

    // Apply AI translation
    const applyRes = await client.callTool({
      name: 'apply_translations',
      arguments: {
        items: [{ id: sc.commands[0].id, description: '向用户打招呼。' }],
      },
    });
    expect(applyRes.isError).not.toBe(true);

    // Persist compactMenuMode & summarizeMode via app_update_settings and verify persistence
    const saveSettingsRes = await client.callTool({
      name: 'app_update_settings',
      arguments: { compactMenuMode: true, summarizeMode: true, customPrompt: 'My {{language}} prompt' },
    });
    const savedState = (saveSettingsRes.structuredContent as { state: { settings: { compactMenuMode: boolean; summarizeMode: boolean; customPrompt: string } } }).state;
    expect(savedState.settings.compactMenuMode).toBe(true);
    expect(savedState.settings.summarizeMode).toBe(true);
    expect(savedState.settings.customPrompt).toBe('My {{language}} prompt');

    const rereadRes = await client.callTool({ name: 'app_get_state', arguments: {} });
    const reread = rereadRes.structuredContent as { settings: { compactMenuMode: boolean; summarizeMode: boolean; customPrompt: string } };
    expect(reread.settings.compactMenuMode).toBe(true);
    expect(reread.settings.summarizeMode).toBe(true);
    expect(reread.settings.customPrompt).toBe('My {{language}} prompt');

    // Restore all via app_restore({ all: true })
    const restoreRes = await client.callTool({
      name: 'app_restore',
      arguments: { all: true },
    });
    const restored = restoreRes.structuredContent as {
      restoreResult: { restored: number };
      state: { commands: Array<{ currentDescription: string }> };
    };
    expect(restored.restoreResult.restored).toBe(1);
    expect(restored.state.commands[0].currentDescription).toBe('Say hello to the user.');

    // Switch language to English via app_switch_language -> restores native EN without network!
    const switchRes = await client.callTool({
      name: 'app_switch_language',
      arguments: { targetLanguage: 'en', autoTranslate: false },
    });
    const switched = switchRes.structuredContent as {
      state: { settings: { targetLanguage: string }; commands: Array<{ currentDescription: string }> };
    };
    expect(switched.state.settings.targetLanguage).toBe('en');
    expect(switched.state.commands[0].currentDescription).toBe('Say hello to the user.');

    await client.close();
    await server.close();
  });
});
