import type { CommandSourceType, CommandStatus, PluginSettings } from '../shared/types.js';

export type UiLocale = 'zh-CN' | 'zh-TW' | 'en' | 'ja' | 'ko';

export interface UiStrings {
  appTitle: string;
  targetLanguageLabel: string;
  moreLanguages: string;
  customLangPlaceholder: string;
  applyCustomLang: string;
  autoSwitchTranslate: string;
  switchingLanguage: string;
  watcherRunning: string;
  watcherStopped: string;
  statTotal: string;
  statTranslated: string;
  statNative: string;
  statPending: string;
  statExcluded: string;
  btnTranslatePending: string;
  btnTranslating: string;
  btnRescan: string;
  btnAiRefine: string;
  btnRestoreAll: string;
  btnLogs: string;
  btnSettings: string;
  searchPlaceholder: string;
  filterAllSources: string;
  filterAllStatuses: string;
  filterNeedsAttention: string;
  sourceLabels: Record<CommandSourceType, string>;
  statusLabels: Record<CommandStatus, string>;
  emptyList: string;
  originalLabel: string;
  showOriginal: string;
  hideOriginal: string;
  cachedBadge: string;
  lockedBadge: string;
  disabledPluginBadge: string;
  actionTranslate: string;
  actionRetranslate: string;
  actionEdit: string;
  actionLock: string;
  actionUnlock: string;
  actionRestore: string;
  actionExclude: string;
  actionInclude: string;
  editModalTitle: string;
  editOriginalHeading: string;
  editTranslatedHeading: string;
  editLockHint: string;
  btnSave: string;
  btnCancel: string;
  settingsTitle: string;
  settingsUiLocale: string;
  settingsUiFollowTarget: string;
  settingsStyle: string;
  settingsStylePure: string;
  settingsStyleBilingual: string;
  settingsCompactMenuMode: string;
  settingsCompactMenuModeDesc: string;
  settingsSummarizeMode: string;
  settingsSummarizeModeDesc: string;
  settingsPromptHeading: string;
  settingsPromptBadgeDefault: string;
  settingsPromptBadgeCustom: string;
  settingsPromptHint: string;
  btnRestoreDefaultPrompt: string;
  settingsAutoTranslate: string;
  settingsAutoTranslateDesc: string;
  settingsNotifySessionStart: string;
  settingsScopeHeading: string;
  scopePlugins: string;
  scopeGlobal: string;
  scopeWorkspace: string;
  scopeWorkflows: string;
  scopeBuiltin: string;
  settingsEngineHeading: string;
  providerAuto: string;
  providerBing: string;
  providerGoogle: string;
  providerGemini: string;
  providerOpenAi: string;
  providerAgent: string;
  fieldApiKey: string;
  fieldModel: string;
  fieldBaseUrl: string;
  fieldProxyUrl: string;
  btnTestConnection: string;
  btnTesting: string;
  btnClearCache: string;
  cacheCountLabel: string;
  logsTitle: string;
  logsEmpty: string;
  confirmRestoreAllTitle: string;
  confirmRestoreAll: string;
  btnConfirmRestore: string;
  toastSwitched: (lang: string, cached: number, translated: number, nativeRestored: number) => string;
  toastTranslated: (translated: number, cached: number, failed: number) => string;
  toastRestored: (count: number) => string;
  toastSaved: string;
  toastAiSent: string;
  toastCacheCleared: (count: number) => string;
  loading: string;
}

