import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  DEFAULT_SETTINGS,
  resolveEffectivePrompt,
  resolveLanguageMeta,
  type AppStatePayload,
  type CommandEntry,
  type PluginSettings,
} from '../shared/types.js';
import { createTranslatorBridge, type TranslatorBridge } from './bridge.js';
import { getUiStrings } from './i18n.js';
import { LanguageBar } from './components/LanguageBar.js';
import { HeaderBar } from './components/HeaderBar.js';
import { CommandList } from './components/CommandList.js';
import { EditModal } from './components/EditModal.js';
import { SettingsModal } from './components/SettingsModal.js';
import { ActivityDrawer } from './components/ActivityDrawer.js';
import './styles.css';

function AppView() {
  const bridgeRef = useRef<TranslatorBridge | null>(null);
  const [state, setState] = useState<AppStatePayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [switchingLang, setSwitchingLang] = useState(false);
  const [canSendMessage, setCanSendMessage] = useState(false);
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [editingCmd, setEditingCmd] = useState<CommandEntry | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showLogs, setShowLogs] = useState(false);
  const [showRestoreConfirm, setShowRestoreConfirm] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3600);
  };

  useEffect(() => {
    let active = true;
    const bridge = createTranslatorBridge();
    bridgeRef.current = bridge;

    void (async () => {
      try {
        await bridge.connect((initial) => {
          if (active) setState(initial);
        });
        if (!active) return;
        setCanSendMessage(bridge.canSendMessage());
        const fresh = await bridge.getState();
        if (active) setState(fresh);
      } catch (err) {
        if (active) showToast((err as Error).message);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  // Auto-refresh when returning focus to the panel (e.g. after AI Refine or Sidecar sync)
  useEffect(() => {
    let lastRefreshAt = 0;
    const maybeRefresh = () => {
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastRefreshAt < 5_000) return;
      lastRefreshAt = now;
      const bridge = bridgeRef.current;
      if (!bridge) return;
      void bridge
        .getState()
        .then((fresh) => setState(fresh))
        .catch(() => {});
    };

    window.addEventListener('focus', maybeRefresh);
    document.addEventListener('visibilitychange', maybeRefresh);
    return () => {
      window.removeEventListener('focus', maybeRefresh);
      document.removeEventListener('visibilitychange', maybeRefresh);
    };
  }, []);

  const settings = state?.settings ?? DEFAULT_SETTINGS;
  const t = useMemo(() => getUiStrings(settings), [settings]);

  const handleSelectLanguage = async (code: string) => {
    const bridge = bridgeRef.current;
    if (!bridge || switchingLang) return;
    setSwitchingLang(true);
    try {
      const res = await bridge.switchLanguage(code, settings.autoTranslateOnLanguageSwitch);
      setState(res.state);
      const meta = resolveLanguageMeta(res.state.settings.targetLanguage);
      const nextT = getUiStrings(res.state.settings);
      showToast(
        nextT.toastSwitched(
          meta.nativeName,
          res.syncResult.fromCache,
          res.syncResult.translated,
          res.syncResult.restoredToOriginal,
        ),
      );
    } catch (err) {
      showToast((err as Error).message);
    } finally {
      setSwitchingLang(false);
    }
  };

  const handleToggleAutoSwitch = async (enabled: boolean) => {
    const bridge = bridgeRef.current;
    if (!bridge) return;
    try {
      const next = await bridge.updateSettings({ autoTranslateOnLanguageSwitch: enabled });
      setState(next);
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  const handleTranslatePending = async () => {
    const bridge = bridgeRef.current;
    if (!bridge) return;
    setBusy(true);
    try {
      const res = await bridge.translate();
      setState(res.state);
      showToast(
        t.toastTranslated(
          res.syncResult.translated,
          res.syncResult.fromCache,
          res.syncResult.failed,
        ),
      );
    } catch (err) {
      showToast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleTranslateOne = async (id: string, force: boolean) => {
    const bridge = bridgeRef.current;
    if (!bridge) return;
    setBusy(true);
    try {
      const res = await bridge.translate({ commandIds: [id], force });
      setState(res.state);
      showToast(
        t.toastTranslated(
          res.syncResult.translated,
          res.syncResult.fromCache,
          res.syncResult.failed,
        ),
      );
    } catch (err) {
      showToast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleRescan = async () => {
    const bridge = bridgeRef.current;
    if (!bridge) return;
    setBusy(true);
    try {
      const fresh = await bridge.rescan();
      setState(fresh);
    } catch (err) {
      showToast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleAiRefine = async () => {
    const bridge = bridgeRef.current;
    if (!bridge || !state) return;
    const meta = resolveLanguageMeta(state.settings.targetLanguage);
    const effectivePrompt = resolveEffectivePrompt(state.settings);
    const prompt = [
      `请使用 slash-translator 的 scan_commands 工具扫描当前所有待翻译或已机翻的 / 命令描述，按以下提示词要求精翻为 ${meta.nativeName}（${meta.code}），然后调用 apply_translations 工具安全写回：`,
      '',
      effectivePrompt,
    ].join('\n');
    try {
      await bridge.sendRefinePromptToChat(prompt);
      showToast(t.toastAiSent);
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  const handleRequestRestoreAll = () => {
    setShowRestoreConfirm(true);
  };

  const handleConfirmRestoreAll = async () => {
    const bridge = bridgeRef.current;
    if (!bridge) return;
    setShowRestoreConfirm(false);
    setBusy(true);
    try {
      const res = await bridge.restore({ all: true });
      setState(res.state);
      showToast(t.toastRestored(res.restoreResult.restored));
    } catch (err) {
      showToast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreOne = async (id: string) => {
    const bridge = bridgeRef.current;
    if (!bridge) return;
    setBusy(true);
    try {
      const res = await bridge.restore({ commandIds: [id] });
      setState(res.state);
      showToast(t.toastRestored(res.restoreResult.restored));
    } catch (err) {
      showToast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (id: string, description: string, lock: boolean) => {
    const bridge = bridgeRef.current;
    if (!bridge) return;
    setBusy(true);
    try {
      const res = await bridge.editTranslation(id, description, lock);
      setState(res.state);
      setEditingCmd(null);
      showToast(t.toastSaved);
    } catch (err) {
      showToast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleLock = async (id: string) => {
    const bridge = bridgeRef.current;
    if (!bridge) return;
    try {
      const next = await bridge.toggleLock(id);
      setState(next);
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  const handleToggleExclude = async (cmd: CommandEntry) => {
    const bridge = bridgeRef.current;
    if (!bridge) return;
    try {
      const next = await bridge.toggleExclude('command', cmd.commandName);
      setState(next);
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  const handleSaveSettings = async (patch: Partial<PluginSettings>) => {
    const bridge = bridgeRef.current;
    if (!bridge) return;
    setBusy(true);
    try {
      const next = await bridge.updateSettings(patch);
      setState(next);
      setShowSettings(false);
      showToast(getUiStrings(next.settings).toastSaved);
    } catch (err) {
      showToast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleClearCache = async () => {
    const bridge = bridgeRef.current;
    if (!bridge) return;
    setBusy(true);
    try {
      const res = await bridge.clearCache();
      setState(res.state);
      showToast(t.toastCacheCleared(res.cleared));
    } catch (err) {
      showToast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!state) {
    return (
      <div className="app-shell">
        <div className="empty-state">{t.loading}</div>
      </div>
    );
  }

  const restorableCount = state.commands.filter(
    (c) => c.hasBackup && c.currentDescription !== c.originalDescription,
  ).length;

  return (
    <div className="app-shell">
      {/* Pinned at the very top of the visual panel for effortless multilingual switching */}
      <LanguageBar
        currentLanguage={state.settings.targetLanguage}
        supportedLanguages={state.supportedLanguages}
        autoTranslateOnSwitch={state.settings.autoTranslateOnLanguageSwitch}
        switching={switchingLang}
        t={t}
        onSelectLanguage={handleSelectLanguage}
        onToggleAutoSwitch={handleToggleAutoSwitch}
      />

      <HeaderBar
        stats={state.stats}
        restorableCount={restorableCount}
        watcherRunning={state.watcherRunning}
        busy={busy || switchingLang}
        canSendMessage={canSendMessage}
        t={t}
        onTranslatePending={handleTranslatePending}
        onRescan={handleRescan}
        onAiRefine={handleAiRefine}
        onRestoreAll={handleRequestRestoreAll}
        onOpenLogs={() => setShowLogs(true)}
        onOpenSettings={() => setShowSettings(true)}
        onQuickFilterStatus={(st) => setStatusFilter(st)}
      />

      <CommandList
        commands={state.commands}
        search={search}
        sourceFilter={sourceFilter}
        statusFilter={statusFilter}
        busy={busy || switchingLang}
        t={t}
        onSearchChange={setSearch}
        onSourceFilterChange={setSourceFilter}
        onStatusFilterChange={setStatusFilter}
        onTranslateOne={handleTranslateOne}
        onEditOne={(cmd) => setEditingCmd(cmd)}
        onToggleLock={handleToggleLock}
        onRestoreOne={handleRestoreOne}
        onToggleExclude={handleToggleExclude}
      />

      {editingCmd && (
        <EditModal
          command={editingCmd}
          busy={busy}
          t={t}
          onSave={handleSaveEdit}
          onClose={() => setEditingCmd(null)}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={state.settings}
          cacheCount={state.cacheCount}
          busy={busy}
          t={t}
          onSave={handleSaveSettings}
          onTestProvider={(overrides) => bridgeRef.current!.testProvider(overrides)}
          onClearCache={handleClearCache}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showLogs && (
        <ActivityDrawer logs={state.logs} t={t} onClose={() => setShowLogs(false)} />
      )}

      {showRestoreConfirm && (
        <div className="modal-backdrop" onClick={() => setShowRestoreConfirm(false)}>
          <div
            className="modal-card"
            style={{ maxWidth: 420 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2 className="modal-title">{t.confirmRestoreAllTitle}</h2>
            </div>
            <div className="modal-body">
              <p style={{ margin: 0 }}>{t.confirmRestoreAll}</p>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn"
                onClick={() => setShowRestoreConfirm(false)}
              >
                {t.btnCancel}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={busy}
                onClick={handleConfirmRestoreAll}
              >
                {t.btnConfirmRestore} ({restorableCount})
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(<AppView />);
}
