import { execSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirnameSafe(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const args = new Set(process.argv.slice(2));
const skipBuild = args.has('--skip-build');
const withoutWatcher = args.has('--no-watcher');
const doRefresh = args.has('--refresh');

function dirnameSafe(p) {
  return resolve(p, '..');
}

const targetDir = join(homedir(), '.gemini', 'config', 'plugins', 'slash-translator');

if (!skipBuild) {
  console.log('Building slash-translator UI and Node bundles...');
  execSync('npm run build', {
    cwd: rootDir,
    stdio: 'inherit',
  });
}

const requiredArtifacts = [
  join(rootDir, 'dist', 'app.html'),
  join(rootDir, 'dist', 'server.mjs'),
  join(rootDir, 'dist', 'watcher.mjs'),
  join(rootDir, 'dist', 'session-start.mjs'),
];
for (const file of requiredArtifacts) {
  if (!existsSync(file)) {
    throw new Error(`Missing build artifact: ${file}`);
  }
}

const appHtmlText = readFileSync(join(rootDir, 'dist', 'app.html'), 'utf-8');
const appHtmlBytes = Buffer.byteLength(appHtmlText, 'utf-8');
if (appHtmlBytes === 0 || appHtmlBytes >= 10 * 1024 * 1024) {
  throw new Error(`Invalid dist/app.html size: ${appHtmlBytes} bytes`);
}
if (
  /<script[^>]+src\s*=\s*["']https?:/i.test(appHtmlText) ||
  /<link[^>]+href\s*=\s*["']https?:/i.test(appHtmlText)
) {
  throw new Error('CSP violation: dist/app.html contains external http(s) script or link tags');
}

mkdirSync(targetDir, { recursive: true });
mkdirSync(join(targetDir, 'dist'), { recursive: true });

cpSync(join(rootDir, 'plugin', 'plugin.json'), join(targetDir, 'plugin.json'));
cpSync(join(rootDir, 'plugin', 'mcp_config.json'), join(targetDir, 'mcp_config.json'));
cpSync(join(rootDir, 'plugin', 'hooks.json'), join(targetDir, 'hooks.json'));
cpSync(join(rootDir, 'plugin', 'assets'), join(targetDir, 'assets'), { recursive: true });
cpSync(join(rootDir, 'plugin', 'skills'), join(targetDir, 'skills'), { recursive: true });

cpSync(join(rootDir, 'dist', 'app.html'), join(targetDir, 'dist', 'app.html'));
cpSync(join(rootDir, 'dist', 'server.mjs'), join(targetDir, 'dist', 'server.mjs'));
cpSync(join(rootDir, 'dist', 'watcher.mjs'), join(targetDir, 'dist', 'watcher.mjs'));
cpSync(join(rootDir, 'dist', 'session-start.mjs'), join(targetDir, 'dist', 'session-start.mjs'));

const targetSidecarsDir = join(targetDir, 'sidecars');
if (!withoutWatcher) {
  cpSync(join(rootDir, 'plugin', 'sidecars'), targetSidecarsDir, { recursive: true });
} else if (existsSync(targetSidecarsDir)) {
  rmSync(targetSidecarsDir, { recursive: true, force: true });
}

function listFiles(dir, prefix = '') {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.runtime' || entry.name === 'data') continue;
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listFiles(full, rel));
    } else {
      out.push({ path: rel, bytes: statSync(full).size });
    }
  }
  return out;
}

console.log(`Deployed slash-translator to ${targetDir}:`);
for (const f of listFiles(targetDir)) {
  console.log(`  - ${f.path} (${(f.bytes / 1024).toFixed(1)} KB)`);
}

if (doRefresh) {
  const lsAddress = (process.env.ANTIGRAVITY_LS_ADDRESS || '').trim();
  const csrf = (process.env.ANTIGRAVITY_CSRF_TOKEN || '').trim();
  if (!lsAddress || !csrf) {
    console.log('Skipping RefreshMcpServers: ANTIGRAVITY_LS_ADDRESS or ANTIGRAVITY_CSRF_TOKEN not set.');
  } else {
    const res = await fetch(
      `http://${lsAddress}/exa.language_server_pb.LanguageServerService/RefreshMcpServers`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-codeium-csrf-token': csrf,
        },
        body: JSON.stringify({ serverName: 'slash-translator_st' }),
      },
    );
    console.log(`RefreshMcpServers HTTP ${res.status}: ${await res.text()}`);
  }
}