const ZH_CN: UiStrings = {
  appTitle: '命令提示翻译',
  targetLanguageLabel: '目标语言',
  moreLanguages: '更多语言',
  customLangPlaceholder: '自定义 BCP-47 (如 vi, th)',
  applyCustomLang: '应用',
  autoSwitchTranslate: '切换时自动翻译',
  switchingLanguage: '正在切换语言并同步命令...',
  watcherRunning: '后台监听运行中',
  watcherStopped: '后台监听未运行',
  statTotal: '全部命令',
  statTranslated: '已翻译',
  statNative: '原生语言',
  statPending: '待处理',
  statExcluded: '已排除',
  btnTranslatePending: '一键翻译待处理',
  btnTranslating: '翻译中...',
  btnRescan: '重新扫描',
  btnAiRefine: 'AI 精翻',
  btnRestoreAll: '全部还原',
  btnLogs: '日志',
  btnSettings: '设置',
  searchPlaceholder: '搜索 /命令名、插件名或描述文案...',
  filterAllSources: '全部来源',
  filterAllStatuses: '全部状态',
  filterNeedsAttention: '仅待处理',
  sourceLabels: {
    'plugin-skill': '插件技能',
    'global-skill': '全局技能',
    'workspace-skill': '工作区技能',
    workflow: '工作流',
    'builtin-skill': '内置技能',
  },
  statusLabels: {
    translated: '已翻译',
    'already-target': '已是目标语言',
    pending: '待翻译',
    'upstream-updated': '上游已更新',
    'builtin-reset': '待缓存恢复',
    restored: '已还原原文',
    excluded: '已排除',
    error: '翻译失败',
  },
  emptyList: '当前筛选条件下没有匹配的 / 命令。',
  originalLabel: '原始文案',
  showOriginal: '对比原文',
  hideOriginal: '收起原文',
  cachedBadge: '有缓存',
  lockedBadge: '已锁定',
  disabledPluginBadge: '插件已禁用',
  actionTranslate: '翻译',
  actionRetranslate: '重翻',
  actionEdit: '润色',
  actionLock: '锁定',
  actionUnlock: '解锁',
  actionRestore: '还原',
  actionExclude: '排除',
  actionInclude: '取消排除',
  editModalTitle: '手工润色命令提示',
  editOriginalHeading: '备份的原始文案',
  editTranslatedHeading: '生效中的命令提示（将写入 SKILL.md description）',
  editLockHint: '保存后自动锁定，避免被后台自动翻译覆写（直到上游文案变更或手动解锁）',
  btnSave: '保存并写入',
  btnCancel: '取消',
  settingsTitle: '翻译与同步设置',
  settingsUiLocale: '面板界面语言',
  settingsUiFollowTarget: '自动跟随目标语言',
  settingsStyle: '展示风格',
  settingsStylePure: '纯目标语言（简洁省 Token）',
  settingsStyleBilingual: '目标语言前置 + 附原文（双语对照）',
  settingsCompactMenuMode: '菜单精简（短标签前置）',
  settingsCompactMenuModeDesc:
    '开启后在译文开头添加 4–8 字核心短标签（如【无障碍审计】），解决 skill 类命令在 / 菜单截断且无悬停提示时看不清用途的问题（作用于 LLM API 与 AI 精翻）',
  settingsSummarizeMode: '总结命令提示（提炼为清晰易懂的几句话）',
  settingsSummarizeModeDesc:
    '不只是逐字翻译，而是将冗长的命令说明提炼总结为 1–3 句清晰直观的大白话（核心作用 + 适用场景），同时保留关键术语与触发意图（作用于 LLM API 与 AI 精翻）',
  settingsPromptHeading: '翻译提示词（LLM API / AI 精翻）',
  settingsPromptBadgeDefault: '默认提示词',
  settingsPromptBadgeCustom: '已自定义',
  settingsPromptHint: '支持占位符 {{language}}（目标语言名）与 {{code}}（语言代码）；清空或点击还原可恢复默认提示词。',
  btnRestoreDefaultPrompt: '还原默认提示词',
  settingsAutoTranslate: '后台自动翻译新安装/更新的插件',
  settingsAutoTranslateDesc: 'Sidecar 监听器在发现新插件或插件更新时自动同步翻译',
  settingsNotifySessionStart: '新对话启动时提示未翻译命令',
  settingsScopeHeading: '扫描覆盖范围',
  scopePlugins: '已安装插件技能 (~/.gemini/config/plugins)',
  scopeGlobal: '全局独立技能 (~/.gemini/config/skills)',
  scopeWorkspace: '工作区技能 (.agents/skills)',
  scopeWorkflows: '旧版工作流 (workflows/*.md)',
  scopeBuiltin: 'Antigravity 内置技能 (builtin/skills，升级后自动秒恢复)',
  settingsEngineHeading: '翻译引擎',
  providerAuto: '免 Key 自动（Google 批量 / Bing / MyMemory）',
  providerBing: '仅 Bing / Edge 免费翻译',
  providerGoogle: '仅 Google 免费翻译',
  providerGemini: 'Gemini API（批量 LLM 精翻）',
  providerOpenAi: 'OpenAI 兼容 API（DeepSeek / Ollama 等）',
  providerAgent: '仅 Antigravity 对话 AI 协同（零外部请求）',
  fieldApiKey: 'API Key（留空则读取环境变量）',
  fieldModel: '模型名称',
  fieldBaseUrl: 'API Base URL',
  fieldProxyUrl: 'HTTP(S) 代理地址（可选，留空跟随环境变量）',
  btnTestConnection: '测试连接',
  btnTesting: '测试中...',
  btnClearCache: '清空多语言缓存',
  cacheCountLabel: '本地多语言缓存条目',
  logsTitle: '自动翻译与操作日志',
  logsEmpty: '暂无活动日志。',
  confirmRestoreAllTitle: '确认还原全部命令提示',
  confirmRestoreAll: '确定将所有已翻译的命令提示一键还原为备份的原始文案吗？',
  btnConfirmRestore: '确认全部还原',
  toastSwitched: (lang, cached, translated, nativeRestored) =>
    `已切换至 ${lang}（缓存瞬切 ${cached} · 新译 ${translated} · 还原原生 ${nativeRestored}）`,
  toastTranslated: (translated, cached, failed) =>
    `同步完成：新译 ${translated} 条，缓存命中 ${cached} 条${failed ? `，失败 ${failed} 条` : ''}`,
  toastRestored: (count) => `已还原 ${count} 条命令的原始文案`,
  toastSaved: '已保存',
  toastAiSent: '已将待精翻命令发送给当前 Antigravity 对话 AI',
  toastCacheCleared: (count) => `已清空 ${count} 条本地缓存`,
  loading: '正在加载命令列表...',
};

