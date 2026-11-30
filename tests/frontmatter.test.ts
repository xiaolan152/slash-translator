import { describe, expect, it } from 'vitest';
import {
  parseFrontmatter,
  patchFrontmatterDescription,
  restoreFrontmatterRawBlock,
} from '../src/core/frontmatter.js';

describe('frontmatter parser and surgical patcher', () => {
  it('parses and patches inline unquoted description while preserving body and other keys', () => {
    const src = [
      '---',
      'name: a11y-debugging',
      'description: Uses Chrome DevTools MCP for accessibility auditing.',
      'metadata:',
      '  icon: handyman',
      '---',
      '',
      '# Title',
      'Body line with `code` and : colons.',
    ].join('\n');

    const parsed = parseFrontmatter(src);
    expect(parsed.hasFrontmatter).toBe(true);
    expect(parsed.name).toBe('a11y-debugging');
    expect(parsed.description).toBe('Uses Chrome DevTools MCP for accessibility auditing.');

    const { updatedContent } = patchFrontmatterDescription(
      src,
      '使用 Chrome DevTools MCP 进行无障碍调试与审计。',
    );
    expect(updatedContent).toContain('metadata:\n  icon: handyman');
    expect(updatedContent).toContain('# Title\nBody line with `code` and : colons.');

    const reparsed = parseFrontmatter(updatedContent);
    expect(reparsed.name).toBe('a11y-debugging');
    expect(reparsed.description).toBe('使用 Chrome DevTools MCP 进行无障碍调试与审计。');

    const restored = restoreFrontmatterRawBlock(
      updatedContent,
      parsed.descriptionRawBlock!,
      parsed.description!,
    );
    expect(restored).toBe(src);
  });

  it('handles folded block scalar (>-) and restores byte-identically', () => {
    const src = [
      '---',
      'name: answer-me-with-html',
      'argument-hint: "[config | clean]"',
      'description: >-',
      '  Turns an answer into a one-page visual HTML explainer:',
      '  the model writes a short Markdown draft.',
      '---',
      '',
      '# Content',
    ].join('\n');

    const parsed = parseFrontmatter(src);
    expect(parsed.description).toContain('Turns an answer into a one-page visual HTML explainer:');
    expect(parsed.descriptionRawBlock).toContain('description: >-');

    const { updatedContent } = patchFrontmatterDescription(
      src,
      '将复杂回答生成为单页可视化 HTML 图解：适合原理、对比与排查分析。',
    );
    const check = parseFrontmatter(updatedContent);
    expect(check.name).toBe('answer-me-with-html');
    expect(check.description).toBe(
      '将复杂回答生成为单页可视化 HTML 图解：适合原理、对比与排查分析。',
    );
    expect(updatedContent).toContain('argument-hint: "[config | clean]"');

    const restored = restoreFrontmatterRawBlock(
      updatedContent,
      parsed.descriptionRawBlock!,
      parsed.description!,
    );
    expect(restored).toBe(src);
  });

  it('handles special YAML characters (: # [] " \') safely via quoting and preserves CRLF + BOM', () => {
    const src =
      '\uFEFF---\r\nname: special-skill\r\ndescription: "Original: with #hash and [brackets]"\r\n---\r\n\r\nBody\r\n';
    const parsed = parseFrontmatter(src);
    expect(parsed.bom).toBe(true);
    expect(parsed.eol).toBe('\r\n');

    const newDesc = '说明: 支持 #标签、[列表] 与 "引号" 以及 \'单引号\'';
    const { updatedContent } = patchFrontmatterDescription(src, newDesc);
    expect(updatedContent.startsWith('\uFEFF')).toBe(true);
    expect(updatedContent.includes('\r\n')).toBe(true);

    const reparsed = parseFrontmatter(updatedContent);
    expect(reparsed.description).toBe(newDesc);

    const restored = restoreFrontmatterRawBlock(
      updatedContent,
      parsed.descriptionRawBlock!,
      parsed.description!,
    );
    expect(restored).toBe(src);
  });

  it('handles literal block scalar (|) with trailing blank lines before next key', () => {
    const src = [
      '---',
      'name: literal-test',
      'description: |',
      '  First line of description.',
      '  Second line of description.',
      '',
      'extra: keep-me',
      '---',
      'Body',
    ].join('\n');

    const parsed = parseFrontmatter(src);
    const { updatedContent } = patchFrontmatterDescription(src, '简洁中文描述');
    expect(updatedContent).toContain('\n\nextra: keep-me\n');
    expect(parseFrontmatter(updatedContent).description).toBe('简洁中文描述');
  });
});
