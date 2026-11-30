import { homedir } from 'node:os';
import { join, normalize, resolve } from 'node:path';
import { createHash } from 'node:crypto';

export interface AntigravityRoots {
  homeDir: string;
  geminiDir: string;
  configDir: string;
  pluginsDir: string;
  globalSkillsDir: string;
  globalWorkflowsDirs: string[];
  builtinSkillsDir: string;
  builtinPluginsDir: string;
  configJsonPath: string;
}

export function resolveDataDir(explicitDir?: string): string {
  if (explicitDir && explicitDir.trim()) {
    return resolve(explicitDir.trim());
  }
  const envDir = (process.env.SLASH_TRANSLATOR_DATA_DIR || '').trim();
  if (envDir) {
    return resolve(envDir);
  }
  return join(homedir(), '.gemini', 'data', 'slash-translator');
}

export function resolveAntigravityRoots(overrides?: Partial<AntigravityRoots>): AntigravityRoots {
  const home = overrides?.homeDir ?? homedir();
  const geminiDir = overrides?.geminiDir ?? join(home, '.gemini');
  const configDir = overrides?.configDir ?? join(geminiDir, 'config');
  const antigravityDir = join(geminiDir, 'antigravity');

  return {
    homeDir: home,
    geminiDir,
    configDir,
    pluginsDir: overrides?.pluginsDir ?? join(configDir, 'plugins'),
    globalSkillsDir: overrides?.globalSkillsDir ?? join(configDir, 'skills'),
    globalWorkflowsDirs: overrides?.globalWorkflowsDirs ?? [
      join(configDir, 'workflows'),
      join(configDir, 'global_workflows'),
      join(antigravityDir, 'global_workflows'),
    ],
    builtinSkillsDir: overrides?.builtinSkillsDir ?? join(antigravityDir, 'builtin', 'skills'),
    builtinPluginsDir: overrides?.builtinPluginsDir ?? join(antigravityDir, 'builtin', 'plugins'),
    configJsonPath: overrides?.configJsonPath ?? join(configDir, 'config.json'),
  };
}

export function normalizeFilePath(filePath: string): string {
  const normalized = normalize(resolve(filePath)).replace(/\\/g, '/');
  return process.platform === 'win32' ? normalized.toLowerCase() : normalized;
}

export function makeCommandId(filePath: string): string {
  const canonical = normalizeFilePath(filePath);
  return createHash('sha256').update(canonical).digest('hex').slice(0, 16);
}

export function sha256Text(text: string): string {
  return createHash('sha256').update(text.replace(/\r\n/g, '\n').trim(), 'utf8').digest('hex');
}

export function makeCacheKey(
  originalHash: string,
  targetLanguage: string,
  style: string,
  compactMenuMode = false,
  summarizeMode = false,
): string {
  let key = `${originalHash}::${targetLanguage.toLowerCase()}::${style}`;
  if (compactMenuMode) key += '::compact';
  if (summarizeMode) key += '::summary';
  return key;
}
