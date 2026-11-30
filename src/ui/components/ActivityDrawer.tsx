import React from 'react';
import { X } from 'lucide-react';
import type { ActivityLogEntry } from '../../shared/types.js';
import type { UiStrings } from '../i18n.js';

interface ActivityDrawerProps {
  logs: ActivityLogEntry[];
  t: UiStrings;
  onClose: () => void;
}

export function ActivityDrawer({ logs, t, onClose }: ActivityDrawerProps) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">{t.logsTitle}</h2>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            <X size={15} />
          </button>
        </div>
        <div className="modal-body">
          {logs.length === 0 ? (
            <div className="empty-state">{t.logsEmpty}</div>
          ) : (
            logs.map((entry) => (
              <div key={entry.id} className="log-item">
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <span className="badge">{entry.action}</span>
                  <span className="log-time">
                    {new Date(entry.timestamp).toLocaleString()}
                  </span>
                </div>
                <div>{entry.summary}</div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
