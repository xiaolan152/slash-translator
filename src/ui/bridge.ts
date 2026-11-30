import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import type { AppStatePayload, PluginSettings, SyncResult } from '../shared/types.js';

export interface TranslatorBridge {
  connect(onInitialState: (state: AppStatePayload) => void): Promise<void>;
  canSendMessage(): boolean;
  getState(): Promise<AppStatePayload>;
  rescan(): Promise<AppStatePayload>;
  switchLanguage(
    targetLanguage: string,
    autoTranslate?: boolean,
  ): Promise<{ state: AppStatePayload; syncResult: SyncResult }>;
  translate(args?: {
    commandIds?: string[];
    force?: boolean;
  }): Promise<{ state: AppStatePayload; syncResult: SyncResult }>;
  editTranslation(
    id: string,
    description: string,
    lock?: boolean,
  ): Promise<{ state: AppStatePayload }>;
  restore(args: {
    commandIds?: string[];
    all?: boolean;
  }): Promise<{ state: AppStatePayload; restoreResult: { restored: number; skipped: number } }>;
  toggleExclude(kind: 'command' | 'plugin', name: string): Promise<AppStatePayload>;
  toggleLock(id: string): Promise<AppStatePayload>;
  updateSettings(patch: Partial<PluginSettings>): Promise<AppStatePayload>;
  testProvider(
    overrides?: Partial<PluginSettings>,
  ): Promise<{ ok: boolean; engine?: string; sample?: string; error?: string }>;
  clearCache(): Promise<{ cleared: number; state: AppStatePayload }>;
  sendRefinePromptToChat(text: string): Promise<void>;
}

function extractStructured<T>(result: { structuredContent?: unknown }): T {
  if (!result || typeof result.structuredContent !== 'object' || !result.structuredContent) {
    throw new Error('MCP tool returned empty structuredContent');
  }
  return result.structuredContent as T;
}

export function createTranslatorBridge(): TranslatorBridge {
  const app = new App({ name: 'Slash Command Translator', version: '0.1.0' }, {});
  let connected = false;

  const applyThemeFromContext = () => {
    const ctx = app.getHostContext();
    if (ctx?.theme) applyDocumentTheme(ctx.theme);
    if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  };

  return {
    async connect(onInitialState) {
      if (connected) return;
      app.ontoolresult = (result) => {
        const sc = result?.structuredContent as Partial<AppStatePayload> | undefined;
        if (sc && Array.isArray(sc.commands) && sc.settings) {
          onInitialState(sc as AppStatePayload);
        }
      };
      app.onhostcontextchanged = (ctx) => {
        if (ctx.theme) applyDocumentTheme(ctx.theme);
        if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
      };

      await app.connect();
      connected = true;
      applyThemeFromContext();
    },

    canSendMessage() {
      const caps = app.getHostCapabilities();
      return Boolean(caps && 'message' in caps && caps.message);
    },

    async getState() {
      const res = await app.callServerTool({ name: 'app_get_state', arguments: {} });
      return extractStructured<AppStatePayload>(res);
    },

    async rescan() {
      const res = await app.callServerTool({ name: 'app_rescan', arguments: {} });
      return extractStructured<AppStatePayload>(res);
    },

    async switchLanguage(targetLanguage, autoTranslate) {
      const res = await app.callServerTool({
        name: 'app_switch_language',
        arguments: { targetLanguage, autoTranslate },
      });
      return extractStructured<{ state: AppStatePayload; syncResult: SyncResult }>(res);
    },

    async translate(args = {}) {
      const res = await app.callServerTool({
        name: 'app_translate',
        arguments: args,
      });
      return extractStructured<{ state: AppStatePayload; syncResult: SyncResult }>(res);
    },

    async editTranslation(id, description, lock = true) {
      const res = await app.callServerTool({
        name: 'app_edit_translation',
        arguments: { id, description, lock },
      });
      return extractStructured<{ state: AppStatePayload }>(res);
    },

    async restore(args) {
      const res = await app.callServerTool({
        name: 'app_restore',
        arguments: args,
      });
      return extractStructured<{
        state: AppStatePayload;
        restoreResult: { restored: number; skipped: number };
      }>(res);
    },

    async toggleExclude(kind, name) {
      const res = await app.callServerTool({
        name: 'app_toggle_exclude',
        arguments: { kind, name },
      });
      return extractStructured<{ state: AppStatePayload }>(res).state;
    },

    async toggleLock(id) {
      const res = await app.callServerTool({
        name: 'app_toggle_lock',
        arguments: { id },
      });
      return extractStructured<{ state: AppStatePayload }>(res).state;
    },

    async updateSettings(patch) {
      const res = await app.callServerTool({
        name: 'app_update_settings',
        arguments: patch,
      });
      return extractStructured<{ state: AppStatePayload }>(res).state;
    },

    async testProvider(overrides) {
      const res = await app.callServerTool({
        name: 'app_test_provider',
        arguments: overrides ? { overrides } : {},
      });
      return extractStructured<{
        ok: boolean;
        engine?: string;
        sample?: string;
        error?: string;
      }>(res);
    },

    async clearCache() {
      const res = await app.callServerTool({
        name: 'app_clear_cache',
        arguments: {},
      });
      return extractStructured<{ cleared: number; state: AppStatePayload }>(res);
    },

    async sendRefinePromptToChat(text) {
      await app.sendMessage({
        role: 'user',
        content: [{ type: 'text', text }],
      });
    },
  };
}
