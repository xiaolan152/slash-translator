import { readFileSync, writeFileSync } from 'node:fs';
import {
  type CommandEntry,
  type ManifestRecord,
  type PluginSettings,
  type SyncResult,
  type TranslationEngineTag,
  type TranslationStyle,
} from '../shared/types.js';
import {
  parseFrontmatter,
  patchFrontmatterDescription,
  restoreFrontmatterRawBlock,
} from './frontmatter.js';
import { detectLanguage, isSameTargetLanguage, normalizeLanguageCode } from './language.js';
import { makeCacheKey, sha256Text, type AntigravityRoots } from './paths.js';
import { scanCommands } from './scanner.js';
import { TranslatorStore } from './store.js';
import { defaultHttpClient, translateBatch, type HttpClientFn } from './translator.js';

export interface SyncOptions {
  store: TranslatorStore;
  roots?: Partial<AntigravityRoots>;
  extraWorkspaces?: string[];
  commandIds?: string[];
  force?: boolean;
  cacheOnly?: boolean;
  respectLocks?: boolean;
  httpClient?: HttpClientFn;
}

export function formatStyledDescription(
  translated: string,
  original: string,
  style: TranslationStyle,
): string {
  const cleanTrans = translated.replace(/\r\n/g, '\n').replace(/\s*\n\s*/g, ' ').trim();
  const cleanOrig = original.replace(/\r\n/g, '\n').replace(/\s*\n\s*/g, ' ').trim();
  if (style === 'bilingual' && cleanTrans && cleanOrig && cleanTrans !== cleanOrig) {
    return `${cleanTrans} | ${cleanOrig}`;
  }
  return cleanTrans;
}

function writeFileAtomicallyOrDirect(filePath: string, content: string): void {
  writeFileSync(filePath, content, 'utf8');
}

