import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  resolveEffectivePrompt,
  SUPPORTED_LANGUAGES,
  type AppStatePayload,
  type PluginSettings,
} from '../shared/types.js';
import type { AntigravityRoots } from '../core/paths.js';
import { scanCommands } from '../core/scanner.js';
import { TranslatorStore } from '../core/store.js';
import {
  applyCustomTranslations,
  restoreCommands,
  switchTargetLanguage,
  syncCommands,
} from '../core/sync.js';
import {
  defaultHttpClient,
  testProviderConnection,
  type HttpClientFn,
} from '../core/translator.js';

export const APP_URI = 'ui://slash-translator/app.html';
export const APP_MIME_TYPE = 'text/html;profile=mcp-app';

const APP_ONLY_META = {
  ui: {
    visibility: ['app'],
  },
} as const;

const ENTRYPOINT_META = {
  ui: {
    resourceUri: APP_URI,
  },
  'com.google.antigravity/ui': {
    entrypoints: [
      { type: 'global', title: '命令翻译' },
      { type: 'aux_pane', title: '命令翻译' },
    ],
  },
} as const;

const SettingsPatchSchema = z.object({
  targetLanguage: z.string().min(2).max(24).optional(),
  uiLocale: z.enum(['follow-target', 'zh-CN', 'zh-TW', 'en', 'ja', 'ko']).optional(),
  autoTranslate: z.boolean().optional(),
  autoTranslateOnLanguageSwitch: z.boolean().optional(),
  style: z.enum(['pure', 'bilingual']).optional(),
  compactMenuMode: z.boolean().optional(),
  summarizeMode: z.boolean().optional(),
  customPrompt: z.string().max(4000).optional(),
  includePluginSkills: z.boolean().optional(),
  includeGlobalSkills: z.boolean().optional(),
  includeWorkspaceSkills: z.boolean().optional(),
  includeWorkflows: z.boolean().optional(),
  includeBuiltinSkills: z.boolean().optional(),
  provider: z
    .enum(['auto', 'bing-free', 'google-free', 'llm-gemini', 'llm-openai', 'agent'])
    .optional(),
  geminiApiKey: z.string().optional(),
  geminiModel: z.string().optional(),
  openaiBaseUrl: z.string().optional(),
  openaiApiKey: z.string().optional(),
  openaiModel: z.string().optional(),
  proxyUrl: z.string().optional(),
  excludedPlugins: z.array(z.string()).optional(),
  excludedCommands: z.array(z.string()).optional(),
  knownWorkspaces: z.array(z.string()).optional(),
  notifyOnSessionStart: z.boolean().optional(),
});

export interface CreateServerOptions {
  dataDir?: string;
  htmlPath?: string;
  roots?: Partial<AntigravityRoots>;
  httpClient?: HttpClientFn;
}

function resolveDefaultHtmlPath(): string {
  const envHtml = (process.env.SLASH_TRANSLATOR_APP_HTML || '').trim();
  if (envHtml && existsSync(envHtml)) return envHtml;
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(here, 'app.html'),
    resolve(here, '..', '..', 'dist', 'app.html'),
  ];
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  return candidates[0];
}

export function buildAppState(
  store: TranslatorStore,
  roots?: Partial<AntigravityRoots>,
  extraWorkspaces?: string[],
): AppStatePayload {
  const settings = store.getSettings();
  const manifest = store.getManifest();
  const cacheMap = store.getCacheMap();
  const { commands, stats } = scanCommands({
    roots,
    extraWorkspaces,
    settings,
    manifest,
    cacheMap,
  });
  const { status: watcherStatus, running: watcherRunning } = store.getWatcherStatus();
  const logs = store.getLogs().slice(0, 60);

  return {
    commands,
    stats,
    settings,
    watcherStatus,
    watcherRunning,
    logs,
    cacheCount: Object.keys(cacheMap).length,
    supportedLanguages: SUPPORTED_LANGUAGES,
    lastSyncedAt: new Date().toISOString(),
  };
}

function maskSettingsForModel(settings: PluginSettings): PluginSettings {
  return {
    ...settings,
    geminiApiKey: settings.geminiApiKey ? '***configured***' : '',
    openaiApiKey: settings.openaiApiKey ? '***configured***' : '',
  };
}

