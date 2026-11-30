import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { CommandEntry } from '../../shared/types.js';
import type { UiStrings } from '../i18n.js';

interface EditModalProps {
  command: CommandEntry;
  busy: boolean;
  t: UiStrings;
  onSave: (id: string, description: string, lock: boolean) => void;
  onClose: () => void;
}

export function EditModal({ command, busy, t, onSave, onClose }: EditModalProps) {
  const [text, setText] = useState(command.currentDescription);
  const [lock, setLock] = useState(true);

  const handleSave = () => {
    if (!text.trim()) return;
    onSave(command.id, text.trim(), lock);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">
            {t.editModalTitle} — /{command.commandName}
          </h2>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="modal-body">
          <div className="field-group">
            <span className="field-label">{t.editOriginalHeading}</span>
            <div className="cmd-original-box">{command.originalDescription}</div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="st-edit-desc">
              {t.editTranslatedHeading}
            </label>
            <textarea
              id="st-edit-desc"
              className="field-textarea"
              value={text}
              onChange={(e) => setText(e.target.value)}
              autoFocus
            />
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={lock}
              onChange={(e) => setLock(e.target.checked)}
            />
            <span>{t.editLockHint}</span>
          </label>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            {t.btnCancel}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || !text.trim()}
            onClick={handleSave}
          >
            {t.btnSave}
          </button>
        </div>
      </div>
    </div>
  );
}
