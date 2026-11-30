import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanCommands } from '../core/scanner.js';
import { TranslatorStore } from '../core/store.js';
import { syncCommands } from '../core/sync.js';

interface SessionStartInput {
  workspacePaths?: string[];
  cwd?: string;
}

async function readStdinJson(): Promise<SessionStartInput> {
  if (process.stdin.isTTY) return {};
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw) as SessionStartInput;
  } catch {
    return {};
  }
}

export async function runSessionStartHook(input: SessionStartInput, dataDir?: string): Promise<string> {
  const store = new TranslatorStore(dataDir);
  const workspaces = [
    ...(Array.isArray(input.workspacePaths) ? input.workspacePaths : []),
    ...(typeof input.cwd === 'string' && input.cwd ? [input.cwd] : []),
  ];
  if (workspaces.length > 0) {
    store.registerWorkspaces(workspaces);
  }

  const settings = store.getSettings();
  // Fast offline cache-only sync (< 100ms) so SessionStart never stalls conversation startup
  if (settings.autoTranslate) {
    try {
      await syncCommands({
        store,
        extraWorkspaces: workspaces,
        cacheOnly: true,
      });
    } catch {
      // Never fail SessionStart hook
    }
  }

  if (settings.notifyOnSessionStart) {
    const { stats } = scanCommands({
      extraWorkspaces: workspaces,
      settings,
      manifest: store.getManifest(),
      cacheMap: store.getCacheMap(),
    });
    if (stats.needsAttention > 0) {
      return JSON.stringify({
        injectSteps: [
          {
            systemMessage: {
              systemMessage: `[slash-translator] Detected ${stats.needsAttention} slash command(s) not yet translated into ${settings.targetLanguage}.`,
            },
          },
        ],
      });
    }
  }

  return '{}';
}

const isDirectRun =
  typeof process.argv[1] === 'string' &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  try {
    const input = await readStdinJson();
    const out = await runSessionStartHook(input);
    process.stdout.write(out);
  } catch {
    process.stdout.write('{}');
  }
}
