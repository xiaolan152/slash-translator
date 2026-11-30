export type BuiltinLanguageCode =
  | 'zh-CN'
  | 'zh-TW'
  | 'en'
  | 'ja'
  | 'ko'
  | 'es'
  | 'fr'
  | 'de'
  | 'ru'
  | 'pt';

export type TargetLanguage = BuiltinLanguageCode | (string & {});

export type UiLocaleMode = 'follow-target' | 'zh-CN' | 'zh-TW' | 'en' | 'ja' | 'ko';

export type TranslationStyle = 'pure' | 'bilingual';

export type TranslatorProvider =
  | 'auto'
  | 'bing-free'
  | 'google-free'
  | 'llm-gemini'
  | 'llm-openai'
  | 'agent';

export type CommandSourceType =
  | 'plugin-skill'
  | 'global-skill'
  | 'workspace-skill'
  | 'workflow'
  | 'builtin-skill';

export type CommandStatus =
  | 'translated'
  | 'already-target'
  | 'pending'
  | 'upstream-updated'
  | 'builtin-reset'
  | 'restored'
  | 'excluded'
  | 'error';

export type TranslationEngineTag =
  | 'bing-free'
  | 'google-free'
  | 'mymemory-free'
  | 'llm-gemini'
  | 'llm-openai'
  | 'agent'
  | 'manual'
  | 'cache';

export interface LanguageMeta {
  code: string;
  nativeName: string;
  englishName: string;
  shortLabel: string;
  bingCode: string;
  googleCode: string;
  quickBar: boolean;
}

export const SUPPORTED_LANGUAGES: readonly LanguageMeta[] = [
  {
    code: 'zh-CN',
    nativeName: '简体中文',
    englishName: 'Simplified Chinese',
    shortLabel: '简中',
    bingCode: 'zh-Hans',
    googleCode: 'zh-CN',
    quickBar: true,
  },
  {
    code: 'zh-TW',
    nativeName: '繁體中文',
    englishName: 'Traditional Chinese',
    shortLabel: '繁中',
    bingCode: 'zh-Hant',
    googleCode: 'zh-TW',
    quickBar: true,
  },
  {
    code: 'en',
    nativeName: 'English',
    englishName: 'English',
    shortLabel: 'EN',
    bingCode: 'en',
    googleCode: 'en',
    quickBar: true,
  },
  {
    code: 'ja',
    nativeName: '日本語',
    englishName: 'Japanese',
    shortLabel: '日本語',
    bingCode: 'ja',
    googleCode: 'ja',
    quickBar: true,
  },
  {
    code: 'ko',
    nativeName: '한국어',
    englishName: 'Korean',
    shortLabel: '한국어',
    bingCode: 'ko',
    googleCode: 'ko',
    quickBar: true,
  },
  {
    code: 'es',
    nativeName: 'Español',
    englishName: 'Spanish',
    shortLabel: 'ES',
    bingCode: 'es',
    googleCode: 'es',
    quickBar: false,
  },
  {
    code: 'fr',
    nativeName: 'Français',
    englishName: 'French',
    shortLabel: 'FR',
    bingCode: 'fr',
    googleCode: 'fr',
    quickBar: false,
  },
  {
    code: 'de',
    nativeName: 'Deutsch',
    englishName: 'German',
    shortLabel: 'DE',
    bingCode: 'de',
    googleCode: 'de',
    quickBar: false,
  },
  {
    code: 'ru',
    nativeName: 'Русский',
    englishName: 'Russian',
    shortLabel: 'RU',
    bingCode: 'ru',
    googleCode: 'ru',
    quickBar: false,
  },
  {
    code: 'pt',
    nativeName: 'Português',
    englishName: 'Portuguese',
    shortLabel: 'PT',
    bingCode: 'pt',
    googleCode: 'pt',
    quickBar: false,
  },
] as const;

export function resolveLanguageMeta(code: string): LanguageMeta {
  const trimmed = (code || 'zh-CN').trim();
  const lower = trimmed.toLowerCase();
  const matched = SUPPORTED_LANGUAGES.find(
    (item) =>
      item.code.toLowerCase() === lower ||
      item.bingCode.toLowerCase() === lower ||
      item.googleCode.toLowerCase() === lower,
  );
  if (matched) return matched;
  if (lower === 'zh' || lower === 'zh-hans' || lower === 'zh-sg') {
    return SUPPORTED_LANGUAGES[0];
  }
  if (lower === 'zh-hant' || lower === 'zh-hk' || lower === 'zh-mo') {
    return SUPPORTED_LANGUAGES[1];
  }
  const base = trimmed.split('-')[0] || trimmed;
  const baseMatch = SUPPORTED_LANGUAGES.find((item) => item.code.toLowerCase() === base.toLowerCase());
  if (baseMatch && base.toLowerCase() !== 'zh') {
    return baseMatch;
  }
  return {
    code: trimmed,
    nativeName: trimmed,
    englishName: trimmed,
    shortLabel: trimmed.slice(0, 6).toUpperCase(),
    bingCode: trimmed,
    googleCode: trimmed,
    quickBar: false,
  };
}