const ZH_TW: UiStrings = {
  ...ZH_CN,
  appTitle: '命令提示翻譯',
  targetLanguageLabel: '目標語言',
  moreLanguages: '更多語言',
  customLangPlaceholder: '自訂 BCP-47 (如 vi, th)',
  applyCustomLang: '套用',
  autoSwitchTranslate: '切換時自動翻譯',
  switchingLanguage: '正在切換語言並同步命令...',
  watcherRunning: '背景監聽運行中',
  watcherStopped: '背景監聽未運行',
  statTotal: '全部命令',
  statTranslated: '已翻譯',
  statNative: '原生語言',
  statPending: '待處理',
  statExcluded: '已排除',
  btnTranslatePending: '一鍵翻譯待處理',
  btnTranslating: '翻譯中...',
  btnRescan: '重新掃描',
  btnAiRefine: 'AI 精翻',
  btnRestoreAll: '全部還原',
  btnLogs: '日誌',
  btnSettings: '設定',
  searchPlaceholder: '搜尋 /命令名、外掛名稱或描述文案...',
  filterAllSources: '全部來源',
  filterAllStatuses: '全部狀態',
  filterNeedsAttention: '僅待處理',
  sourceLabels: {
    'plugin-skill': '外掛技能',
    'global-skill': '全域技能',
    'workspace-skill': '工作區技能',
    workflow: '工作流程',
    'builtin-skill': '內建技能',
  },
  statusLabels: {
    translated: '已翻譯',
    'already-target': '已是目標語言',
    pending: '待翻譯',
    'upstream-updated': '上游已更新',
    'builtin-reset': '待快取恢復',
    restored: '已還原原文',
    excluded: '已排除',
    error: '翻譯失敗',
  },
  emptyList: '目前篩選條件下沒有符合的 / 命令。',
  originalLabel: '原始文案',
  showOriginal: '對比原文',
  hideOriginal: '收合原文',
  cachedBadge: '有快取',
  lockedBadge: '已鎖定',
  disabledPluginBadge: '外掛已停用',
  actionTranslate: '翻譯',
  actionRetranslate: '重翻',
  actionEdit: '潤飾',
  actionLock: '鎖定',
  actionUnlock: '解鎖',
  actionRestore: '還原',
  actionExclude: '排除',
  actionInclude: '取消排除',
  editModalTitle: '手工潤飾命令提示',
  editOriginalHeading: '備份的原始文案',
  editTranslatedHeading: '生效中的命令提示（將寫入 SKILL.md description）',
  editLockHint: '儲存後自動鎖定，避免被背景自動翻譯覆寫',
  btnSave: '儲存並寫入',
  btnCancel: '取消',
  settingsTitle: '翻譯與同步設定',
  settingsUiLocale: '面板介面語言',
  settingsUiFollowTarget: '自動跟隨目標語言',
  settingsStyle: '顯示風格',
  settingsStylePure: '純目標語言（簡潔省 Token）',
  settingsStyleBilingual: '目標語言前置 + 附原文（雙語對照）',
  settingsCompactMenuMode: '選單精簡（短標籤前置）',
  settingsCompactMenuModeDesc:
    '開啟後在譯文開頭加上 4–8 字核心短標籤（如【無障礙審計】），解決 skill 類命令在 / 選單截斷且無懸停提示時看不清用途的問題（作用於 LLM API 與 AI 精翻）',
  settingsSummarizeMode: '總結命令提示（提煉為清晰易懂的幾句話）',
  settingsSummarizeModeDesc:
    '不只是逐字翻譯，而是將冗長的命令說明提煉總結為 1–3 句清晰直覺的說明（核心作用 + 適用場景），同時保留關鍵術語與觸發意圖（作用於 LLM API 與 AI 精翻）',
  settingsPromptHeading: '翻譯提示詞（LLM API / AI 精翻）',
  settingsPromptBadgeDefault: '預設提示詞',
  settingsPromptBadgeCustom: '已自訂',
  settingsPromptHint: '支援佔位符 {{language}}（目標語言名）與 {{code}}（語言代碼）；清空或點擊還原即可恢復預設提示詞。',
  btnRestoreDefaultPrompt: '還原預設提示詞',
  settingsAutoTranslate: '背景自動翻譯新安裝/更新的外掛',
  settingsAutoTranslateDesc: 'Sidecar 監聽器在發現新外掛或更新時自動同步翻譯',
  settingsNotifySessionStart: '新對話啟動時提示未翻譯命令',
  settingsScopeHeading: '掃描涵蓋範圍',
  scopePlugins: '已安裝外掛技能 (~/.gemini/config/plugins)',
  scopeGlobal: '全域獨立技能 (~/.gemini/config/skills)',
  scopeWorkspace: '工作區技能 (.agents/skills)',
  scopeWorkflows: '舊版工作流程 (workflows/*.md)',
  scopeBuiltin: 'Antigravity 內建技能 (builtin/skills，升級後自動秒恢復)',
  settingsEngineHeading: '翻譯引擎',
  providerAuto: '免 Key 自動（Google 批次 / Bing / MyMemory）',
  providerBing: '僅 Bing / Edge 免費翻譯',
  providerGoogle: '僅 Google 免費翻譯',
  providerGemini: 'Gemini API（批次 LLM 精翻）',
  providerOpenAi: 'OpenAI 相容 API（DeepSeek / Ollama 等）',
  providerAgent: '僅 Antigravity 對話 AI 協同（零外部請求）',
  btnTestConnection: '測試連線',
  btnTesting: '測試中...',
  btnClearCache: '清空多語言快取',
  cacheCountLabel: '本機多語言快取筆數',
  logsTitle: '自動翻譯與操作日誌',
  logsEmpty: '暫無活動日誌。',
  confirmRestoreAllTitle: '確認還原全部命令提示',
  confirmRestoreAll: '確定將所有已翻譯的命令提示一鍵還原為原始文案嗎？',
  btnConfirmRestore: '確認全部還原',
  toastSwitched: (lang, cached, translated, nativeRestored) =>
    `已切換至 ${lang}（快取瞬切 ${cached} · 新譯 ${translated} · 還原原生 ${nativeRestored}）`,
  toastTranslated: (translated, cached, failed) =>
    `同步完成：新譯 ${translated} 筆，快取命中 ${cached} 筆${failed ? `，失敗 ${failed} 筆` : ''}`,
  toastRestored: (count) => `已還原 ${count} 筆命令的原始文案`,
  toastSaved: '已儲存',
  toastAiSent: '已將待精翻命令傳送給目前 Antigravity 對話 AI',
  toastCacheCleared: (count) => `已清空 ${count} 筆本機快取`,
  loading: '正在載入命令清單...',
};

