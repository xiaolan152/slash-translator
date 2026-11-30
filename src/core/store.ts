import {
  existsSync,
  mkdirSync,
  openSync,
  closeSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import {
  DEFAULT_SETTINGS,
  type ActivityLogEntry,
  type ManifestRecord,
  type PluginSettings,
  type TranslationCacheEntry,
  type WatcherStatus,
} from '../shared/types.js';
import { makeCacheKey, resolveDataDir } from './paths.js';

export interface ManifestFile {
  version: 1;
  records: Record<string, ManifestRecord>;
}

export interface CacheFile {
  version: 1;
  entries: Record<string, TranslationCacheEntry>;
}

export interface LogsFile {
  version: 1;
  entries: ActivityLogEntry[];
}

const MAX_LOGS = 200;
const LOCK_STALE_MS = 25_000;
const LOCK_RETRY_MS = 40;
const LOCK_MAX_WAIT_MS = 6_000;

function sleepSync(ms: number): void {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    // short spin for rare lock contention
  }
}

export function atomicWriteJson(filePath: string, data: unknown): void {
  mkdirSync(dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`;
  const payload = JSON.stringify(data, null, 2) + '\n';
  writeFileSync(tmpPath, payload, 'utf8');
  try {
    renameSync(tmpPath, filePath);
  } catch {
    // Fallback on Windows if target is briefly locked by AV/indexers
    try {
      writeFileSync(filePath, payload, 'utf8');
    } finally {
      if (existsSync(tmpPath)) {
        try {
          unlinkSync(tmpPath);
        } catch {
          // ignore cleanup failure
        }
      }
    }
  }
}

function readJsonSafe<T>(filePath: string, fallback: T): T {
  if (!existsSync(filePath)) return fallback;
  try {
    const raw = readFileSync(filePath, 'utf8');
    if (!raw.trim()) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export class TranslatorStore {
  public readonly dataDir: string;
  private readonly settingsPath: string;
  private readonly manifestPath: string;
  private readonly cachePath: string;
  private readonly logsPath: string;
  private readonly watcherStatusPath: string;
  private readonly lockPath: string;

  constructor(dataDir?: string) {
    this.dataDir = resolveDataDir(dataDir);
    mkdirSync(this.dataDir, { recursive: true });
    this.settingsPath = join(this.dataDir, 'settings.json');
    this.manifestPath = join(this.dataDir, 'manifest.json');
    this.cachePath = join(this.dataDir, 'cache.json');
    this.logsPath = join(this.dataDir, 'logs.json');
    this.watcherStatusPath = join(this.dataDir, 'watcher-status.json');
    this.lockPath = join(this.dataDir, '.store.lock');
  }

  public withLock<T>(fn: () => T): T {
    mkdirSync(this.dataDir, { recursive: true });
    const deadline = Date.now() + LOCK_MAX_WAIT_MS;
    let acquired = false;

    while (!acquired) {
      try {
        const fd = openSync(this.lockPath, 'wx');
        writeFileSync(fd, JSON.stringify({ pid: process.pid, ts: Date.now() }));
        closeSync(fd);
        acquired = true;
      } catch (err: unknown) {
        const code = (err as NodeJS.ErrnoException)?.code;
        if (code !== 'EEXIST') {
          break;
        }
        // Check stale lock
        try {
          const st = statSync(this.lockPath);
          if (Date.now() - st.mtimeMs > LOCK_STALE_MS) {
            unlinkSync(this.lockPath);
            continue;
          }
        } catch {
          continue;
        }
        if (Date.now() >= deadline) {
          // Force break stale/deadlock to avoid hanging MCP tool
          try {
            unlinkSync(this.lockPath);
          } catch {
            // ignore
          }
          break;
        }
        sleepSync(LOCK_RETRY_MS);
      }
    }

    try {
      return fn();
    } finally {
      if (acquired && existsSync(this.lockPath)) {
        try {
          unlinkSync(this.lockPath);
        } catch {
          // ignore
        }
      }
    }
  }

  public getSettings(): PluginSettings {
    const raw = readJsonSafe<Partial<PluginSettings>>(this.settingsPath, {});
    return {
      ...DEFAULT_SETTINGS,
      ...raw,
      excludedPlugins: Array.isArray(raw.excludedPlugins)
        ? Array.from(new Set(raw.excludedPlugins.map((s) => String(s).trim()).filter(Boolean)))
        : [...DEFAULT_SETTINGS.excludedPlugins],
      excludedCommands: Array.isArray(raw.excludedCommands)
        ? Array.from(new Set(raw.excludedCommands.map((s) => String(s).trim()).filter(Boolean)))
        : [...DEFAULT_SETTINGS.excludedCommands],
      knownWorkspaces: Array.isArray(raw.knownWorkspaces)
        ? Array.from(new Set(raw.knownWorkspaces.map((s) => String(s).trim()).filter(Boolean)))
        : [],
    };
  }

  public saveSettings(patch: Partial<PluginSettings>): PluginSettings {
    return this.withLock(() => {
      const merged: PluginSettings = {
        ...this.getSettings(),
        ...patch,
      };
      merged.excludedPlugins = Array.from(
        new Set(merged.excludedPlugins.map((s) => s.trim()).filter(Boolean)),
      );
      merged.excludedCommands = Array.from(
        new Set(merged.excludedCommands.map((s) => s.trim()).filter(Boolean)),
      );
      merged.knownWorkspaces = Array.from(
        new Set(merged.knownWorkspaces.map((s) => s.trim()).filter(Boolean)),
      );
      atomicWriteJson(this.settingsPath, merged);
      return merged;
    });
  }

  public registerWorkspaces(paths: string[]): PluginSettings {
    const clean = paths.map((p) => p.trim()).filter(Boolean);
    if (clean.length === 0) return this.getSettings();
    return this.withLock(() => {
      const current = this.getSettings();
      const set = new Set(current.knownWorkspaces);
      let changed = false;
      for (const p of clean) {
        if (!set.has(p)) {
          set.add(p);
          changed = true;
        }
      }
      if (!changed) return current;
      const updated = { ...current, knownWorkspaces: Array.from(set).slice(-30) };
      atomicWriteJson(this.settingsPath, updated);
      return updated;
    });
  }

  public getManifest(): Record<string, ManifestRecord> {
    const file = readJsonSafe<ManifestFile>(this.manifestPath, { version: 1, records: {} });
    return file.records && typeof file.records === 'object' ? file.records : {};
  }

  public upsertManifestRecords(records: ManifestRecord[]): void {
    if (records.length === 0) return;
    this.withLock(() => {
      const current = this.getManifest();
      for (const rec of records) {
        current[rec.id] = rec;
      }
      atomicWriteJson(this.manifestPath, { version: 1, records: current } satisfies ManifestFile);
    });
  }

  public deleteManifestRecord(id: string): void {
    this.withLock(() => {
      const current = this.getManifest();
      if (id in current) {
        delete current[id];
        atomicWriteJson(this.manifestPath, { version: 1, records: current } satisfies ManifestFile);
      }
    });
  }

  public getCacheMap(): Record<string, TranslationCacheEntry> {
    const file = readJsonSafe<CacheFile>(this.cachePath, { version: 1, entries: {} });
    return file.entries && typeof file.entries === 'object' ? file.entries : {};
  }

  public getCachedTranslation(
    originalHash: string,
    targetLanguage: string,
    style: string,
    compactMenuMode = false,
    summarizeMode = false,
  ): TranslationCacheEntry | undefined {
    const map = this.getCacheMap();
    return map[
      makeCacheKey(originalHash, targetLanguage, style, compactMenuMode, summarizeMode)
    ];
  }

  public setCachedTranslations(
    items: Array<{
      originalHash: string;
      targetLanguage: string;
      style: string;
      compactMenuMode?: boolean;
      summarizeMode?: boolean;
      entry: TranslationCacheEntry;
    }>,
  ): void {
    if (items.length === 0) return;
    this.withLock(() => {
      const map = this.getCacheMap();
      for (const item of items) {
        map[
          makeCacheKey(
            item.originalHash,
            item.targetLanguage,
            item.style,
            Boolean(item.compactMenuMode),
            Boolean(item.summarizeMode),
          )
        ] = item.entry;
      }
      atomicWriteJson(this.cachePath, { version: 1, entries: map } satisfies CacheFile);
    });
  }

  public clearCache(): number {
    return this.withLock(() => {
      const count = Object.keys(this.getCacheMap()).length;
      atomicWriteJson(this.cachePath, { version: 1, entries: {} } satisfies CacheFile);
      return count;
    });
  }

  public getLogs(): ActivityLogEntry[] {
    const file = readJsonSafe<LogsFile>(this.logsPath, { version: 1, entries: [] });
    return Array.isArray(file.entries) ? file.entries : [];
  }

  public appendLog(entry: Omit<ActivityLogEntry, 'id' | 'timestamp'>): ActivityLogEntry {
    return this.withLock(() => {
      const logs = this.getLogs();
      const created: ActivityLogEntry = {
        ...entry,
        id: randomUUID().slice(0, 12),
        timestamp: new Date().toISOString(),
      };
      const next = [created, ...logs].slice(0, MAX_LOGS);
      atomicWriteJson(this.logsPath, { version: 1, entries: next } satisfies LogsFile);
      return created;
    });
  }

  public getWatcherStatus(): { status: WatcherStatus | null; running: boolean } {
    const status = readJsonSafe<WatcherStatus | null>(this.watcherStatusPath, null);
    if (!status || !status.lastHeartbeatAt) {
      return { status: null, running: false };
    }
    const ageMs = Date.now() - Date.parse(status.lastHeartbeatAt);
    const alive = Number.isFinite(ageMs) && ageMs >= -10_000 && ageMs < 90_000;
    return { status, running: alive };
  }

  public writeWatcherStatus(status: WatcherStatus): void {
    atomicWriteJson(this.watcherStatusPath, status);
  }
}