export const DEFAULT_TRANSLATION_PROMPT = [
  'Translate each Antigravity IDE slash-command description into {{language}} ({{code}}).',
  '1. Make the opening phrase natural, concise, and clear for quick scanning in a `/` popup menu.',
  '2. Preserve all technical identifiers, product names, API/SDK names, slash commands, CLI flags, file extensions, and backtick code spans.',
  '3. Keep the complete triggering conditions intact so the AI agent still knows when to activate the skill.',
].join('\n');

export const DEFAULT_COMPACT_MENU_PROMPT = [
  'Translate each Antigravity IDE slash-command description into {{language}} ({{code}}) in compact menu-first style.',
  '1. Start EVERY description with a very short 4-8 character core purpose label in brackets (e.g. 【无障碍审计】 / [A11y Audit]) followed by a brief summary so truncated `/` skill rows without hover tooltips are readable at a glance.',
  '2. Preserve all technical identifiers, product names, API/SDK names, slash commands, CLI flags, and backtick code spans.',
  '3. Keep the essential triggering intent right after the short summary so the AI agent still activates the skill accurately.',
].join('\n');

export const DEFAULT_SUMMARIZE_PROMPT = [
  'Translate AND summarize each Antigravity IDE slash-command description into {{language}} ({{code}}).',
  '1. Instead of literal word-for-word translation, distill verbose instructions into 1-3 crisp, easy-to-understand sentences covering: (a) what the command does, and (b) when to use it.',
  '2. Remove redundant phrasing and boilerplate while preserving key product names, technical terms, CLI flags, slash commands, and essential triggering conditions.',
  '3. Keep the tone clear, direct, and friendly for quick reading.',
].join('\n');

export const DEFAULT_COMPACT_SUMMARIZE_PROMPT = [
  'Translate AND summarize each Antigravity IDE slash-command description into {{language}} ({{code}}) in compact menu-first style.',
  '1. Start EVERY description with a very short 4-8 character core purpose label in brackets (e.g. 【无障碍审计】 / [A11y Audit]) so truncated `/` skill rows without hover tooltips are immediately clear.',
  '2. Follow the tag with 1-2 crisp, easy-to-understand sentences summarizing what the command does and when to use it (distill verbose details rather than translating word-for-word).',
  '3. Preserve essential product names, technical terms, slash commands, and core triggering intent.',
].join('\n');

export function resolveDefaultPromptTemplate(
  settings: Pick<PluginSettings, 'compactMenuMode' | 'summarizeMode'>,
): string {
  if (settings.compactMenuMode && settings.summarizeMode) {
    return DEFAULT_COMPACT_SUMMARIZE_PROMPT;
  }
  if (settings.summarizeMode) {
    return DEFAULT_SUMMARIZE_PROMPT;
  }
  if (settings.compactMenuMode) {
    return DEFAULT_COMPACT_MENU_PROMPT;
  }
  return DEFAULT_TRANSLATION_PROMPT;
}

export function resolveEffectivePrompt(
  settings: Pick<
    PluginSettings,
    'compactMenuMode' | 'summarizeMode' | 'customPrompt' | 'targetLanguage'
  >,
  targetLanguageOverride?: string,
): string {
  const meta = resolveLanguageMeta(targetLanguageOverride ?? settings.targetLanguage);
  const custom = (settings.customPrompt || '').trim();
  let template = custom || resolveDefaultPromptTemplate(settings);

  if (custom && settings.summarizeMode) {
    template =
      template +
      '\n\n[Summarize Mode Enabled] Distill verbose descriptions into 1-3 crisp, easy-to-understand sentences explaining what the command does and when to use it rather than translating word-for-word.';
  }

  if (custom && settings.compactMenuMode) {
    template =
      template +
      '\n\n[Compact Menu Mode Enabled] Prefix every description with a very short 4-8 character core purpose label in brackets (e.g. 【核心用途】 / [Short Tag]) so truncated `/` skill menu rows without hover tooltips stay readable at a glance.';
  }

  return template
    .replace(/\{\{\s*language\s*\}\}/gi, `${meta.nativeName} (${meta.englishName})`)
    .replace(/\{\{\s*code\s*\}\}/gi, meta.code);
}