const EN: UiStrings = {
  appTitle: 'Slash Command Translator',
  targetLanguageLabel: 'Target Language',
  moreLanguages: 'More',
  customLangPlaceholder: 'Custom BCP-47 (e.g. vi, th)',
  applyCustomLang: 'Apply',
  autoSwitchTranslate: 'Auto-translate on switch',
  switchingLanguage: 'Switching language and syncing commands...',
  watcherRunning: 'Watcher Active',
  watcherStopped: 'Watcher Idle',
  statTotal: 'Total',
  statTranslated: 'Translated',
  statNative: 'Native',
  statPending: 'Pending',
  statExcluded: 'Excluded',
  btnTranslatePending: 'Translate Pending',
  btnTranslating: 'Translating...',
  btnRescan: 'Rescan',
  btnAiRefine: 'AI Refine',
  btnRestoreAll: 'Restore All',
  btnLogs: 'Logs',
  btnSettings: 'Settings',
  searchPlaceholder: 'Search /command, plugin, or description...',
  filterAllSources: 'All Sources',
  filterAllStatuses: 'All Statuses',
  filterNeedsAttention: 'Needs Action',
  sourceLabels: {
    'plugin-skill': 'Plugin Skill',
    'global-skill': 'Global Skill',
    'workspace-skill': 'Workspace Skill',
    workflow: 'Workflow',
    'builtin-skill': 'Built-in Skill',
  },
  statusLabels: {
    translated: 'Translated',
    'already-target': 'Already Target',
    pending: 'Pending',
    'upstream-updated': 'Upstream Updated',
    'builtin-reset': 'Cache Ready',
    restored: 'Restored',
    excluded: 'Excluded',
    error: 'Error',
  },
  emptyList: 'No / commands match the current filters.',
  originalLabel: 'Original',
  showOriginal: 'Show Original',
  hideOriginal: 'Hide Original',
  cachedBadge: 'Cached',
  lockedBadge: 'Locked',
  disabledPluginBadge: 'Plugin Disabled',
  actionTranslate: 'Translate',
  actionRetranslate: 'Retranslate',
  actionEdit: 'Edit',
  actionLock: 'Lock',
  actionUnlock: 'Unlock',
  actionRestore: 'Restore',
  actionExclude: 'Exclude',
  actionInclude: 'Include',
  editModalTitle: 'Edit Command Description',
  editOriginalHeading: 'Backed-up Original Description',
  editTranslatedHeading: 'Active Description (written to SKILL.md)',
  editLockHint: 'Locks this entry after saving so background auto-sync will not overwrite it.',
  btnSave: 'Save & Write',
  btnCancel: 'Cancel',
  settingsTitle: 'Translation & Sync Settings',
  settingsUiLocale: 'Panel UI Language',
  settingsUiFollowTarget: 'Follow Target Language',
  settingsStyle: 'Display Style',
  settingsStylePure: 'Target Language Only (concise, fewer tokens)',
  settingsStyleBilingual: 'Target Language First + Original (bilingual)',
  settingsCompactMenuMode: 'Compact Menu Mode (short tag prefix)',
  settingsCompactMenuModeDesc:
    'Prefixes each translation with a 4–8 char core label so truncated `/` skill rows without hover tooltips are readable at a glance (applies to LLM API & AI Refine).',
  settingsSummarizeMode: 'Summarize Descriptions (clear, concise sentences)',
  settingsSummarizeModeDesc:
    'Distills verbose command instructions into 1–3 plain, easy-to-understand sentences (what it does + when to use it) rather than literal word-for-word translation (applies to LLM API & AI Refine).',
  settingsPromptHeading: 'Translation Prompt (LLM API / AI Refine)',
  settingsPromptBadgeDefault: 'Default Prompt',
  settingsPromptBadgeCustom: 'Customized',
  settingsPromptHint:
    'Supports {{language}} and {{code}} placeholders. Clear or click Restore Default to revert.',
  btnRestoreDefaultPrompt: 'Restore Default Prompt',
  settingsAutoTranslate: 'Auto-translate newly installed or updated plugins',
  settingsAutoTranslateDesc: 'Sidecar watcher syncs new or updated SKILL.md files automatically',
  settingsNotifySessionStart: 'Notify pending commands on SessionStart',
  settingsScopeHeading: 'Discovery Scope',
  scopePlugins: 'Installed Plugin Skills (~/.gemini/config/plugins)',
  scopeGlobal: 'Global Standalone Skills (~/.gemini/config/skills)',
  scopeWorkspace: 'Workspace Skills (.agents/skills)',
  scopeWorkflows: 'Legacy Workflows (workflows/*.md)',
  scopeBuiltin: 'Antigravity Built-in Skills (auto-restored from cache after upgrades)',
  settingsEngineHeading: 'Translation Provider',
  providerAuto: 'Keyless Auto (Google batch / Bing / MyMemory)',
  providerBing: 'Bing / Edge Free Only',
  providerGoogle: 'Google Free Only',
  providerGemini: 'Gemini API (batch LLM)',
  providerOpenAi: 'OpenAI-Compatible API (DeepSeek / Ollama / etc.)',
  providerAgent: 'Antigravity Chat AI Only (zero external requests)',
  fieldApiKey: 'API Key (leave blank to use env var)',
  fieldModel: 'Model Name',
  fieldBaseUrl: 'API Base URL',
  fieldProxyUrl: 'HTTP(S) Proxy URL (optional, defaults to env)',
  btnTestConnection: 'Test Connection',
  btnTesting: 'Testing...',
  btnClearCache: 'Clear Multi-language Cache',
  cacheCountLabel: 'Cached translations',
  logsTitle: 'Activity Logs',
  logsEmpty: 'No activity recorded yet.',
  confirmRestoreAllTitle: 'Restore All Command Descriptions',
  confirmRestoreAll: 'Restore all translated command descriptions back to their exact original text?',
  btnConfirmRestore: 'Confirm Restore All',
  toastSwitched: (lang, cached, translated, nativeRestored) =>
    `Switched to ${lang} (${cached} cached · ${translated} translated · ${nativeRestored} native)`,
  toastTranslated: (translated, cached, failed) =>
    `Synced: ${translated} translated, ${cached} cached${failed ? `, ${failed} failed` : ''}`,
  toastRestored: (count) => `Restored ${count} command(s) to original text`,
  toastSaved: 'Saved',
  toastAiSent: 'Sent pending commands to current Antigravity chat for AI refinement',
  toastCacheCleared: (count) => `Cleared ${count} cached translation(s)`,
  loading: 'Loading slash commands...',
};

