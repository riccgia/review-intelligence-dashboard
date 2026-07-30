#!/usr/bin/env node
/**
 * Local preview server.
 *
 * Serves ONLY git-tracked files, so what you see locally matches what GitHub Pages
 * would publish. A generic static server (`python3 -m http.server`, and any deploy that
 * copies the working tree such as rsync or scp) serves the filesystem instead, which
 * would expose the gitignored private canonical data. Using this script for local
 * preview removes that class of accident.
 *
 *   node tools/serve.mjs [port]
 */

import { createServer } from 'node:http';
import { readFileSync, statSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { resolve, dirname, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.argv[2] ?? 8080);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

/** The allowlist is git's index — the same set Pages would publish. */
function trackedFiles() {
  const out = execSync('git ls-files', { cwd: ROOT, encoding: 'utf8' });
  return new Set(out.split('\n').filter(Boolean));
}

let tracked = trackedFiles();

const server = createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  let path = decodeURIComponent(url.pathname);
  if (path.endsWith('/')) path += 'index.html';
  path = normalize(path).replace(/^(\.\.[/\\])+/, '').replace(/^[/\\]+/, '');

  // Re-read the index each request so a newly added file appears without a restart.
  if (!tracked.has(path)) tracked = trackedFiles();

  if (!tracked.has(path)) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(
      `404 Not Found: ${path}\n\n` +
        'This server only serves git-tracked files, matching what GitHub Pages would\n' +
        'publish. If this file exists on disk it is untracked or gitignored — which is\n' +
        'why it is not being served.\n',
    );
    return;
  }

  const full = resolve(ROOT, path);
  try {
    const body = readFileSync(full);
    const { size } = statSync(full);
    res.writeHead(200, {
      'content-type': TYPES[extname(full).toLowerCase()] ?? 'application/octet-stream',
      'content-length': size,
      'cache-control': 'no-cache',
      // Matches the meta tag in index.html: crawler guidance only, not access control.
      'x-robots-tag': 'noindex, nofollow',
    });
    res.end(body);
  } catch (error) {
    res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(`500 ${error.message}\n`);
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Preview: http://127.0.0.1:${PORT}/`);
  console.log(`Serving ${tracked.size} git-tracked files from ${ROOT}`);
  console.log('Untracked and gitignored files return 404, as they would on Pages.');
});