export async function syncCommands(options: SyncOptions): Promise<SyncResult> {
  const { store, roots, extraWorkspaces } = options;
  const settings = store.getSettings();
  const targetLang = normalizeLanguageCode(settings.targetLanguage);
  const manifest = store.getManifest();
  const cacheMap = store.getCacheMap();
  const respectLocks = options.respectLocks ?? true;

  const { commands } = scanCommands({
    roots,
    extraWorkspaces,
    settings,
    manifest,
    cacheMap,
  });

  const targetIdSet = options.commandIds ? new Set(options.commandIds) : null;
  const result: SyncResult = {
    targetLanguage: targetLang,
    translated: 0,
    fromCache: 0,
    restoredToOriginal: 0,
    skipped: 0,
    failed: 0,
    errors: [],
  };

  const toTranslateRemote: Array<{
    cmd: CommandEntry;
    originalText: string;
    originalHash: string;
    originalRawBlock: string;
    originalLang: string;
  }> = [];

  const updatedRecords: ManifestRecord[] = [];
  const newCacheItems: Array<{
    originalHash: string;
    targetLanguage: string;
    style: string;
    compactMenuMode?: boolean;
    summarizeMode?: boolean;
    entry: { translatedText: string; engine: TranslationEngineTag; updatedAt: string };
  }> = [];

  for (const cmd of commands) {
    if (targetIdSet && !targetIdSet.has(cmd.id)) {
      continue;
    }
    if (cmd.status === 'excluded') {
      result.skipped++;
      continue;
    }

    const existingRec = manifest[cmd.id];

    // Respect user-locked translations when target language & style match and not forced
    if (
      respectLocks &&
      existingRec?.locked &&
      !options.force &&
      cmd.status === 'translated'
    ) {
      result.skipped++;
      continue;
    }

    // Do not auto-retranslate manually restored items unless explicitly forced or targeted by ID
    if (cmd.status === 'restored' && !options.force && !targetIdSet) {
      result.skipped++;
      continue;
    }

    if (cmd.status === 'translated' && !options.force) {
      result.skipped++;
      continue;
    }

    // Determine authoritative source text (always translate from originalDescription, never double-translate!)
    let rawContent: string;
    try {
      rawContent = readFileSync(cmd.filePath, 'utf8');
    } catch (err) {
      result.failed++;
      result.errors.push({ id: cmd.id, commandName: cmd.commandName, error: (err as Error).message });
      continue;
    }

    const parsed = parseFrontmatter(rawContent);
    if (!parsed.hasFrontmatter || !parsed.description) {
      result.skipped++;
      continue;
    }

    const currentHash = sha256Text(parsed.description);
    const isUpstreamChanged =
      Boolean(existingRec) &&
      currentHash !== existingRec.translatedHash &&
      currentHash !== existingRec.originalHash;

    const originalText =
      !existingRec || isUpstreamChanged ? parsed.description : existingRec.originalDescription;
    const originalRawBlock =
      !existingRec || isUpstreamChanged
        ? (parsed.descriptionRawBlock ?? '')
        : existingRec.originalRawBlock;
    const originalHash = sha256Text(originalText);
    const originalLang = detectLanguage(originalText);

    // Case 1: Original language already matches targetLanguage!
    if (isSameTargetLanguage(originalLang, targetLang)) {
      if (currentHash !== originalHash) {
        // Restore original bytes cleanly instead of translating back into original language
        try {
          const restoredContent = restoreFrontmatterRawBlock(
            rawContent,
            originalRawBlock,
            originalText,
          );
          writeFileAtomicallyOrDirect(cmd.filePath, restoredContent);
          result.restoredToOriginal++;
          if (existingRec) {
            updatedRecords.push({
              ...existingRec,
              originalDescription: originalText,
              originalRawBlock,
              originalHash,
              originalLanguage: originalLang,
              translatedDescription: originalText,
              translatedHash: originalHash,
              targetLanguage: targetLang,
              style: settings.style,
              restored: false,
              lastError: undefined,
              updatedAt: new Date().toISOString(),
            });
          }
        } catch (err) {
          result.failed++;
          result.errors.push({ id: cmd.id, commandName: cmd.commandName, error: (err as Error).message });
        }
      } else {
        result.skipped++;
      }
      continue;
    }

    // Case 2: Check local multi-language cache (instant zero-network switch!)
    const cacheKey = makeCacheKey(
      originalHash,
      targetLang,
      settings.style,
      settings.compactMenuMode,
      settings.summarizeMode,
    );
    const cached = !options.force ? cacheMap[cacheKey] : undefined;
    if (cached && cached.translatedText.trim()) {
      try {
        const { updatedContent, normalizedDescription } = patchFrontmatterDescription(
          rawContent,
          cached.translatedText,
        );
        writeFileAtomicallyOrDirect(cmd.filePath, updatedContent);
        const now = new Date().toISOString();
        updatedRecords.push({
          id: cmd.id,
          filePath: cmd.filePath,
          commandName: cmd.commandName,
          originalDescription: originalText,
          originalRawBlock,
          originalHash,
          originalLanguage: originalLang,
          translatedDescription: normalizedDescription,
          translatedHash: sha256Text(normalizedDescription),
          targetLanguage: targetLang,
          style: settings.style,
          engine: cached.engine,
          locked: Boolean(existingRec?.locked && existingRec.targetLanguage === targetLang),
          restored: false,
          lastError: undefined,
          updatedAt: now,
        });
        result.fromCache++;
      } catch (err) {
        result.failed++;
        result.errors.push({ id: cmd.id, commandName: cmd.commandName, error: (err as Error).message });
      }
      continue;
    }

    if (options.cacheOnly) {
      result.skipped++;
      continue;
    }

    toTranslateRemote.push({
      cmd,
      originalText,
      originalHash,
      originalRawBlock,
      originalLang,
    });
  }

  // Case 3: Remote translation batch
  if (toTranslateRemote.length > 0 && !options.cacheOnly) {
    try {
      const batchRes = await translateBatch(
        toTranslateRemote.map((item) => ({ id: item.cmd.id, text: item.originalText })),
        targetLang,
        settings,
        options.httpClient ?? defaultHttpClient,
      );

      for (const item of toTranslateRemote) {
        const rawTranslated = batchRes.translations[item.cmd.id];
        if (!rawTranslated || !rawTranslated.trim()) {
          result.failed++;
          const errMsg = 'Translator returned empty result';
          result.errors.push({ id: item.cmd.id, commandName: item.cmd.commandName, error: errMsg });
          continue;
        }

        const formatted = formatStyledDescription(rawTranslated, item.originalText, settings.style);
        try {
          const currentFile = readFileSync(item.cmd.filePath, 'utf8');
          const { updatedContent, normalizedDescription } = patchFrontmatterDescription(
            currentFile,
            formatted,
          );
          writeFileAtomicallyOrDirect(item.cmd.filePath, updatedContent);
          const now = new Date().toISOString();
          updatedRecords.push({
            id: item.cmd.id,
            filePath: item.cmd.filePath,
            commandName: item.cmd.commandName,
            originalDescription: item.originalText,
            originalRawBlock: item.originalRawBlock,
            originalHash: item.originalHash,
            originalLanguage: item.originalLang,
            translatedDescription: normalizedDescription,
            translatedHash: sha256Text(normalizedDescription),
            targetLanguage: targetLang,
            style: settings.style,
            engine: batchRes.engine,
            locked: false,
            restored: false,
            lastError: undefined,
            updatedAt: now,
          });
          newCacheItems.push({
            originalHash: item.originalHash,
            targetLanguage: targetLang,
            style: settings.style,
            compactMenuMode: settings.compactMenuMode,
            summarizeMode: settings.summarizeMode,
            entry: {
              translatedText: normalizedDescription,
              engine: batchRes.engine,
              updatedAt: now,
            },
          });
          result.translated++;
        } catch (err) {
          const errMsg = (err as Error).message;
          result.failed++;
          result.errors.push({ id: item.cmd.id, commandName: item.cmd.commandName, error: errMsg });
        }
      }
    } catch (batchErr) {
      const errMsg = (batchErr as Error).message;
      const now = new Date().toISOString();
      for (const item of toTranslateRemote) {
        result.failed++;
        result.errors.push({ id: item.cmd.id, commandName: item.cmd.commandName, error: errMsg });
        const existingRec = manifest[item.cmd.id];
        if (existingRec) {
          updatedRecords.push({ ...existingRec, lastError: errMsg, updatedAt: now });
        }
      }
      store.appendLog({
        action: 'error',
        summary: `Translation failed (${targetLang}): ${errMsg}`,
        count: toTranslateRemote.length,
        targetLanguage: targetLang,
        engine: settings.provider,
      });
    }
  }

  store.upsertManifestRecords(updatedRecords);
  store.setCachedTranslations(newCacheItems);

  const totalChanged = result.translated + result.fromCache + result.restoredToOriginal;
  if (totalChanged > 0) {
    store.appendLog({
      action: 'translate',
      summary: `Synced ${totalChanged} command(s) to ${targetLang} (${result.translated} translated, ${result.fromCache} cached, ${result.restoredToOriginal} native restored)`,
      count: totalChanged,
      targetLanguage: targetLang,
      engine: settings.provider,
    });
  }

  return result;
}

