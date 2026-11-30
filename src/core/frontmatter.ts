import { parse as parseYaml } from 'yaml';

export interface ParsedFrontmatter {
  hasFrontmatter: boolean;
  bom: boolean;
  eol: '\r\n' | '\n';
  name?: string;
  description?: string;
  descriptionRawBlock?: string;
  descriptionStartLine?: number;
  descriptionEndLine?: number;
  frontmatterStartLine: number;
  frontmatterEndLine: number;
  lines: string[];
}

const YAML_UNSAFE_START = /^[-?:,\[\]{}#&*!|>'"%@`\s]/;
const YAML_BOOLEAN_OR_NULL = /^(true|false|yes|no|on|off|null|~|[+-]?(\d+(\.\d+)?|\.\d+))$/i;

function splitLinesPreservingEol(content: string): { bom: boolean; eol: '\r\n' | '\n'; lines: string[] } {
  const bom = content.startsWith('\uFEFF');
  const withoutBom = bom ? content.slice(1) : content;
  const eol: '\r\n' | '\n' = withoutBom.includes('\r\n') ? '\r\n' : '\n';
  const lines = withoutBom.split(/\r?\n/);
  return { bom, eol, lines };
}

function findDescriptionLineSpan(
  fmLines: string[],
  fmLineOffset: number,
): { startLine: number; endLine: number; rawBlock: string } | null {
  let startIdx = -1;
  for (let i = 0; i < fmLines.length; i++) {
    if (/^description\s*:/.test(fmLines[i])) {
      startIdx = i;
      break;
    }
  }
  if (startIdx === -1) return null;

  const firstLine = fmLines[startIdx];
  const afterColon = firstLine.replace(/^description\s*:/, '').trim();
  const isBlockScalar = /^[>|][+-]?\d*[+-]?(\s+#.*)?$/.test(afterColon);

  let endIdx = startIdx;

  if (isBlockScalar || afterColon === '') {
    // Consume indented continuation lines (and intermediate blank lines)
    for (let i = startIdx + 1; i < fmLines.length; i++) {
      const line = fmLines[i];
      if (line.trim() === '') {
        endIdx = i;
        continue;
      }
      if (/^[ \t]+/.test(line)) {
        endIdx = i;
        continue;
      }
      break;
    }
    // Trim trailing blank lines so blank separator before next top-level key stays intact
    while (endIdx > startIdx && fmLines[endIdx].trim() === '') {
      endIdx--;
    }
  } else {
    // Inline or multi-line plain/quoted scalar: consume indented continuation lines until next 0-indent key/comment
    let quoteChar: '"' | "'" | null = null;
    if (afterColon.startsWith('"') && !isClosedDoubleQuote(afterColon)) {
      quoteChar = '"';
    } else if (afterColon.startsWith("'") && !isClosedSingleQuote(afterColon)) {
      quoteChar = "'";
    }

    for (let i = startIdx + 1; i < fmLines.length; i++) {
      const line = fmLines[i];
      if (quoteChar) {
        endIdx = i;
        const trimmed = line.trimEnd();
        if (quoteChar === '"' && isClosedDoubleQuote(afterColon + '\n' + fmLines.slice(startIdx + 1, i + 1).join('\n'))) {
          quoteChar = null;
        } else if (quoteChar === "'" && trimmed.endsWith("'")) {
          quoteChar = null;
        }
        continue;
      }
      if (line.trim() === '') {
        // Check if next non-empty line is indented
        let nextNonEmpty = i + 1;
        while (nextNonEmpty < fmLines.length && fmLines[nextNonEmpty].trim() === '') {
          nextNonEmpty++;
        }
        if (nextNonEmpty < fmLines.length && /^[ \t]+/.test(fmLines[nextNonEmpty])) {
          endIdx = i;
          continue;
        }
        break;
      }
      if (/^[ \t]+/.test(line)) {
        endIdx = i;
        continue;
      }
      break;
    }
    while (endIdx > startIdx && fmLines[endIdx].trim() === '') {
      endIdx--;
    }
  }

  return {
    startLine: fmLineOffset + startIdx,
    endLine: fmLineOffset + endIdx,
    rawBlock: fmLines.slice(startIdx, endIdx + 1).join('\n'),
  };
}

function isClosedDoubleQuote(s: string): boolean {
  if (!s.startsWith('"') || s.length < 2) return false;
  let escaped = false;
  for (let i = 1; i < s.length; i++) {
    const ch = s[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      return i === s.length - 1 || /^\s*(#.*)?$/.test(s.slice(i + 1));
    }
  }
  return false;
}

function isClosedSingleQuote(s: string): boolean {
  if (!s.startsWith("'") || s.length < 2) return false;
  for (let i = 1; i < s.length; i++) {
    if (s[i] === "'") {
      if (s[i + 1] === "'") {
        i++;
        continue;
      }
      return i === s.length - 1 || /^\s*(#.*)?$/.test(s.slice(i + 1));
    }
  }
  return false;
}

export function parseFrontmatter(content: string): ParsedFrontmatter {
  const { bom, eol, lines } = splitLinesPreservingEol(content);
  if (lines.length < 3 || lines[0].trim() !== '---') {
    return {
      hasFrontmatter: false,
      bom,
      eol,
      frontmatterStartLine: -1,
      frontmatterEndLine: -1,
      lines,
    };
  }

  let endLine = -1;
  for (let i = 1; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed === '---' || trimmed === '...') {
      endLine = i;
      break;
    }
  }
  if (endLine === -1) {
    return {
      hasFrontmatter: false,
      bom,
      eol,
      frontmatterStartLine: -1,
      frontmatterEndLine: -1,
      lines,
    };
  }

  const fmLines = lines.slice(1, endLine);
  const fmText = fmLines.join('\n');

  let parsedObj: Record<string, unknown> | null = null;
  try {
    const raw = parseYaml(fmText);
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      parsedObj = raw as Record<string, unknown>;
    }
  } catch {
    parsedObj = null;
  }

  const name = typeof parsedObj?.name === 'string' ? parsedObj.name.trim() : undefined;
  const description =
    typeof parsedObj?.description === 'string'
      ? parsedObj.description.replace(/\r\n/g, '\n').trim()
      : undefined;

  const span = findDescriptionLineSpan(fmLines, 1);

  return {
    hasFrontmatter: true,
    bom,
    eol,
    name,
    description,
    descriptionRawBlock: span?.rawBlock,
    descriptionStartLine: span?.startLine,
    descriptionEndLine: span?.endLine,
    frontmatterStartLine: 0,
    frontmatterEndLine: endLine,
    lines,
  };
}

export function formatDescriptionYamlLine(description: string): string {
  const normalized = description.replace(/\r\n/g, '\n').replace(/\s*\n\s*/g, ' ').trim();
  const needsQuotes =
    normalized.length === 0 ||
    YAML_UNSAFE_START.test(normalized) ||
    YAML_BOOLEAN_OR_NULL.test(normalized) ||
    normalized.includes(': ') ||
    normalized.endsWith(':') ||
    normalized.includes(' #') ||
    normalized.includes('\t') ||
    /["'\\]/.test(normalized);

  if (needsQuotes) {
    return `description: ${JSON.stringify(normalized)}`;
  }
  return `description: ${normalized}`;
}

export function patchFrontmatterDescription(
  content: string,
  newDescription: string,
): { updatedContent: string; normalizedDescription: string } {
  const parsed = parseFrontmatter(content);
  if (!parsed.hasFrontmatter) {
    throw new Error('File does not contain valid YAML frontmatter');
  }

  const normalized = newDescription.replace(/\r\n/g, '\n').replace(/\s*\n\s*/g, ' ').trim();
  if (!normalized) {
    throw new Error('Refusing to write an empty description');
  }

  const tryPatch = (yamlLine: string): string => {
    const nextLines = [...parsed.lines];
    if (
      parsed.descriptionStartLine !== undefined &&
      parsed.descriptionEndLine !== undefined
    ) {
      nextLines.splice(
        parsed.descriptionStartLine,
        parsed.descriptionEndLine - parsed.descriptionStartLine + 1,
        yamlLine,
      );
    } else {
      // Insert right before closing ---
      nextLines.splice(parsed.frontmatterEndLine, 0, yamlLine);
    }
    const joined = nextLines.join(parsed.eol);
    return parsed.bom ? `\uFEFF${joined}` : joined;
  };

  const verify = (candidate: string): boolean => {
    const check = parseFrontmatter(candidate);
    if (!check.hasFrontmatter) return false;
    if (parsed.name !== undefined && check.name !== parsed.name) return false;
    return check.description === normalized;
  };

  const preferredLine = formatDescriptionYamlLine(normalized);
  const firstCandidate = tryPatch(preferredLine);
  if (verify(firstCandidate)) {
    return { updatedContent: firstCandidate, normalizedDescription: normalized };
  }

  // Fallback to guaranteed YAML 1.2 double-quoted JSON scalar
  const fallbackLine = `description: ${JSON.stringify(normalized)}`;
  const secondCandidate = tryPatch(fallbackLine);
  if (verify(secondCandidate)) {
    return { updatedContent: secondCandidate, normalizedDescription: normalized };
  }

  throw new Error('YAML round-trip verification failed; refusing to modify file');
}

export function restoreFrontmatterRawBlock(
  content: string,
  originalRawBlock: string,
  fallbackOriginalDescription: string,
): string {
  const parsed = parseFrontmatter(content);
  if (!parsed.hasFrontmatter) {
    throw new Error('File does not contain valid YAML frontmatter');
  }

  if (
    originalRawBlock &&
    parsed.descriptionStartLine !== undefined &&
    parsed.descriptionEndLine !== undefined
  ) {
    const rawLines = originalRawBlock.replace(/\r\n/g, '\n').split('\n');
    const nextLines = [...parsed.lines];
    nextLines.splice(
      parsed.descriptionStartLine,
      parsed.descriptionEndLine - parsed.descriptionStartLine + 1,
      ...rawLines,
    );
    const joined = nextLines.join(parsed.eol);
    const candidate = parsed.bom ? `\uFEFF${joined}` : joined;
    const check = parseFrontmatter(candidate);
    if (check.hasFrontmatter && (parsed.name === undefined || check.name === parsed.name)) {
      return candidate;
    }
  }

  return patchFrontmatterDescription(content, fallbackOriginalDescription).updatedContent;
}
