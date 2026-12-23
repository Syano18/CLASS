import { spawn } from 'node:child_process';
import path from 'node:path';

const viteBin = path.resolve(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js');

const backend = spawn(process.execPath, ['server/index.mjs'], {
  stdio: 'inherit',
  env: process.env,
});

const vite = spawn(process.execPath, [viteBin], {
  stdio: 'inherit',
  env: process.env,
});

function shutdown(code = 0) {
  if (!backend.killed) backend.kill();
  if (!vite.killed) vite.kill();
  process.exit(code);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

backend.on('exit', (code) => {
  if (code && code !== 0) shutdown(code);
});

vite.on('exit', (code) => {
  shutdown(code ?? 0);
});
