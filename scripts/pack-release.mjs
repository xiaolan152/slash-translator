#!/usr/bin/env node
// Deterministic prebuilt GitHub Release & AGY Market tarball builder.
// Produces `release/slash-translator.tar.gz` and `release/slash-translator.tar.gz.sha256`
// with zero symlinks, strict plugin.json purity validation, SKILL.md name verification, and CSP check.

import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const args = new Set(process.argv.slice(2));
const skipBuild = args.has('--skip-build');

const PLUGIN_JSON_ALLOWED_KEYS = new Set([
  '$schema',
  'name',
  'displayName',
  'description',
  'version',
  'logo',
  'author',
  'homepage',
  'repository',
  'suggestedPrompts',
  'disabled',
  'skills',
  'license',
  'keywords',
  'extensions',
]);

if (!skipBuild) {
  console.log('[pack:release] Building UI and Node bundles...');
  execSync('npm run build', { cwd: rootDir, stdio: 'inherit' });
}

// 1. Validate plugin.json purity
const pluginJsonPath = join(rootDir, 'plugin', 'plugin.json');
const manifest = JSON.parse(readFileSync(pluginJsonPath, 'utf8'));
for (const key of Object.keys(manifest)) {
  if (!PLUGIN_JSON_ALLOWED_KEYS.has(key)) {
    throw new Error(`ERR_MANIFEST_PURITY: Unknown top-level key "${key}" in plugin/plugin.json`);
  }
}
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(manifest.name || '')) {
  throw new Error(`Invalid plugin name "${manifest.name}" (must be lowercase single-hyphen kebab-case)`);
}
if (manifest.logo && (/^(?:https?:|data:|file:|\/)/i.test(manifest.logo) || manifest.logo.includes('..'))) {
  throw new Error(`Invalid logo path "${manifest.logo}" (must be relative path inside package)`);
}

