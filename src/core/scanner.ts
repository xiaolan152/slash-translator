import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import type {
  CommandEntry,
  CommandSourceType,
  CommandStats,
  CommandStatus,
  ManifestRecord,
  PluginSettings,
  TranslationCacheEntry,
} from '../shared/types.js';
import { parseFrontmatter } from './frontmatter.js';
import { detectLanguage, isSameTargetLanguage, normalizeLanguageCode } from './language.js';
import {
  makeCacheKey,
  makeCommandId,
  normalizeFilePath,
  resolveAntigravityRoots,
  sha256Text,
  type AntigravityRoots,
} from './paths.js';

export interface DiscoveredFile {
  filePath: string;
  sourceType: CommandSourceType;
  fallbackName: string;
  pluginDir?: string;
  pluginName?: string;
  pluginDisplayName?: string;
  pluginDisabled?: boolean;
  workspaceRoot?: string;
}

export interface ScanOptions {
  roots?: Partial<AntigravityRoots>;
  extraWorkspaces?: string[];
  settings: PluginSettings;
  manifest: Record<string, ManifestRecord>;
  cacheMap: Record<string, TranslationCacheEntry>;
}

export interface ScanOutput {
  commands: CommandEntry[];
  stats: CommandStats;
}

function safeReadDir(dir: string) {
  if (!existsSync(dir)) return [];
  try {
    return readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
}

function readJsoncLoose(filePath: string): Record<string, unknown> | null {
  if (!existsSync(filePath)) return null;
  try {
    const raw = readFileSync(filePath, 'utf8')
      .replace(/^\uFEFF/, '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:\\])\/\/.*$/gm, '$1')
      .replace(/,\s*([}\]])/g, '$1');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function readPluginEnabledOverrides(configJsonPath: string): Map<string, boolean> {
  const overrides = new Map<string, boolean>();
  const cfg = readJsoncLoose(configJsonPath);
  const pluginsMap = cfg?.plugins;
  if (pluginsMap && typeof pluginsMap === 'object') {
    for (const [dir, val] of Object.entries(pluginsMap as Record<string, unknown>)) {
      if (val && typeof val === 'object' && typeof (val as { enabled?: unknown }).enabled === 'boolean') {
        overrides.set(dir, (val as { enabled: boolean }).enabled);
      }
    }
  }
  return overrides;
}

function discoverSkillsUnder(
  skillsRoot: string,
  sourceType: CommandSourceType,
  meta: Omit<DiscoveredFile, 'filePath' | 'sourceType' | 'fallbackName'>,
): DiscoveredFile[] {
  const results: DiscoveredFile[] = [];
  for (const entry of safeReadDir(skillsRoot)) {
    if (!entry.isDirectory()) continue;
    const skillMd = join(skillsRoot, entry.name, 'SKILL.md');
    if (existsSync(skillMd)) {
      results.push({
        filePath: skillMd,
        sourceType,
        fallbackName: entry.name,
        ...meta,
      });
    }
  }
  return results;
}

function discoverWorkflowsUnder(
  workflowsRoot: string,
  workspaceRoot?: string,
): DiscoveredFile[] {
  const results: DiscoveredFile[] = [];
  for (const entry of safeReadDir(workflowsRoot)) {
    if (!entry.isFile()) continue;
    if (extname(entry.name).toLowerCase() !== '.md') continue;
    const full = join(workflowsRoot, entry.name);
    results.push({
      filePath: full,
      sourceType: 'workflow',
      fallbackName: basename(entry.name, '.md'),
      workspaceRoot,
    });
  }
  return results;
}

export function discoverCommandFiles(
  settings: PluginSettings,
  rootsOverride?: Partial<AntigravityRoots>,
  extraWorkspaces: string[] = [],
): DiscoveredFile[] {
  const roots = resolveAntigravityRoots(rootsOverride);
  const pluginEnabledOverrides = readPluginEnabledOverrides(roots.configJsonPath);
  const discovered: DiscoveredFile[] = [];
  const seenPaths = new Set<string>();

  const pushUnique = (item: DiscoveredFile) => {
    const key = normalizeFilePath(item.filePath);
    if (seenPaths.has(key)) return;
    seenPaths.add(key);
    discovered.push(item);
  };

  // 1. Installed Plugins
  if (settings.includePluginSkills) {
    for (const entry of safeReadDir(roots.pluginsDir)) {
      if (!entry.isDirectory()) continue;
      const pluginPath = join(roots.pluginsDir, entry.name);
      const pluginJson = readJsoncLoose(join(pluginPath, 'plugin.json'));
      const pluginName =
        typeof pluginJson?.name === 'string' && pluginJson.name.trim()
          ? pluginJson.name.trim()
          : entry.name;
      const pluginDisplayName =
        typeof pluginJson?.displayName === 'string' && pluginJson.displayName.trim()
          ? pluginJson.displayName.trim()
          : undefined;
      const overrideEnabled = pluginEnabledOverrides.get(entry.name);
      const pluginDisabled =
        overrideEnabled !== undefined ? !overrideEnabled : pluginJson?.disabled === true;

      for (const item of discoverSkillsUnder(join(pluginPath, 'skills'), 'plugin-skill', {
        pluginDir: entry.name,
        pluginName,
        pluginDisplayName,
        pluginDisabled,
      })) {
        pushUnique(item);
      }
    }
  }

  // 2. Global standalone skills
  if (settings.includeGlobalSkills) {
    for (const item of discoverSkillsUnder(roots.globalSkillsDir, 'global-skill', {})) {
      pushUnique(item);
    }
  }

  // 3. Global workflows
  if (settings.includeWorkflows) {
    for (const wfDir of roots.globalWorkflowsDirs) {
      for (const item of discoverWorkflowsUnder(wfDir)) {
        pushUnique(item);
      }
    }
  }

  // 4. Workspace skills & workflows
  const allWorkspaces = Array.from(
    new Set(
      [...settings.knownWorkspaces, ...extraWorkspaces]
        .map((w) => w.trim())
        .filter((w) => w && existsSync(w)),
    ),
  );
  const workspaceConfigDirs = ['.agents', '_agents', '.agent', '_agent'];
  for (const ws of allWorkspaces) {
    const resolvedWs = resolve(ws);
    for (const cfgDir of workspaceConfigDirs) {
      const base = join(resolvedWs, cfgDir);
      if (!existsSync(base)) continue;
      if (settings.includeWorkspaceSkills) {
        for (const item of discoverSkillsUnder(join(base, 'skills'), 'workspace-skill', {
          workspaceRoot: resolvedWs,
        })) {
          pushUnique(item);
        }
        // Workspace plugins
        for (const pEntry of safeReadDir(join(base, 'plugins'))) {
          if (!pEntry.isDirectory()) continue;
          const pPath = join(base, 'plugins', pEntry.name);
          const pJson = readJsoncLoose(join(pPath, 'plugin.json'));
          for (const item of discoverSkillsUnder(join(pPath, 'skills'), 'workspace-skill', {
            workspaceRoot: resolvedWs,
            pluginDir: pEntry.name,
            pluginName: typeof pJson?.name === 'string' ? pJson.name : pEntry.name,
            pluginDisplayName:
              typeof pJson?.displayName === 'string' ? pJson.displayName : undefined,
          })) {
            pushUnique(item);
          }
        }
      }
      if (settings.includeWorkflows) {
        for (const item of discoverWorkflowsUnder(join(base, 'workflows'), resolvedWs)) {
          pushUnique(item);
        }
      }
    }
  }

  // 5. Built-in skills & built-in plugins
  if (settings.includeBuiltinSkills) {
    for (const item of discoverSkillsUnder(roots.builtinSkillsDir, 'builtin-skill', {
      pluginName: 'Antigravity Built-in',
    })) {
      pushUnique(item);
    }
    for (const pEntry of safeReadDir(roots.builtinPluginsDir)) {
      if (!pEntry.isDirectory()) continue;
      const pPath = join(roots.builtinPluginsDir, pEntry.name);
      const pJson = readJsoncLoose(join(pPath, 'plugin.json'));
      for (const item of discoverSkillsUnder(join(pPath, 'skills'), 'builtin-skill', {
        pluginDir: pEntry.name,
        pluginName: typeof pJson?.name === 'string' ? pJson.name : pEntry.name,
        pluginDisplayName:
          typeof pJson?.displayName === 'string' ? pJson.displayName : undefined,
      })) {
        pushUnique(item);
      }
    }
  }

  return discovered;
}

export function isCommandExcluded(
  settings: PluginSettings,
  commandName: string,
  pluginDir?: string,
  pluginName?: string,
): boolean {
  const excludedPlugins = new Set(settings.excludedPlugins.map((s) => s.toLowerCase()));
  const excludedCommands = new Set(settings.excludedCommands.map((s) => s.toLowerCase()));

  if (commandName.toLowerCase() === 'slash-translator') return true;
  if (excludedCommands.has(commandName.toLowerCase())) return true;
  if (pluginDir && excludedPlugins.has(pluginDir.toLowerCase())) return true;
  if (pluginName && excludedPlugins.has(pluginName.toLowerCase())) return true;
  return false;
}

export function scanCommands(options: ScanOptions): ScanOutput {
  const { settings, manifest, cacheMap } = options;
  const targetLang = normalizeLanguageCode(settings.targetLanguage);
  const files = discoverCommandFiles(settings, options.roots, options.extraWorkspaces);
  const commands: CommandEntry[] = [];

  for (const file of files) {
    let rawContent: string;
    try {
      const st = statSync(file.filePath);
      if (!st.isFile() || st.size > 2 * 1024 * 1024) continue;
      rawContent = readFileSync(file.filePath, 'utf8');
    } catch {
      continue;
    }

    const parsed = parseFrontmatter(rawContent);
    if (!parsed.hasFrontmatter || !parsed.description) {
      continue;
    }

    const id = makeCommandId(file.filePath);
    const commandName = parsed.name || file.fallbackName || basename(dirname(file.filePath));
    const currentDescription = parsed.description;
    const currentHash = sha256Text(currentDescription);
    const detectedCurrent = detectLanguage(currentDescription);
    const record = manifest[id];
    const excluded = isCommandExcluded(settings, commandName, file.pluginDir, file.pluginName);

    let status: CommandStatus;
    let originalDescription = record?.originalDescription ?? currentDescription;
    let detectedOriginal = record?.originalLanguage ?? detectedCurrent;

    if (excluded) {
      status = 'excluded';
    } else if (record) {
      const matchesTranslated = currentHash === record.translatedHash;
      const matchesOriginal = currentHash === record.originalHash;

      if (record.restored && matchesOriginal) {
        status = 'restored';
      } else if (matchesTranslated) {
        if (
          normalizeLanguageCode(record.targetLanguage) === targetLang &&
          record.style === settings.style
        ) {
          status = 'translated';
        } else {
          // User switched targetLanguage or style — needs sync from originalDescription
          status = isSameTargetLanguage(detectedOriginal, targetLang) ? 'pending' : 'pending';
        }
      } else if (matchesOriginal) {
        // File reverted back to original (e.g. Antigravity update reset builtin skill or plugin reinstalled)
        if (isSameTargetLanguage(detectedOriginal, targetLang)) {
          status = 'already-target';
        } else {
          status = 'builtin-reset';
        }
      } else {
        // Upstream modified the description text
        originalDescription = currentDescription;
        detectedOriginal = detectedCurrent;
        status = isSameTargetLanguage(detectedCurrent, targetLang)
          ? 'already-target'
          : 'upstream-updated';
      }

      if (record.lastError && status !== 'translated' && status !== 'already-target') {
        status = 'error';
      }
    } else {
      // Never translated before
      if (isSameTargetLanguage(detectedCurrent, targetLang)) {
        status = 'already-target';
      } else {
        status = 'pending';
      }
    }

    const effectiveOriginalHash = sha256Text(originalDescription);
    const cachedForTarget = Boolean(
      cacheMap[
        makeCacheKey(
          effectiveOriginalHash,
          targetLang,
          settings.style,
          settings.compactMenuMode,
          settings.summarizeMode,
        )
      ],
    );

    commands.push({
      id,
      commandName,
      filePath: file.filePath,
      sourceType: file.sourceType,
      pluginDir: file.pluginDir,
      pluginName: file.pluginName,
      pluginDisplayName: file.pluginDisplayName,
      pluginDisabled: file.pluginDisabled,
      workspaceRoot: file.workspaceRoot,
      currentDescription,
      originalDescription,
      detectedCurrentLanguage: detectedCurrent,
      detectedOriginalLanguage: detectedOriginal,
      status,
      translatedLanguage:
        status === 'translated' ? record?.targetLanguage : undefined,
      engine: record?.engine,
      locked: Boolean(record?.locked),
      hasBackup: Boolean(record && record.originalDescription),
      cachedForTarget,
      lastError: record?.lastError,
      updatedAt: record?.updatedAt,
    });
  }

  commands.sort((a, b) => a.commandName.localeCompare(b.commandName));

  const stats: CommandStats = {
    total: commands.length,
    translated: 0,
    alreadyTarget: 0,
    pending: 0,
    upstreamUpdated: 0,
    builtinReset: 0,
    restored: 0,
    excluded: 0,
    error: 0,
    locked: 0,
    needsAttention: 0,
  };

  for (const cmd of commands) {
    if (cmd.locked) stats.locked++;
    switch (cmd.status) {
      case 'translated':
        stats.translated++;
        break;
      case 'already-target':
        stats.alreadyTarget++;
        break;
      case 'pending':
        stats.pending++;
        stats.needsAttention++;
        break;
      case 'upstream-updated':
        stats.upstreamUpdated++;
        stats.needsAttention++;
        break;
      case 'builtin-reset':
        stats.builtinReset++;
        stats.needsAttention++;
        break;
      case 'restored':
        stats.restored++;
        break;
      case 'excluded':
        stats.excluded++;
        break;
      case 'error':
        stats.error++;
        stats.needsAttention++;
        break;
    }
  }

  return { commands, stats };
}
