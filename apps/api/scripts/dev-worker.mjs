// Dev only: runs the BullMQ worker (certificate PDFs) next to `nest start --watch`.
// The API's watch build rewrites (and on restart deletes) dist/, so this script waits for
// dist/worker.js, starts it, and restarts it shortly after the build changes. Production runs
// `node dist/worker.js` in its own container.
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';

const DIST = 'dist';
const ENTRY = `${DIST}/worker.js`;
const log = (msg) => console.warn(`[dev-worker] ${msg}`);

let child = null;
let timer = null;
let stopping = false;

async function waitForBuild() {
  while (!existsSync(ENTRY)) await new Promise((r) => setTimeout(r, 1000));
  // Let the compiler finish writing the rest of dist/.
  await new Promise((r) => setTimeout(r, 1500));
}

async function start() {
  if (stopping) return;
  if (!existsSync(ENTRY)) log(`waiting for ${ENTRY} (API dev build)…`);
  await waitForBuild();
  if (child || stopping) return;
  child = spawn(process.execPath, [ENTRY], { stdio: 'inherit' });
  child.on('exit', (code, signal) => {
    child = null;
    if (stopping) return;
    log(`worker exited (${signal ?? code}); restarting after the next build`);
  });
}

function stopChild() {
  return new Promise((resolve) => {
    if (!child) return resolve();
    child.once('exit', () => resolve());
    child.kill('SIGTERM');
  });
}

/** Debounced restart: the build touches many files at once. */
function schedule(delay = 1500) {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    await stopChild();
    void start();
  }, delay);
}

// Poll the newest .js mtime in dist/ (fs.watch on Windows also fires when the worker merely
// reads its own files, which caused a restart loop). dist/ may vanish while the API restarts.
function newestMtime(dir = DIST) {
  let max = 0;
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return 0;
  }
  for (const e of entries) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) max = Math.max(max, newestMtime(p));
    else if (e.name.endsWith('.js')) {
      try {
        max = Math.max(max, statSync(p).mtimeMs);
      } catch {
        /* removed mid-scan */
      }
    }
  }
  return max;
}

let lastBuild = newestMtime();
setInterval(() => {
  const m = newestMtime();
  if (m && m !== lastBuild) {
    lastBuild = m;
    schedule();
  }
}, 2000);

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => {
    stopping = true;
    await stopChild();
    process.exit(0);
  });
}

void start();