export async function switchTargetLanguage(options: {
  store: TranslatorStore;
  targetLanguage: string;
  autoTranslate?: boolean;
  roots?: Partial<AntigravityRoots>;
  extraWorkspaces?: string[];
  httpClient?: HttpClientFn;
}): Promise<{ settings: PluginSettings; syncResult: SyncResult }> {
  const normalized = normalizeLanguageCode(options.targetLanguage);
  const updatedSettings = options.store.saveSettings({ targetLanguage: normalized });
  const shouldAutoTranslate =
    options.autoTranslate ?? updatedSettings.autoTranslateOnLanguageSwitch;

  const syncResult = await syncCommands({
    store: options.store,
    roots: options.roots,
    extraWorkspaces: options.extraWorkspaces,
    cacheOnly: !shouldAutoTranslate || updatedSettings.provider === 'agent',
    respectLocks: false,
    httpClient: options.httpClient,
  });

  options.store.appendLog({
    action: 'switch-language',
    summary: `Switched target language to ${normalized} (${syncResult.fromCache} cached, ${syncResult.translated} translated, ${syncResult.restoredToOriginal} native)`,
    count: syncResult.fromCache + syncResult.translated + syncResult.restoredToOriginal,
    targetLanguage: normalized,
  });

  return { settings: updatedSettings, syncResult };
}

