import React, { useState } from 'react';
import {
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  Languages,
  Lock,
  RotateCcw,
  Search,
  Unlock,
} from 'lucide-react';
import type { CommandEntry, CommandSourceType } from '../../shared/types.js';
import type { UiStrings } from '../i18n.js';

interface CommandListProps {
  commands: CommandEntry[];
  search: string;
  sourceFilter: string;
  statusFilter: string;
  busy: boolean;
  t: UiStrings;
  onSearchChange: (val: string) => void;
  onSourceFilterChange: (val: string) => void;
  onStatusFilterChange: (val: string) => void;
  onTranslateOne: (id: string, force: boolean) => void;
  onEditOne: (cmd: CommandEntry) => void;
  onToggleLock: (id: string) => void;
  onRestoreOne: (id: string) => void;
  onToggleExclude: (cmd: CommandEntry) => void;
}

const SOURCE_ORDER: CommandSourceType[] = [
  'plugin-skill',
  'global-skill',
  'workspace-skill',
  'workflow',
  'builtin-skill',
];

export function CommandList({
  commands,
  search,
  sourceFilter,
  statusFilter,
  busy,
  t,
  onSearchChange,
  onSourceFilterChange,
  onStatusFilterChange,
  onTranslateOne,
  onEditOne,
  onToggleLock,
  onRestoreOne,
  onToggleExclude,
}: CommandListProps) {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const q = search.trim().toLowerCase();
  const filtered = commands.filter((cmd) => {
    if (sourceFilter !== 'all' && cmd.sourceType !== sourceFilter) return false;
    if (statusFilter === 'needs-attention') {
      if (
        cmd.status !== 'pending' &&
        cmd.status !== 'upstream-updated' &&
        cmd.status !== 'builtin-reset' &&
        cmd.status !== 'error'
      ) {
        return false;
      }
    } else if (statusFilter !== 'all' && cmd.status !== statusFilter) {
      return false;
    }
    if (!q) return true;
    return (
      cmd.commandName.toLowerCase().includes(q) ||
      cmd.currentDescription.toLowerCase().includes(q) ||
      cmd.originalDescription.toLowerCase().includes(q) ||
      (cmd.pluginName || '').toLowerCase().includes(q) ||
      (cmd.pluginDisplayName || '').toLowerCase().includes(q)
    );
  });

  return (
    <>
      <div className="filter-bar">
        <div className="search-wrap">
          <Search size={13} className="search-icon" />
          <input
            type="text"
            className="search-input"
            placeholder={t.searchPlaceholder}
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>

        <select
          className="filter-select"
          value={sourceFilter}
          onChange={(e) => onSourceFilterChange(e.target.value)}
        >
          <option value="all">{t.filterAllSources}</option>
          {SOURCE_ORDER.map((src) => (
            <option key={src} value={src}>
              {t.sourceLabels[src]}
            </option>
          ))}
        </select>

        <select
          className="filter-select"
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value)}
        >
          <option value="all">{t.filterAllStatuses}</option>
          <option value="needs-attention">{t.filterNeedsAttention}</option>
          <option value="translated">{t.statusLabels.translated}</option>
          <option value="already-target">{t.statusLabels['already-target']}</option>
          <option value="pending">{t.statusLabels.pending}</option>
          <option value="upstream-updated">{t.statusLabels['upstream-updated']}</option>
          <option value="builtin-reset">{t.statusLabels['builtin-reset']}</option>
          <option value="restored">{t.statusLabels.restored}</option>
          <option value="excluded">{t.statusLabels.excluded}</option>
          <option value="error">{t.statusLabels.error}</option>
        </select>
      </div>

      <div className="list-scroll">
        {filtered.length === 0 ? (
          <div className="empty-state">{t.emptyList}</div>
        ) : (
          filtered.map((cmd) => {
            const expanded = Boolean(expandedIds[cmd.id]);
            const hasDiffOriginal =
              cmd.hasBackup && cmd.originalDescription !== cmd.currentDescription;

            return (
              <article
                key={cmd.id}
                className={`cmd-card ${cmd.status === 'excluded' ? 'excluded' : ''}`}
              >
                <div className="cmd-top">
                  <div className="cmd-meta">
                    <span className="cmd-name">/{cmd.commandName}</span>
                    <span className={`badge status-${cmd.status}`}>
                      {t.statusLabels[cmd.status]}
                    </span>
                    <span className="badge">{t.sourceLabels[cmd.sourceType]}</span>
                    {(cmd.pluginDisplayName || cmd.pluginName) && (
                      <span className="badge">
                        {cmd.pluginDisplayName || cmd.pluginName}
                      </span>
                    )}
                    {cmd.pluginDisabled && (
                      <span className="badge">{t.disabledPluginBadge}</span>
                    )}
                    {cmd.locked && (
                      <span className="badge status-locked">
                        <Lock size={10} />
                        {t.lockedBadge}
                      </span>
                    )}
                    {cmd.cachedForTarget && cmd.status !== 'translated' && (
                      <span className="badge">{t.cachedBadge}</span>
                    )}
                  </div>

                  <div className="cmd-actions">
                    {cmd.status !== 'excluded' && (
                      <>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          disabled={busy}
                          onClick={() =>
                            onTranslateOne(cmd.id, cmd.status === 'translated')
                          }
                          title={
                            cmd.status === 'translated'
                              ? t.actionRetranslate
                              : t.actionTranslate
                          }
                        >
                          <Languages size={13} />
                          <span>
                            {cmd.status === 'translated'
                              ? t.actionRetranslate
                              : t.actionTranslate}
                          </span>
                        </button>

                        <button
                          type="button"
                          className="btn btn-ghost"
                          disabled={busy}
                          onClick={() => onEditOne(cmd)}
                          title={t.actionEdit}
                        >
                          <Edit3 size={13} />
                          <span>{t.actionEdit}</span>
                        </button>

                        {cmd.hasBackup && (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            disabled={busy}
                            onClick={() => onToggleLock(cmd.id)}
                            title={cmd.locked ? t.actionUnlock : t.actionLock}
                          >
                            {cmd.locked ? <Unlock size={13} /> : <Lock size={13} />}
                          </button>
                        )}

                        {hasDiffOriginal && (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            disabled={busy}
                            onClick={() => onRestoreOne(cmd.id)}
                            title={t.actionRestore}
                          >
                            <RotateCcw size={13} />
                          </button>
                        )}
                      </>
                    )}

                    {cmd.commandName.toLowerCase() !== 'slash-translator' && (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        disabled={busy}
                        onClick={() => onToggleExclude(cmd)}
                        title={
                          cmd.status === 'excluded' ? t.actionInclude : t.actionExclude
                        }
                      >
                        {cmd.status === 'excluded' ? (
                          <CheckCircle2 size={13} />
                        ) : (
                          <Ban size={13} />
                        )}
                      </button>
                    )}

                    {hasDiffOriginal && (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => toggleExpand(cmd.id)}
                        title={expanded ? t.hideOriginal : t.showOriginal}
                      >
                        {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      </button>
                    )}
                  </div>
                </div>

                <p className="cmd-desc">{cmd.currentDescription}</p>

                {expanded && hasDiffOriginal && (
                  <div className="cmd-original-box">
                    <div className="cmd-original-label">
                      {t.originalLabel} ({cmd.detectedOriginalLanguage})
                    </div>
                    <div>{cmd.originalDescription}</div>
                  </div>
                )}

                {cmd.lastError && <div className="cmd-error-line">{cmd.lastError}</div>}
              </article>
            );
          })
        )}
      </div>
    </>
  );
}