const JA: UiStrings = {
  ...EN,
  appTitle: 'スラッシュコマンド翻訳',
  targetLanguageLabel: 'ターゲット言語',
  moreLanguages: 'その他',
  customLangPlaceholder: 'カスタム BCP-47 (例: vi, th)',
  applyCustomLang: '適用',
  autoSwitchTranslate: '切替時に自動翻訳',
  switchingLanguage: '言語を切り替えて同期中...',
  watcherRunning: 'バックグラウンド監視中',
  watcherStopped: '監視停止中',
  statTotal: '合計',
  statTranslated: '翻訳済み',
  statNative: '原文一致',
  statPending: '未処理',
  statExcluded: '除外',
  btnTranslatePending: '未翻訳を一括翻訳',
  btnTranslating: '翻訳中...',
  btnRescan: '再スキャン',
  btnAiRefine: 'AI 精訳',
  btnRestoreAll: 'すべて復元',
  btnLogs: 'ログ',
  btnSettings: '設定',
  searchPlaceholder: '/コマンド名・プラグイン・説明を検索...',
  filterAllSources: 'すべて',
  filterAllStatuses: '全ステータス',
  filterNeedsAttention: '要対応のみ',
  sourceLabels: {
    'plugin-skill': 'プラグイン',
    'global-skill': 'グローバル',
    'workspace-skill': 'ワークスペース',
    workflow: 'ワークフロー',
    'builtin-skill': 'ビルトイン',
  },
  statusLabels: {
    translated: '翻訳済み',
    'already-target': '翻訳不要',
    pending: '未翻訳',
    'upstream-updated': '原文更新',
    'builtin-reset': 'キャッシュ復元可',
    restored: '原文に復元済み',
    excluded: '除外',
    error: 'エラー',
  },
  originalLabel: '原文',
  showOriginal: '原文を表示',
  hideOriginal: '原文を隠す',
  cachedBadge: 'キャッシュ済',
  lockedBadge: 'ロック済',
  actionTranslate: '翻訳',
  actionRetranslate: '再翻訳',
  actionEdit: '編集',
  actionLock: 'ロック',
  actionUnlock: '解除',
  actionRestore: '復元',
  actionExclude: '除外',
  actionInclude: '対象に戻す',
  btnSave: '保存',
  btnCancel: 'キャンセル',
  settingsTitle: '翻訳・同期設定',
  settingsCompactMenuMode: 'メニュー簡潔モード（短縮タグ先頭表示）',
  settingsCompactMenuModeDesc:
    'ツールチップ非対応の skill コマンドでも用途が一目で分かるよう、先頭に短いタグを付与します（LLM API・AI 精訳に適用）。',
  settingsSummarizeMode: 'コマンド説明の要約モード（分かりやすく数文に整理）',
  settingsSummarizeModeDesc:
    '直訳ではなく、長い説明を「何ができるか・いつ使うか」の分かりやすい 1〜3 文に要約します（LLM API・AI 精訳に適用）。',
  settingsPromptHeading: '翻訳プロンプト（LLM API / AI 精訳）',
  settingsPromptBadgeDefault: 'デフォルト',
  settingsPromptBadgeCustom: 'カスタム',
  btnRestoreDefaultPrompt: 'デフォルトに戻す',
  logsTitle: 'アクティビティログ',
  toastSwitched: (lang, cached, translated, nativeRestored) =>
    `${lang} に切替完了（キャッシュ ${cached} · 新規翻訳 ${translated} · 原文復元 ${nativeRestored}）`,
  toastTranslated: (translated, cached, failed) =>
    `同期完了：翻訳 ${translated} 件・キャッシュ ${cached} 件${failed ? `・失敗 ${failed} 件` : ''}`,
  toastRestored: (count) => `${count} 件のコマンドを原文に復元しました`,
  toastSaved: '保存しました',
  loading: 'コマンドを読み込み中...',
};