export interface PluginSettings {
  targetLanguage: TargetLanguage;
  uiLocale: UiLocaleMode;
  autoTranslate: boolean;
  autoTranslateOnLanguageSwitch: boolean;
  style: TranslationStyle;
  compactMenuMode: boolean;
  summarizeMode: boolean;
  customPrompt: string;
  includePluginSkills: boolean;
  includeGlobalSkills: boolean;
  includeWorkspaceSkills: boolean;
  includeWorkflows: boolean;
  includeBuiltinSkills: boolean;
  provider: TranslatorProvider;
  geminiApiKey: string;
  geminiModel: string;
  openaiBaseUrl: string;
  openaiApiKey: string;
  openaiModel: string;
  proxyUrl: string;
  excludedPlugins: string[];
  excludedCommands: string[];
  knownWorkspaces: string[];
  notifyOnSessionStart: boolean;
}

export const DEFAULT_SETTINGS: PluginSettings = {
  targetLanguage: 'zh-CN',
  uiLocale: 'follow-target',
  autoTranslate: true,
  autoTranslateOnLanguageSwitch: true,
  style: 'pure',
  compactMenuMode: false,
  summarizeMode: false,
  customPrompt: '',
  includePluginSkills: true,
  includeGlobalSkills: true,
  includeWorkspaceSkills: true,
  includeWorkflows: true,
  includeBuiltinSkills: true,
  provider: 'auto',
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash-lite',
  openaiBaseUrl: 'https://api.openai.com/v1',
  openaiApiKey: '',
  openaiModel: 'gpt-4o-mini',
  proxyUrl: '',
  excludedPlugins: ['slash-translator'],
  excludedCommands: [],
  knownWorkspaces: [],
  notifyOnSessionStart: false,
};

export interface ManifestRecord {
  id: string;
  filePath: string;
  commandName: string;
  originalDescription: string;
  originalRawBlock: string;
  originalHash: string;
  originalLanguage: string;
  translatedDescription: string;
  translatedHash: string;
  targetLanguage: string;
  style: TranslationStyle;
  engine: TranslationEngineTag;
  locked: boolean;
  restored?: boolean;
  lastError?: string;
  updatedAt: string;
}

export interface TranslationCacheEntry {
  translatedText: string;
  engine: TranslationEngineTag;
  updatedAt: string;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  action: 'translate' | 'switch-language' | 'restore' | 'edit' | 'watcher' | 'error';
  summary: string;
  count?: number;
  targetLanguage?: string;
  engine?: string;
}

export interface WatcherStatus {
  pid: number;
  startedAt: string;
  lastHeartbeatAt: string;
  lastSyncAt?: string;
  watchedDirs: string[];
  version?: string;
}

export interface CommandEntry {
  id: string;
  commandName: string;
  filePath: string;
  sourceType: CommandSourceType;
  pluginDir?: string;
  pluginName?: string;
  pluginDisplayName?: string;
  pluginDisabled?: boolean;
  workspaceRoot?: string;
  currentDescription: string;
  originalDescription: string;
  detectedCurrentLanguage: string;
  detectedOriginalLanguage: string;
  status: CommandStatus;
  translatedLanguage?: string;
  engine?: TranslationEngineTag;
  locked: boolean;
  hasBackup: boolean;
  cachedForTarget: boolean;
  lastError?: string;
  updatedAt?: string;
}

export interface CommandStats {
  total: number;
  translated: number;
  alreadyTarget: number;
  pending: number;
  upstreamUpdated: number;
  builtinReset: number;
  restored: number;
  excluded: number;
  error: number;
  locked: number;
  needsAttention: number;
}

export interface SyncResult {
  targetLanguage: string;
  translated: number;
  fromCache: number;
  restoredToOriginal: number;
  skipped: number;
  failed: number;
  errors: Array<{ id: string; commandName: string; error: string }>;
}

export interface AppStatePayload {
  commands: CommandEntry[];
  stats: CommandStats;
  settings: PluginSettings;
  watcherStatus: WatcherStatus | null;
  watcherRunning: boolean;
  logs: ActivityLogEntry[];
  cacheCount: number;
  supportedLanguages: readonly LanguageMeta[];
  lastSyncedAt: string;
}
