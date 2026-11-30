import { describe, expect, it } from 'vitest';
import { detectLanguage, isSameTargetLanguage } from '../src/core/language.js';

describe('language detection', () => {
  it('detects Simplified Chinese even with heavy English technical terms', () => {
    const text =
      '使用 Chrome DevTools MCP 进行无障碍（a11y）调试与审计，检查 ARIA、焦点与对比度。';
    expect(detectLanguage(text)).toBe('zh-CN');
    expect(isSameTargetLanguage(detectLanguage(text), 'zh-CN')).toBe(true);
    expect(isSameTargetLanguage(detectLanguage(text), 'en')).toBe(false);
  });

  it('detects English even when quoting a few Chinese example phrases', () => {
    const text =
      'Turns an answer into a one-page visual HTML explainer: the model writes a short Markdown draft and the bundled CLI builds one page. Use it whenever the user says "I don\'t get it / draw it / 讲讲原理 / 没看懂 / 画个图" or asks for explainer videos ("make a video", "做个视频").';
    expect(detectLanguage(text)).toBe('en');
  });

  it('detects Traditional Chinese', () => {
    const text = '使用本外掛自動翻譯斜線命令的說明文案，支援背景監聽與一鍵還原原文。';
    expect(detectLanguage(text)).toBe('zh-TW');
  });

  it('detects English, Japanese, Korean, Russian, and European languages', () => {
    expect(
      detectLanguage(
        'Use this skill when the user asks to run integration tests for the XYZ service.',
      ),
    ).toBe('en');
    expect(
      detectLanguage('スラッシュコマンドの説明文を自動的に日本語へ翻訳します。'),
    ).toBe('ja');
    expect(
      detectLanguage('슬래시 명령어 설명을 자동으로 한국어로 번역합니다.'),
    ).toBe('ko');
    expect(
      detectLanguage('Автоматический перевод описаний команд Antigravity на русский язык.'),
    ).toBe('ru');
    expect(
      detectLanguage('Traduce automáticamente las descripciones de los comandos para el usuario.'),
    ).toBe('es');
    expect(
      detectLanguage('Übersetzt Befehlsbeschreibungen für den Benutzer automatisch ins Deutsche.'),
    ).toBe('de');
  });
});