export function applyCustomTranslations(options: {
  store: TranslatorStore;
  items: Array<{ id: string; description: string }>;
  source: 'manual' | 'agent';
  lock?: boolean;
  roots?: Partial<AntigravityRoots>;
  extraWorkspaces?: string[];
}): { applied: number; failed: Array<{ id: string; error: string }> } {
  const { store, items, source } = options;
  const settings = store.getSettings();
  const targetLang = normalizeLanguageCode(settings.targetLanguage);
  const manifest = store.getManifest();
  const cacheMap = store.getCacheMap();
  const { commands } = scanCommands({
    roots: options.roots,
    extraWorkspaces: options.extraWorkspaces,
    settings,
    manifest,
    cacheMap,
  });
  const byId = new Map(commands.map((c) => [c.id, c]));

  const updatedRecords: ManifestRecord[] = [];
  const cacheItems: Array<{
    originalHash: string;
    targetLanguage: string;
    style: string;
    compactMenuMode?: boolean;
    summarizeMode?: boolean;
    entry: { translatedText: string; engine: TranslationEngineTag; updatedAt: string };
  }> = [];
  const failed: Array<{ id: string; error: string }> = [];
  let applied = 0;

  for (const item of items) {
    const cmd = byId.get(item.id);
    if (!cmd) {
      failed.push({ id: item.id, error: 'Command ID not found' });
      continue;
    }
    const text = item.description.trim();
    if (!text) {
      failed.push({ id: item.id, error: 'Description cannot be empty' });
      continue;
    }

    try {
      const rawContent = readFileSync(cmd.filePath, 'utf8');
      const parsed = parseFrontmatter(rawContent);
      if (!parsed.hasFrontmatter || !parsed.description) {
        failed.push({ id: item.id, error: 'Invalid frontmatter' });
        continue;
      }

      const existingRec = manifest[cmd.id];
      const currentHash = sha256Text(parsed.description);
      const isUpstreamChanged =
        Boolean(existingRec) &&
        currentHash !== existingRec.translatedHash &&
        currentHash !== existingRec.originalHash;

      const originalText =
        !existingRec || isUpstreamChanged ? parsed.description : existingRec.originalDescription;
      const originalRawBlock =
        !existingRec || isUpstreamChanged
          ? (parsed.descriptionRawBlock ?? '')
          : existingRec.originalRawBlock;
      const originalHash = sha256Text(originalText);
      const originalLang = detectLanguage(originalText);

      const finalText =
        source === 'manual'
          ? text
          : formatStyledDescription(text, originalText, settings.style);

      const { updatedContent, normalizedDescription } = patchFrontmatterDescription(
        rawContent,
        finalText,
      );
      writeFileAtomicallyOrDirect(cmd.filePath, updatedContent);

      const now = new Date().toISOString();
      const locked = options.lock ?? source === 'manual';
      updatedRecords.push({
        id: cmd.id,
        filePath: cmd.filePath,
        commandName: cmd.commandName,
        originalDescription: originalText,
        originalRawBlock,
        originalHash,
        originalLanguage: originalLang,
        translatedDescription: normalizedDescription,
        translatedHash: sha256Text(normalizedDescription),
        targetLanguage: targetLang,
        style: settings.style,
        engine: source,
        locked,
        restored: false,
        lastError: undefined,
        updatedAt: now,
      });

      cacheItems.push({
        originalHash,
        targetLanguage: targetLang,
        style: settings.style,
        compactMenuMode: settings.compactMenuMode,
        summarizeMode: settings.summarizeMode,
        entry: {
          translatedText: normalizedDescription,
          engine: source,
          updatedAt: now,
        },
      });
      applied++;
    } catch (err) {
      failed.push({ id: item.id, error: (err as Error).message });
    }
  }

  store.upsertManifestRecords(updatedRecords);
  store.setCachedTranslations(cacheItems);

  if (applied > 0) {
    store.appendLog({
      action: source === 'manual' ? 'edit' : 'translate',
      summary:
        source === 'manual'
          ? `Manually edited ${applied} command description(s)`
          : `AI refined ${applied} command description(s) to ${targetLang}`,
      count: applied,
      targetLanguage: targetLang,
      engine: source,
    });
  }

  return { applied, failed };
}

export function restoreCommands(options: {
  store: TranslatorStore;
  commandIds?: string[];
  all?: boolean;
  roots?: Partial<AntigravityRoots>;
  extraWorkspaces?: string[];
}): { restored: number; skipped: number; failed: Array<{ id: string; error: string }> } {
  const { store } = options;
  const manifest = store.getManifest();
  const targetIds = options.all
    ? Object.keys(manifest)
    : (options.commandIds ?? []);

  let restored = 0;
  let skipped = 0;
  const failed: Array<{ id: string; error: string }> = [];
  const updatedRecords: ManifestRecord[] = [];

  for (const id of targetIds) {
    const rec = manifest[id];
    if (!rec) {
      skipped++;
      continue;
    }
    try {
      const currentContent = readFileSync(rec.filePath, 'utf8');
      const restoredContent = restoreFrontmatterRawBlock(
        currentContent,
        rec.originalRawBlock,
        rec.originalDescription,
      );
      if (restoredContent !== currentContent) {
        writeFileAtomicallyOrDirect(rec.filePath, restoredContent);
        restored++;
      } else {
        skipped++;
      }
      updatedRecords.push({
        ...rec,
        restored: true,
        locked: false,
        lastError: undefined,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      failed.push({ id, error: (err as Error).message });
    }
  }

  store.upsertManifestRecords(updatedRecords);

  if (restored > 0) {
    store.appendLog({
      action: 'restore',
      summary: `Restored ${restored} command(s) to original description`,
      count: restored,
    });
  }

  return { restored, skipped, failed };
}
