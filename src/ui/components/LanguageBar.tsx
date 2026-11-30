import React, { useState } from 'react';
import { Globe, Loader2 } from 'lucide-react';
import type { LanguageMeta } from '../../shared/types.js';
import type { UiStrings } from '../i18n.js';

interface LanguageBarProps {
  currentLanguage: string;
  supportedLanguages: readonly LanguageMeta[];
  autoTranslateOnSwitch: boolean;
  switching: boolean;
  t: UiStrings;
  onSelectLanguage: (code: string) => void;
  onToggleAutoSwitch: (enabled: boolean) => void;
}

export function LanguageBar({
  currentLanguage,
  supportedLanguages,
  autoTranslateOnSwitch,
  switching,
  t,
  onSelectLanguage,
  onToggleAutoSwitch,
}: LanguageBarProps) {
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customCode, setCustomCode] = useState('');

  const quickLanguages = supportedLanguages.filter((l) => l.quickBar);
  const moreLanguages = supportedLanguages.filter((l) => !l.quickBar);
  const normalizedCurrent = currentLanguage.toLowerCase();
  const isQuick = quickLanguages.some((l) => l.code.toLowerCase() === normalizedCurrent);
  const matchedMore = moreLanguages.find((l) => l.code.toLowerCase() === normalizedCurrent);
  const isCustomActive = !isQuick && !matchedMore;

  const handleMoreChange = (value: string) => {
    if (value === '__custom__') {
      setShowCustomInput(true);
      setCustomCode(isCustomActive ? currentLanguage : '');
      return;
    }
    if (value) {
      setShowCustomInput(false);
      onSelectLanguage(value);
    }
  };

  const handleApplyCustom = () => {
    const cleaned = customCode.trim();
    if (!cleaned) return;
    setShowCustomInput(false);
    onSelectLanguage(cleaned);
  };

  return (
    <div className="lang-bar" role="region" aria-label={t.targetLanguageLabel}>
      <div className="lang-bar-left">
        <span className="lang-bar-label">
          <Globe size={14} />
          <span>{t.targetLanguageLabel}</span>
        </span>

        <div className="lang-pills">
          {quickLanguages.map((lang) => {
            const active = lang.code.toLowerCase() === normalizedCurrent;
            return (
              <button
                key={lang.code}
                type="button"
                className={`lang-pill ${active ? 'active' : ''}`}
                disabled={switching}
                title={`${lang.nativeName} (${lang.code})`}
                onClick={() => {
                  setShowCustomInput(false);
                  if (!active) onSelectLanguage(lang.code);
                }}
              >
                {lang.nativeName}
              </button>
            );
          })}

          <select
            className={`lang-more-select ${!isQuick ? 'active' : ''}`}
            disabled={switching}
            aria-label={t.moreLanguages}
            value={matchedMore ? matchedMore.code : isCustomActive ? currentLanguage : ''}
            onChange={(e) => handleMoreChange(e.target.value)}
          >
            <option value="">{t.moreLanguages} ▾</option>
            {moreLanguages.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.nativeName} ({lang.code})
              </option>
            ))}
            {isCustomActive && (
              <option value={currentLanguage}>{currentLanguage}</option>
            )}
            <option value="__custom__">+ Custom BCP-47...</option>
          </select>

          {showCustomInput && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <input
                type="text"
                className="field-input"
                style={{ width: 135, height: 27, padding: '0 8px', fontSize: 12 }}
                placeholder={t.customLangPlaceholder}
                value={customCode}
                onChange={(e) => setCustomCode(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleApplyCustom();
                }}
                autoFocus
              />
              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: '3px 8px' }}
                onClick={handleApplyCustom}
              >
                {t.applyCustomLang}
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="lang-bar-right">
        {switching && (
          <span className="lang-switching-badge">
            <Loader2 size={12} className="spin" />
            <span>{t.switchingLanguage}</span>
          </span>
        )}
        <label className="lang-auto-toggle">
          <input
            type="checkbox"
            checked={autoTranslateOnSwitch}
            disabled={switching}
            onChange={(e) => onToggleAutoSwitch(e.target.checked)}
          />
          <span>{t.autoSwitchTranslate}</span>
        </label>
      </div>
    </div>
  );
}
