import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startWatcherDaemon } from '../../dist/watcher.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const pluginRoot = resolve(__dirname, '..', '..');

const daemon = await startWatcherDaemon({ pluginRoot });

const shutdown = () => {
  daemon.stop();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