// 2. Validate SKILL.md folder/frontmatter name match
const skillMdPath = join(rootDir, 'plugin', 'skills', 'slash-translator', 'SKILL.md');
const skillText = readFileSync(skillMdPath, 'utf8');
const skillNameMatch = /^---\r?\n[\s\S]*?^\s*name\s*:\s*([^\r\n#]+)/m.exec(skillText);
if (!skillNameMatch || skillNameMatch[1].trim().replace(/^['"]|['"]$/g, '') !== 'slash-translator') {
  throw new Error('ERR_SKILL_NAME_MISMATCH: skills/slash-translator/SKILL.md frontmatter name must be "slash-translator"');
}

// 3. Validate dist/app.html CSP & size
const appHtmlPath = join(rootDir, 'dist', 'app.html');
const appHtml = readFileSync(appHtmlPath, 'utf8');
if (Buffer.byteLength(appHtml, 'utf8') === 0 || Buffer.byteLength(appHtml, 'utf8') >= 10 * 1024 * 1024) {
  throw new Error('Invalid dist/app.html size');
}
if (/<script[^>]+src\s*=\s*["']https?:/i.test(appHtml) || /<link[^>]+href\s*=\s*["']https?:/i.test(appHtml)) {
  throw new Error('CSP violation: dist/app.html contains external http(s) script or link tags');
}

// 4. Validate SVG logo has no <script> or on*= handlers
const logoPath = join(rootDir, 'plugin', 'assets', 'logo.svg');
const logoText = readFileSync(logoPath, 'utf8');
if (/<script\b|\bon[a-z]+\s*=/i.test(logoText)) {
  throw new Error('SVG logo contains forbidden script or event handler attributes');
}

// 5. Explicit self-contained file manifest (archivePath -> sourcePath)
const archiveEntries = [
  ['plugin.json', join(rootDir, 'plugin', 'plugin.json')],
  ['agy-market.json', join(rootDir, 'agy-market.json')],
  ['mcp_config.json', join(rootDir, 'plugin', 'mcp_config.json')],
  ['hooks.json', join(rootDir, 'plugin', 'hooks.json')],
  ['README.md', join(rootDir, 'README.md')],
  ['README.en.md', join(rootDir, 'README.en.md')],
  ['LICENSE', join(rootDir, 'LICENSE')],
  ['assets/logo.svg', join(rootDir, 'plugin', 'assets', 'logo.svg')],
  ['dist/app.html', join(rootDir, 'dist', 'app.html')],
  ['dist/server.mjs', join(rootDir, 'dist', 'server.mjs')],
  ['dist/watcher.mjs', join(rootDir, 'dist', 'watcher.mjs')],
  ['dist/session-start.mjs', join(rootDir, 'dist', 'session-start.mjs')],
  ['sidecars/watcher/sidecar.json', join(rootDir, 'plugin', 'sidecars', 'watcher', 'sidecar.json')],
  ['sidecars/watcher/main.mjs', join(rootDir, 'plugin', 'sidecars', 'watcher', 'main.mjs')],
  ['skills/slash-translator/SKILL.md', join(rootDir, 'plugin', 'skills', 'slash-translator', 'SKILL.md')],
];

for (const [rel, src] of archiveEntries) {
  if (!existsSync(src)) {
    throw new Error(`Missing required release file for "${rel}": ${src}`);
  }
  const st = statSync(src);
  if (!st.isFile()) {
    throw new Error(`Release entry "${rel}" is not a regular file`);
  }
}

// 6. Pure-Node deterministic POSIX ustar .tar.gz builder (zero symlinks, reproducible bytes)
function writeOctal(buf, offset, length, value) {
  const str = value.toString(8).padStart(length - 1, '0');
  buf.write(str, offset, length - 1, 'ascii');
  buf[offset + length - 1] = 0;
}

function buildUstarHeader(archivePath, sizeBytes) {
  const header = Buffer.alloc(512, 0);
  const pathBytes = Buffer.from(archivePath, 'utf8');
  if (pathBytes.length <= 100) {
    pathBytes.copy(header, 0);
  } else {
    const splitIdx = archivePath.lastIndexOf('/');
    const prefix = splitIdx > 0 ? archivePath.slice(0, splitIdx) : '';
    const name = splitIdx > 0 ? archivePath.slice(splitIdx + 1) : archivePath;
    if (Buffer.byteLength(name, 'utf8') > 100 || Buffer.byteLength(prefix, 'utf8') > 155) {
      throw new Error(`Archive path too long for ustar: ${archivePath}`);
    }
    header.write(name, 0, 100, 'utf8');
    header.write(prefix, 345, 155, 'utf8');
  }

  writeOctal(header, 100, 8, 0o644); // mode
  writeOctal(header, 108, 8, 0);     // uid
  writeOctal(header, 116, 8, 0);     // gid
  writeOctal(header, 124, 12, sizeBytes);
  writeOctal(header, 136, 12, 0);    // deterministic mtime (epoch 0)

  header.fill(0x20, 148, 156);       // checksum placeholder
  header[156] = '0'.charCodeAt(0);   // regular file typeflag
  header.write('ustar\0', 257, 6, 'ascii');
  header.write('00', 263, 2, 'ascii');

  let sum = 0;
  for (let i = 0; i < 512; i++) sum += header[i];
  const chk = sum.toString(8).padStart(6, '0');
  header.write(chk, 148, 6, 'ascii');
  header[154] = 0;
  header[155] = 0x20;
  return header;
}

const sortedEntries = [...archiveEntries].sort((a, b) => a[0].localeCompare(b[0]));
const tarChunks = [];

for (const [archivePath, srcPath] of sortedEntries) {
  const content = readFileSync(srcPath);
  tarChunks.push(buildUstarHeader(archivePath, content.length));
  tarChunks.push(content);
  const rem = content.length % 512;
  if (rem !== 0) {
    tarChunks.push(Buffer.alloc(512 - rem, 0));
  }
}
// Standard 1024-byte EOF marker
tarChunks.push(Buffer.alloc(1024, 0));

const tarBuf = Buffer.concat(tarChunks);
const gzBuf = gzipSync(tarBuf, { level: 9, mtime: 0 });
const sha256 = createHash('sha256').update(gzBuf).digest('hex');

const releaseDir = join(rootDir, 'release');
mkdirSync(releaseDir, { recursive: true });
const tarFileName = 'slash-translator.tar.gz';
const tarPath = join(releaseDir, tarFileName);
const shaPath = join(releaseDir, `${tarFileName}.sha256`);

writeFileSync(tarPath, gzBuf);
writeFileSync(shaPath, `${sha256}  ${tarFileName}\n`, 'utf8');

console.log(`[pack:release] Created ${tarPath}`);
console.log(`  - Version: v${manifest.version}`);
console.log(`  - Files:   ${sortedEntries.length}`);
console.log(`  - Size:    ${(gzBuf.length / 1024).toFixed(1)} KB (${gzBuf.length} bytes)`);
console.log(`  - SHA-256: ${sha256}`);
console.log(`  - Checksum file: ${shaPath}`);