const KO: UiStrings = {
  ...EN,
  appTitle: '슬래시 명령어 번역기',
  targetLanguageLabel: '대상 언어',
  moreLanguages: '더보기',
  customLangPlaceholder: '사용자 지정 BCP-47 (예: vi, th)',
  applyCustomLang: '적용',
  autoSwitchTranslate: '전환 시 자동 번역',
  switchingLanguage: '언어 전환 및 동기화 중...',
  watcherRunning: '백그라운드 감시 중',
  watcherStopped: '감시 중지됨',
  statTotal: '전체',
  statTranslated: '번역됨',
  statNative: '원문 일치',
  statPending: '대기 중',
  statExcluded: '제외됨',
  btnTranslatePending: '대기 항목 번역',
  btnTranslating: '번역 중...',
  btnRescan: '다시 스캔',
  btnAiRefine: 'AI 정밀 번역',
  btnRestoreAll: '전체 복원',
  btnLogs: '로그',
  btnSettings: '설정',
  searchPlaceholder: '/명령어, 플러그인, 설명 검색...',
  filterAllSources: '전체 소스',
  filterAllStatuses: '전체 상태',
  filterNeedsAttention: '처리 필요',
  sourceLabels: {
    'plugin-skill': '플러그인',
    'global-skill': '전역 스킬',
    'workspace-skill': '워크스페이스',
    workflow: '워크플로',
    'builtin-skill': '내장 스킬',
  },
  statusLabels: {
    translated: '번역됨',
    'already-target': '대상 언어 일치',
    pending: '번역 대기',
    'upstream-updated': '원본 업데이트됨',
    'builtin-reset': '캐시 복원 가능',
    restored: '원본 복원됨',
    excluded: '제외됨',
    error: '오류',
  },
  originalLabel: '원문',
  showOriginal: '원문 보기',
  hideOriginal: '원문 숨기기',
  cachedBadge: '캐시됨',
  lockedBadge: '잠금',
  actionTranslate: '번역',
  actionRetranslate: '재번역',
  actionEdit: '편집',
  actionLock: '잠금',
  actionUnlock: '잠금 해제',
  actionRestore: '복원',
  actionExclude: '제외',
  actionInclude: '포함',
  btnSave: '저장',
  btnCancel: '취소',
  settingsTitle: '번역 및 동기화 설정',
  settingsCompactMenuMode: '메뉴 간결 모드 (짧은 태그 우선)',
  settingsCompactMenuModeDesc:
    '호버 툴팁이 없는 skill 명령어도 한눈에 파악할 수 있도록 번역 맨 앞에 짧은 핵심 태그를 붙입니다 (LLM API 및 AI 정밀 번역 적용).',
  settingsSummarizeMode: '명령 설명 요약 모드 (이해하기 쉬운 몇 문장으로 정리)',
  settingsSummarizeModeDesc:
    '단순 직역이 아니라 긴 설명을 핵심 기능과 사용 시점이 명확한 1~3문장으로 요약합니다 (LLM API 및 AI 정밀 번역 적용).',
  settingsPromptHeading: '번역 프롬프트 (LLM API / AI 정밀 번역)',
  settingsPromptBadgeDefault: '기본 프롬프트',
  settingsPromptBadgeCustom: '사용자 지정',
  btnRestoreDefaultPrompt: '기본 프롬프트 복원',
  logsTitle: '활동 로그',
  toastSwitched: (lang, cached, translated, nativeRestored) =>
    `${lang}(으)로 전환됨 (캐시 ${cached} · 번역 ${translated} · 원문 ${nativeRestored})`,
  toastTranslated: (translated, cached, failed) =>
    `동기화 완료: 번역 ${translated}건, 캐시 ${cached}건${failed ? `, 실패 ${failed}건` : ''}`,
  toastRestored: (count) => `${count}개 명령어를 원문으로 복원했습니다`,
  toastSaved: '저장됨',
  loading: '명령어 목록을 불러오는 중...',
};

const DICTIONARIES: Record<UiLocale, UiStrings> = {
  'zh-CN': ZH_CN,
  'zh-TW': ZH_TW,
  en: EN,
  ja: JA,
  ko: KO,
};

export function resolveUiLocale(settings: PluginSettings): UiLocale {
  const mode = settings.uiLocale || 'follow-target';
  if (mode !== 'follow-target' && mode in DICTIONARIES) {
    return mode;
  }
  const target = (settings.targetLanguage || 'zh-CN').toLowerCase();
  if (target === 'zh-tw' || target === 'zh-hant' || target === 'zh-hk') return 'zh-TW';
  if (target.startsWith('zh')) return 'zh-CN';
  if (target.startsWith('ja')) return 'ja';
  if (target.startsWith('ko')) return 'ko';
  return 'en';
}

export function getUiStrings(settings: PluginSettings): UiStrings {
  return DICTIONARIES[resolveUiLocale(settings)];
}
