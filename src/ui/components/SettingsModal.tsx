import React, { useState } from 'react';
import { Loader2, RotateCcw, Trash2, Wifi, X } from 'lucide-react';
import {
  DEFAULT_COMPACT_MENU_PROMPT,
  DEFAULT_COMPACT_SUMMARIZE_PROMPT,
  DEFAULT_SUMMARIZE_PROMPT,
  DEFAULT_TRANSLATION_PROMPT,
  resolveDefaultPromptTemplate,
  type PluginSettings,
  type TranslationStyle,
  type TranslatorProvider,
  type UiLocaleMode,
} from '../../shared/types.js';
import type { UiStrings } from '../i18n.js';

interface SettingsModalProps {
  settings: PluginSettings;
  cacheCount: number;
  busy: boolean;
  t: UiStrings;
  onSave: (patch: Partial<PluginSettings>) => void;
  onTestProvider: (
    overrides: Partial<PluginSettings>,
  ) => Promise<{ ok: boolean; engine?: string; sample?: string; error?: string }>;
  onClearCache: () => void;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  cacheCount,
  busy,
  t,
  onSave,
  onTestProvider,
  onClearCache,
  onClose,
}: SettingsModalProps) {
  const [draft, setDraft] = useState<PluginSettings>({ ...settings });
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const update = <K extends keyof PluginSettings>(key: K, value: PluginSettings[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const activeDefaultPrompt = resolveDefaultPromptTemplate(draft);
  const isPromptCustomized = draft.customPrompt.trim().length > 0;
  const displayedPrompt = isPromptCustomized ? draft.customPrompt : activeDefaultPrompt;

  const handlePromptChange = (value: string) => {
    const trimmed = value.trim();
    if (
      !trimmed ||
      trimmed === DEFAULT_TRANSLATION_PROMPT.trim() ||
      trimmed === DEFAULT_COMPACT_MENU_PROMPT.trim() ||
      trimmed === DEFAULT_SUMMARIZE_PROMPT.trim() ||
      trimmed === DEFAULT_COMPACT_SUMMARIZE_PROMPT.trim()
    ) {
      update('customPrompt', '');
    } else {
      update('customPrompt', value);
    }
  };

  const handleRestoreDefaultPrompt = () => {
    update('customPrompt', '');
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await onTestProvider(draft);
      setTestResult({
        ok: res.ok,
        message: res.ok
          ? `[${res.engine || draft.provider}] ${res.sample || 'OK'}`
          : res.error || 'Connection failed',
      });
    } catch (err) {
      setTestResult({ ok: false, message: (err as Error).message });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = () => {
    onSave(draft);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">{t.settingsTitle}</h2>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="modal-body">
            <div className="field-group">
              <label className="field-label" htmlFor="st-ui-locale">
                {t.settingsUiLocale}
              </label>
              <select
                id="st-ui-locale"
                className="field-select"
                value={draft.uiLocale}
                onChange={(e) => update('uiLocale', e.target.value as UiLocaleMode)}
              >
                <option value="follow-target">{t.settingsUiFollowTarget}</option>
                <option value="zh-CN">简体中文</option>
                <option value="zh-TW">繁體中文</option>
                <option value="en">English</option>
                <option value="ja">日本語</option>
                <option value="ko">한국어</option>
              </select>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="st-style">
                {t.settingsStyle}
              </label>
              <select
                id="st-style"
                className="field-select"
                value={draft.style}
                onChange={(e) => update('style', e.target.value as TranslationStyle)}
              >
                <option value="pure">{t.settingsStylePure}</option>
                <option value="bilingual">{t.settingsStyleBilingual}</option>
              </select>
            </div>

            <div className="field-group">
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={draft.compactMenuMode}
                  onChange={(e) => update('compactMenuMode', e.target.checked)}
                />
                <span>{t.settingsCompactMenuMode}</span>
              </label>
              <span style={{ fontSize: 11.5, color: 'var(--fg-3)', paddingLeft: 22 }}>
                {t.settingsCompactMenuModeDesc}
              </span>
            </div>

            <div className="field-group">
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={draft.summarizeMode}
                  onChange={(e) => update('summarizeMode', e.target.checked)}
                />
                <span>{t.settingsSummarizeMode}</span>
              </label>
              <span style={{ fontSize: 11.5, color: 'var(--fg-3)', paddingLeft: 22 }}>
                {t.settingsSummarizeModeDesc}
              </span>
            </div>

            <div className="section-heading" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span>{t.settingsPromptHeading}</span>
                <span className={`badge ${isPromptCustomized ? 'status-locked' : ''}`}>
                  {isPromptCustomized ? t.settingsPromptBadgeCustom : t.settingsPromptBadgeDefault}
                </span>
              </div>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={!isPromptCustomized}
                onClick={handleRestoreDefaultPrompt}
              >
                <RotateCcw size={12} />
                <span>{t.btnRestoreDefaultPrompt}</span>
              </button>
            </div>

            <div className="field-group">
              <textarea
                id="st-custom-prompt"
                className="field-textarea"
                style={{ minHeight: 110, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', fontSize: 12 }}
                value={displayedPrompt}
                onChange={(e) => handlePromptChange(e.target.value)}
              />
              <span style={{ fontSize: 11.5, color: 'var(--fg-3)' }}>
                {t.settingsPromptHint}
              </span>
            </div>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={draft.autoTranslate}
                onChange={(e) => update('autoTranslate', e.target.checked)}
              />
              <span>{t.settingsAutoTranslate}</span>
            </label>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={draft.notifyOnSessionStart}
                onChange={(e) => update('notifyOnSessionStart', e.target.checked)}
              />
              <span>{t.settingsNotifySessionStart}</span>
            </label>

            <div className="section-heading">{t.settingsScopeHeading}</div>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={draft.includePluginSkills}
                onChange={(e) => update('includePluginSkills', e.target.checked)}
              />
              <span>{t.scopePlugins}</span>
            </label>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={draft.includeGlobalSkills}
                onChange={(e) => update('includeGlobalSkills', e.target.checked)}
              />
              <span>{t.scopeGlobal}</span>
            </label>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={draft.includeWorkspaceSkills}
                onChange={(e) => update('includeWorkspaceSkills', e.target.checked)}
              />
              <span>{t.scopeWorkspace}</span>
            </label>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={draft.includeWorkflows}
                onChange={(e) => update('includeWorkflows', e.target.checked)}
              />
              <span>{t.scopeWorkflows}</span>
            </label>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={draft.includeBuiltinSkills}
                onChange={(e) => update('includeBuiltinSkills', e.target.checked)}
              />
              <span>{t.scopeBuiltin}</span>
            </label>

            <div className="section-heading">{t.settingsEngineHeading}</div>

            <div className="field-group">
              <select
                className="field-select"
                value={draft.provider}
                onChange={(e) => update('provider', e.target.value as TranslatorProvider)}
              >
                <option value="auto">{t.providerAuto}</option>
                <option value="bing-free">{t.providerBing}</option>
                <option value="google-free">{t.providerGoogle}</option>
                <option value="llm-gemini">{t.providerGemini}</option>
                <option value="llm-openai">{t.providerOpenAi}</option>
                <option value="agent">{t.providerAgent}</option>
              </select>
            </div>

            {draft.provider === 'llm-gemini' && (
              <>
                <div className="field-group">
                  <label className="field-label">{t.fieldApiKey}</label>
                  <input
                    type="password"
                    className="field-input"
                    value={draft.geminiApiKey}
                    onChange={(e) => update('geminiApiKey', e.target.value)}
                    placeholder="AIza..."
                  />
                </div>
                <div className="field-group">
                  <label className="field-label">{t.fieldModel}</label>
                  <input
                    type="text"
                    className="field-input"
                    value={draft.geminiModel}
                    onChange={(e) => update('geminiModel', e.target.value)}
                  />
                </div>
              </>
            )}

            {draft.provider === 'llm-openai' && (
              <>
                <div className="field-group">
                  <label className="field-label">{t.fieldBaseUrl}</label>
                  <input
                    type="text"
                    className="field-input"
                    value={draft.openaiBaseUrl}
                    onChange={(e) => update('openaiBaseUrl', e.target.value)}
                    placeholder="https://api.openai.com/v1"
                  />
                </div>
                <div className="field-group">
                  <label className="field-label">{t.fieldApiKey}</label>
                  <input
                    type="password"
                    className="field-input"
                    value={draft.openaiApiKey}
                    onChange={(e) => update('openaiApiKey', e.target.value)}
                    placeholder="sk-..."
                  />
                </div>
                <div className="field-group">
                  <label className="field-label">{t.fieldModel}</label>
                  <input
                    type="text"
                    className="field-input"
                    value={draft.openaiModel}
                    onChange={(e) => update('openaiModel', e.target.value)}
                  />
                </div>
              </>
            )}

            {draft.provider !== 'agent' && (
              <div className="field-group">
                <label className="field-label">{t.fieldProxyUrl}</label>
                <input
                  type="text"
                  className="field-input"
                  value={draft.proxyUrl}
                  onChange={(e) => update('proxyUrl', e.target.value)}
                  placeholder="http://127.0.0.1:7890"
                />
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <button
                type="button"
                className="btn"
                disabled={testing}
                onClick={handleTest}
              >
                {testing ? <Loader2 size={13} className="spin" /> : <Wifi size={13} />}
                <span>{testing ? t.btnTesting : t.btnTestConnection}</span>
              </button>

              <button
                type="button"
                className="btn btn-danger-outline"
                disabled={busy || cacheCount === 0}
                onClick={onClearCache}
              >
                <Trash2 size={13} />
                <span>
                  {t.btnClearCache} ({cacheCount})
                </span>
              </button>
            </div>

            {testResult && (
              <div className={`test-result ${testResult.ok ? 'ok' : 'fail'}`}>
                {testResult.message}
              </div>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn" onClick={onClose}>
              {t.btnCancel}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={handleSave}
            >
              {t.btnSave}
            </button>
          </div>
      </div>
    </div>
  );
}
