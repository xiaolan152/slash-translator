import { existsSync, readFileSync, statSync, watch, type FSWatcher } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveAntigravityRoots } from '../core/paths.js';
import { TranslatorStore } from '../core/store.js';
import { syncCommands } from '../core/sync.js';

const DEBOUNCE_MS = 2_000;
const HEARTBEAT_INTERVAL_MS = 25_000;
const RECONCILE_INTERVAL_MS = 60_000;
const SELF_UPDATE_CHECK_MS = 3_000;

function readPluginVersion(pluginJsonPath: string): string {
  try {
    const parsed = JSON.parse(readFileSync(pluginJsonPath, 'utf8')) as { version?: unknown };
    return typeof parsed.version === 'string' ? parsed.version.trim() : '';
  } catch {
    return '';
  }
}

function readMtimeMs(filePath: string): number {
  try {
    return statSync(filePath).mtimeMs;
  } catch {
    return 0;
  }
}

export async function startWatcherDaemon(opts?: {
  dataDir?: string;
  pluginRoot?: string;
}): Promise<{ stop: () => void }> {
  const store = new TranslatorStore(opts?.dataDir);
  const roots = resolveAntigravityRoots();
  const startedAt = new Date().toISOString();

  const here = dirname(fileURLToPath(import.meta.url));
  const pluginRoot = opts?.pluginRoot ?? resolve(here, '..');
  const pluginJsonPath = resolve(pluginRoot, 'plugin.json');
  const watcherBundlePath = resolve(pluginRoot, 'dist', 'watcher.mjs');
  const bootVersion = readPluginVersion(pluginJsonPath);
  const bootMtime = readMtimeMs(watcherBundlePath);

  let closed = false;
  let syncing = false;
  let pendingSync = false;
  let suppressWatchUntil = 0;
  let debounceTimer: NodeJS.Timeout | null = null;
  let lastSyncAt: string | undefined;
  const watchers: FSWatcher[] = [];
  const watchedDirs: string[] = [];

  const writeHeartbeat = () => {
    if (closed) return;
    try {
      store.writeWatcherStatus({
        pid: process.pid,
        startedAt,
        lastHeartbeatAt: new Date().toISOString(),
        lastSyncAt,
        watchedDirs,
        version: bootVersion || '0.1.0',
      });
    } catch {
      // ignore transient write errors
    }
  };

  const runSync = async (reason: string) => {
    if (closed) return;
    if (syncing) {
      pendingSync = true;
      return;
    }

    const settings = store.getSettings();
    if (!settings.autoTranslate) {
      writeHeartbeat();
      return;
    }

    syncing = true;
    try {
      const cacheOnly = settings.provider === 'agent';
      const res = await syncCommands({
        store,
        cacheOnly,
      });
      lastSyncAt = new Date().toISOString();
      const changed = res.translated + res.fromCache + res.restoredToOriginal;
      if (changed > 0) {
        suppressWatchUntil = Date.now() + 3_000;
        console.log(
          `[slash-translator/watcher] (${reason}) synced ${changed} command(s) -> ${res.targetLanguage}`,
        );
      }
    } catch (err) {
      console.error(`[slash-translator/watcher] sync error (${reason}):`, err);
    } finally {
      syncing = false;
      writeHeartbeat();
      if (pendingSync && !closed) {
        pendingSync = false;
        scheduleSync('queued');
      }
    }
  };

  const scheduleSync = (reason: string) => {
    if (closed) return;
    if (Date.now() < suppressWatchUntil) return;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      void runSync(reason);
    }, DEBOUNCE_MS);
  };

  const candidateDirs = [
    roots.pluginsDir,
    roots.globalSkillsDir,
    roots.builtinSkillsDir,
    roots.builtinPluginsDir,
    ...roots.globalWorkflowsDirs,
  ];

  for (const dir of candidateDirs) {
    if (!existsSync(dir)) continue;
    try {
      const w = watch(dir, { recursive: true }, (_event, filename) => {
        if (!filename) {
          scheduleSync('dir-change');
          return;
        }
        const lower = String(filename).replace(/\\/g, '/').toLowerCase();
        // Ignore our own plugin edits and non-markdown noise
        if (lower.startsWith('slash-translator/')) return;
        if (lower.endsWith('.md') || lower.endsWith('plugin.json') || !lower.includes('.')) {
          scheduleSync(`fs:${lower}`);
        }
      });
      w.on('error', () => {
        // Ignore transient watch errors on removed subdirs
      });
      watchers.push(w);
      watchedDirs.push(dir);
    } catch {
      // Fallback to periodic reconciliation if recursive watch isn't supported
    }
  }

  writeHeartbeat();
  store.appendLog({
    action: 'watcher',
    summary: `Background watcher started (monitoring ${watchedDirs.length} directories)`,
  });

  // Initial sync shortly after boot
  const bootTimer = setTimeout(() => {
    void runSync('boot');
  }, 1500);

  const heartbeatInterval = setInterval(writeHeartbeat, HEARTBEAT_INTERVAL_MS);
  const reconcileInterval = setInterval(() => {
    void runSync('periodic');
  }, RECONCILE_INTERVAL_MS);

  const updateCheckInterval = setInterval(() => {
    if (closed || syncing) return;
    const curVer = readPluginVersion(pluginJsonPath);
    const curMtime = readMtimeMs(watcherBundlePath);
    const verChanged = Boolean(bootVersion && curVer && curVer !== bootVersion);
    const mtimeChanged = Boolean(bootMtime > 0 && curMtime > 0 && curMtime !== bootMtime);
    if (verChanged || mtimeChanged) {
      console.log('[slash-translator/watcher] detected plugin update on disk; restarting...');
      stop();
      process.exit(0);
    }
  }, SELF_UPDATE_CHECK_MS);

  const stop = () => {
    if (closed) return;
    closed = true;
    clearTimeout(bootTimer);
    if (debounceTimer) clearTimeout(debounceTimer);
    clearInterval(heartbeatInterval);
    clearInterval(reconcileInterval);
    clearInterval(updateCheckInterval);
    for (const w of watchers) {
      try {
        w.close();
      } catch {
        // ignore
      }
    }
  };

  return { stop };
}

const isDirectRun =
  typeof process.argv[1] === 'string' &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  const daemon = await startWatcherDaemon();
  process.on('SIGINT', () => {
    daemon.stop();
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    daemon.stop();
    process.exit(0);
  });
}