export function createSlashTranslatorServer(options: CreateServerOptions = {}): McpServer {
  const store = new TranslatorStore(options.dataDir);
  const htmlPath = options.htmlPath ?? resolveDefaultHtmlPath();
  const httpClient = options.httpClient ?? defaultHttpClient;

  const server = new McpServer({
    name: 'slash-translator',
    version: '0.1.0',
  });

  // UI Resource
  server.registerResource(
    'slash-translator-app',
    APP_URI,
    {
      title: 'Slash Translator Panel',
      description: 'Visual multilingual management panel for Antigravity slash command descriptions.',
      mimeType: APP_MIME_TYPE,
      _meta: {
        ui: {
          prefersBorder: false,
        },
      },
    },
    async () => {
      const html = existsSync(htmlPath)
        ? await readFile(htmlPath, 'utf8')
        : '<!doctype html><html><body><p>slash-translator UI bundle missing. Run npm run build.</p></body></html>';
      return {
        contents: [
          {
            uri: APP_URI,
            mimeType: APP_MIME_TYPE,
            text: html,
          },
        ],
      };
    },
  );

  // =========================================================================
  // Model-visible tools
  // =========================================================================

  server.registerTool(
    'open_slash_translator',
    {
      title: '命令翻译面板',
      description:
        'Open the Slash Command Translator visual panel to switch target language, inspect all / command descriptions across plugins/skills/built-ins, translate, refine, or restore originals.',
      inputSchema: {
        workspacePaths: z.array(z.string()).optional(),
      },
      _meta: ENTRYPOINT_META,
    },
    async (args) => {
      if (args.workspacePaths?.length) {
        store.registerWorkspaces(args.workspacePaths);
      }
      const state = buildAppState(store, options.roots, args.workspacePaths);
      return {
        content: [
          {
            type: 'text',
            text: `已打开「命令提示翻译」面板（目标语言：${state.settings.targetLanguage}；共发现 ${state.stats.total} 条命令：已翻译 ${state.stats.translated}、原生目标语言 ${state.stats.alreadyTarget}、待处理 ${state.stats.needsAttention}、已排除 ${state.stats.excluded}）。`,
          },
        ],
        structuredContent: state as unknown as Record<string, unknown>,
      };
    },
  );

  server.registerTool(
    'scan_commands',
    {
      title: 'Scan Slash Commands',
      description:
        'Scan Antigravity plugins, global skills, workspace skills, workflows, and built-in skills and report their translation status.',
      inputSchema: {
        workspacePaths: z.array(z.string()).optional(),
        onlyNeedsAttention: z.boolean().optional(),
      },
    },
    async (args) => {
      if (args.workspacePaths?.length) {
        store.registerWorkspaces(args.workspacePaths);
      }
      const state = buildAppState(store, options.roots, args.workspacePaths);
      const list = args.onlyNeedsAttention
        ? state.commands.filter(
            (c) =>
              c.status === 'pending' ||
              c.status === 'upstream-updated' ||
              c.status === 'builtin-reset' ||
              c.status === 'error',
          )
        : state.commands;

      const summary = {
        targetLanguage: state.settings.targetLanguage,
        provider: state.settings.provider,
        stats: state.stats,
        commands: list.map((c) => ({
          id: c.id,
          commandName: c.commandName,
          sourceType: c.sourceType,
          plugin: c.pluginDisplayName || c.pluginName || c.pluginDir || null,
          status: c.status,
          locked: c.locked,
          currentDescription: c.currentDescription,
          originalDescription: c.originalDescription,
        })),
      };

      return {
        content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }],
      };
    },
  );

  server.registerTool(
    'switch_language',
    {
      title: 'Switch Target Language',
      description:
        'Switch the target translation language (e.g. zh-CN, zh-TW, en, ja, ko, es, fr, de, ru, pt) and optionally sync all slash commands immediately using original backups & multi-language cache.',
      inputSchema: {
        targetLanguage: z.string().min(2).max(24),
        autoTranslate: z.boolean().optional(),
        workspacePaths: z.array(z.string()).optional(),
      },
    },
    async (args) => {
      if (args.workspacePaths?.length) {
        store.registerWorkspaces(args.workspacePaths);
      }
      const { settings, syncResult } = await switchTargetLanguage({
        store,
        targetLanguage: args.targetLanguage,
        autoTranslate: args.autoTranslate,
        roots: options.roots,
        extraWorkspaces: args.workspacePaths,
        httpClient,
      });
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              { targetLanguage: settings.targetLanguage, syncResult },
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  server.registerTool(
    'translate_commands',
    {
      title: 'Translate Slash Commands',
      description:
        'Automatically translate pending (or specified) slash command descriptions using the configured translation provider and local cache.',
      inputSchema: {
        commandIds: z.array(z.string()).optional(),
        force: z.boolean().optional(),
        targetLanguage: z.string().optional(),
        workspacePaths: z.array(z.string()).optional(),
      },
    },
    async (args) => {
      if (args.workspacePaths?.length) {
        store.registerWorkspaces(args.workspacePaths);
      }
      if (args.targetLanguage) {
        store.saveSettings({ targetLanguage: args.targetLanguage });
      }
      const syncResult = await syncCommands({
        store,
        roots: options.roots,
        extraWorkspaces: args.workspacePaths,
        commandIds: args.commandIds,
        force: args.force,
        httpClient,
      });
      return {
        content: [{ type: 'text', text: JSON.stringify(syncResult, null, 2) }],
      };
    },
  );

  server.registerTool(
    'apply_translations',
    {
      title: 'Apply AI Translations',
      description:
        'Safely patch SKILL.md frontmatter descriptions with high-quality AI-authored translations, preserving original backups and multi-language cache.',
      inputSchema: {
        items: z.array(
          z.object({
            id: z.string().min(1),
            description: z.string().min(1),
          }),
        ),
        lock: z.boolean().optional(),
      },
    },
    async (args) => {
      const res = applyCustomTranslations({
        store,
        items: args.items,
        source: 'agent',
        lock: args.lock ?? false,
        roots: options.roots,
      });
      return {
        content: [{ type: 'text', text: JSON.stringify(res, null, 2) }],
      };
    },
  );

  server.registerTool(
    'restore_commands',
    {
      title: 'Restore Original Descriptions',
      description:
        'Restore specified slash commands (or all translated commands when all=true) back to their byte-exact original YAML frontmatter descriptions.',
      inputSchema: {
        commandIds: z.array(z.string()).optional(),
        all: z.boolean().optional(),
      },
    },
    async (args) => {
      const res = restoreCommands({
        store,
        commandIds: args.commandIds,
        all: args.all,
        roots: options.roots,
      });
      return {
        content: [{ type: 'text', text: JSON.stringify(res, null, 2) }],
      };
    },
  );

  server.registerTool(
    'get_settings',
    {
      title: 'Get Translator Settings',
      description: 'Read current slash-translator configuration (API keys masked).',
      inputSchema: {},
    },
    async () => {
      const raw = store.getSettings();
      const settings = maskSettingsForModel(raw);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                ...settings,
                effectivePrompt: resolveEffectivePrompt(raw),
              },
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  server.registerTool(
    'update_settings',
    {
      title: 'Update Translator Settings',
      description: 'Update slash-translator configuration (target language, style, scope, provider, exclusions).',
      inputSchema: SettingsPatchSchema.shape,
    },
    async (args) => {
      const updated = store.saveSettings(args);
      return {
        content: [
          { type: 'text', text: JSON.stringify(maskSettingsForModel(updated), null, 2) },
        ],
      };
    },
  );

  // =========================================================================
  // App-only tools (called directly by the MCP App UI)
  // =========================================================================

  server.registerTool(
    'app_get_state',
    {
      title: 'App Get State',
      inputSchema: {},
      _meta: APP_ONLY_META,
    },
    async () => {
      const state = buildAppState(store, options.roots);
      return {
        content: [{ type: 'text', text: 'ok' }],
        structuredContent: state as unknown as Record<string, unknown>,
      };
    },
  );

  server.registerTool(
    'app_rescan',
    {
      title: 'App Rescan',
      inputSchema: {},
      _meta: APP_ONLY_META,
    },
    async () => {
      const state = buildAppState(store, options.roots);
      return {
        content: [{ type: 'text', text: 'ok' }],
        structuredContent: state as unknown as Record<string, unknown>,
      };
    },
  );

  server.registerTool(
    'app_switch_language',
    {
      title: 'App Switch Language',
      inputSchema: {
        targetLanguage: z.string().min(2).max(24),
        autoTranslate: z.boolean().optional(),
      },
      _meta: APP_ONLY_META,
    },
    async (args) => {
      const { syncResult } = await switchTargetLanguage({
        store,
        targetLanguage: args.targetLanguage,
        autoTranslate: args.autoTranslate,
        roots: options.roots,
        httpClient,
      });
      const state = buildAppState(store, options.roots);
      return {
        content: [{ type: 'text', text: 'ok' }],
        structuredContent: {
          state,
          syncResult,
        },
      };
    },
  );

  server.registerTool(
    'app_translate',
    {
      title: 'App Translate',
      inputSchema: {
        commandIds: z.array(z.string()).optional(),
        force: z.boolean().optional(),
      },
      _meta: APP_ONLY_META,
    },
    async (args) => {
      const syncResult = await syncCommands({
        store,
        roots: options.roots,
        commandIds: args.commandIds,
        force: args.force,
        httpClient,
      });
      const state = buildAppState(store, options.roots);
      return {
        content: [{ type: 'text', text: 'ok' }],
        structuredContent: {
          state,
          syncResult,
        },
      };
    },
  );

  server.registerTool(
    'app_edit_translation',
    {
      title: 'App Edit Translation',
      inputSchema: {
        id: z.string().min(1),
        description: z.string().min(1),
        lock: z.boolean().optional(),
      },
      _meta: APP_ONLY_META,
    },
    async (args) => {
      const editResult = applyCustomTranslations({
        store,
        items: [{ id: args.id, description: args.description }],
        source: 'manual',
        lock: args.lock ?? true,
        roots: options.roots,
      });
      const state = buildAppState(store, options.roots);
      return {
        content: [{ type: 'text', text: 'ok' }],
        structuredContent: {
          state,
          editResult,
        },
      };
    },
  );

  server.registerTool(
    'app_restore',
    {
      title: 'App Restore',
      inputSchema: {
        commandIds: z.array(z.string()).optional(),
        all: z.boolean().optional(),
      },
      _meta: APP_ONLY_META,
    },
    async (args) => {
      const restoreResult = restoreCommands({
        store,
        commandIds: args.commandIds,
        all: args.all,
        roots: options.roots,
      });
      const state = buildAppState(store, options.roots);
      return {
        content: [{ type: 'text', text: 'ok' }],
        structuredContent: {
          state,
          restoreResult,
        },
      };
    },
  );

  server.registerTool(
    'app_toggle_exclude',
    {
      title: 'App Toggle Exclude',
      inputSchema: {
        kind: z.enum(['command', 'plugin']),
        name: z.string().min(1),
      },
      _meta: APP_ONLY_META,
    },
    async (args) => {
      const current = store.getSettings();
      const key = args.kind === 'plugin' ? 'excludedPlugins' : 'excludedCommands';
      const list = [...current[key]];
      const idx = list.findIndex((s) => s.toLowerCase() === args.name.toLowerCase());
      if (idx >= 0) {
        list.splice(idx, 1);
      } else {
        list.push(args.name);
      }
      store.saveSettings({ [key]: list });
      const state = buildAppState(store, options.roots);
      return {
        content: [{ type: 'text', text: 'ok' }],
        structuredContent: { state },
      };
    },
  );

  server.registerTool(
    'app_toggle_lock',
    {
      title: 'App Toggle Lock',
      inputSchema: {
        id: z.string().min(1),
      },
      _meta: APP_ONLY_META,
    },
    async (args) => {
      const manifest = store.getManifest();
      const rec = manifest[args.id];
      if (rec) {
        store.upsertManifestRecords([
          { ...rec, locked: !rec.locked, updatedAt: new Date().toISOString() },
        ]);
      }
      const state = buildAppState(store, options.roots);
      return {
        content: [{ type: 'text', text: 'ok' }],
        structuredContent: { state },
      };
    },
  );

  server.registerTool(
    'app_update_settings',
    {
      title: 'App Update Settings',
      inputSchema: SettingsPatchSchema.shape,
      _meta: APP_ONLY_META,
    },
    async (args) => {
      store.saveSettings(args);
      const state = buildAppState(store, options.roots);
      return {
        content: [{ type: 'text', text: 'ok' }],
        structuredContent: { state },
      };
    },
  );

  server.registerTool(
    'app_test_provider',
    {
      title: 'App Test Provider',
      inputSchema: {
        overrides: SettingsPatchSchema.optional(),
      },
      _meta: APP_ONLY_META,
    },
    async (args) => {
      const merged: PluginSettings = {
        ...store.getSettings(),
        ...(args.overrides ?? {}),
      };
      const result = await testProviderConnection(merged, httpClient);
      return {
        content: [{ type: 'text', text: 'ok' }],
        structuredContent: result as unknown as Record<string, unknown>,
      };
    },
  );

  server.registerTool(
    'app_clear_cache',
    {
      title: 'App Clear Cache',
      inputSchema: {},
      _meta: APP_ONLY_META,
    },
    async () => {
      const cleared = store.clearCache();
      const state = buildAppState(store, options.roots);
      return {
        content: [{ type: 'text', text: 'ok' }],
        structuredContent: { cleared, state },
      };
    },
  );

  return server;
}

function parseCliDataDir(argv: string[]): string | undefined {
  for (const arg of argv) {
    if (arg.startsWith('--data-dir=')) {
      return arg.slice('--data-dir='.length);
    }
  }
  return undefined;
}

const isDirectRun =
  typeof process.argv[1] === 'string' &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  const dataDir = parseCliDataDir(process.argv.slice(2));
  const server = createSlashTranslatorServer({ dataDir });
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
