import React from 'react';
import {
  Languages,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Settings,
  Sparkles,
  Loader2,
} from 'lucide-react';
import type { CommandStats } from '../../shared/types.js';
import type { UiStrings } from '../i18n.js';

interface HeaderBarProps {
  stats: CommandStats;
  restorableCount: number;
  watcherRunning: boolean;
  busy: boolean;
  canSendMessage: boolean;
  t: UiStrings;
  onTranslatePending: () => void;
  onRescan: () => void;
  onAiRefine: () => void;
  onRestoreAll: () => void;
  onOpenLogs: () => void;
  onOpenSettings: () => void;
  onQuickFilterStatus: (status: string) => void;
}

export function HeaderBar({
  stats,
  restorableCount,
  watcherRunning,
  busy,
  canSendMessage,
  t,
  onTranslatePending,
  onRescan,
  onAiRefine,
  onRestoreAll,
  onOpenLogs,
  onOpenSettings,
  onQuickFilterStatus,
}: HeaderBarProps) {
  return (
    <header className="header-section">
      <div className="header-row">
        <div className="title-group">
          <h1 className="title-text">{t.appTitle}</h1>
          <span className={`watcher-pill ${watcherRunning ? 'running' : ''}`}>
            <span className="watcher-dot" />
            <span>{watcherRunning ? t.watcherRunning : t.watcherStopped}</span>
          </span>
        </div>

        <div className="action-bar">
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || stats.needsAttention === 0}
            onClick={onTranslatePending}
          >
            {busy ? <Loader2 size={13} className="spin" /> : <Languages size={13} />}
            <span>
              {busy
                ? t.btnTranslating
                : `${t.btnTranslatePending}${stats.needsAttention > 0 ? ` (${stats.needsAttention})` : ''}`}
            </span>
          </button>

          {canSendMessage && (
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={onAiRefine}
            >
              <Sparkles size={13} />
              <span>{t.btnAiRefine}</span>
            </button>
          )}

          <button type="button" className="btn" disabled={busy} onClick={onRescan}>
            <RefreshCw size={13} />
            <span>{t.btnRescan}</span>
          </button>

          <button
            type="button"
            className="btn btn-danger-outline"
            disabled={busy || restorableCount === 0}
            onClick={onRestoreAll}
          >
            <RotateCcw size={13} />
            <span>
              {t.btnRestoreAll}
              {restorableCount > 0 ? ` (${restorableCount})` : ''}
            </span>
          </button>

          <button type="button" className="btn btn-ghost" onClick={onOpenLogs} title={t.btnLogs}>
            <ScrollText size={14} />
            <span>{t.btnLogs}</span>
          </button>

          <button
            type="button"
            className="btn btn-ghost"
            onClick={onOpenSettings}
            title={t.btnSettings}
          >
            <Settings size={14} />
            <span>{t.btnSettings}</span>
          </button>
        </div>
      </div>

      <div className="stats-strip">
        <div className="stat-card" onClick={() => onQuickFilterStatus('all')}>
          <span className="stat-label">{t.statTotal}</span>
          <span className="stat-value">{stats.total}</span>
        </div>
        <div className="stat-card success" onClick={() => onQuickFilterStatus('translated')}>
          <span className="stat-label">{t.statTranslated}</span>
          <span className="stat-value">{stats.translated}</span>
        </div>
        <div className="stat-card info" onClick={() => onQuickFilterStatus('already-target')}>
          <span className="stat-label">{t.statNative}</span>
          <span className="stat-value">{stats.alreadyTarget}</span>
        </div>
        <div className="stat-card warning" onClick={() => onQuickFilterStatus('needs-attention')}>
          <span className="stat-label">{t.statPending}</span>
          <span className="stat-value">{stats.needsAttention}</span>
        </div>
        <div className="stat-card" onClick={() => onQuickFilterStatus('excluded')}>
          <span className="stat-label">{t.statExcluded}</span>
          <span className="stat-value">{stats.excluded}</span>
        </div>
      </div>
    </header>
  );
}
