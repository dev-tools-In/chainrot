'use strict';

const fs = require('node:fs');
const path = require('node:path');

const SKIP_DIRS = new Set([
  'node_modules', 'bower_components', 'vendor', 'dist', 'build', 'out', 'coverage', 'target',
  'artifacts', 'cache', 'broadcast', 'deployments', 'typechain', 'typechain-types', '__generated__', 'generated',
]);
// `lock.ts` and `min.ts` are source files. `pnpm-lock.yaml` and `app.min.js` are not.
const SKIP_FILES = /(?:^|[.-])lock\.(?:jsonc?|ya?ml|toml)$|[.-]min\.(?:[cm]?js|json)$|^npm-shrinkwrap\.json$|\.map$|\.d\.ts$/;
const JS = /\.(?:[cm]?[jt]sx?|vue|svelte)$/;
const HASH = /\.(?:ya?ml|toml)$/;
// Templates only. Real .env files hold secrets and are never opened.
const ENV_TEMPLATE = /^\.?env\.(?:.+\.)?(?:example|sample|template|dist)$|^\.env-(?:example|sample|template)$|^(?:example|sample)\.env$/;
const MAX_SIZE = 1024 * 1024;

function kindOf(name) {
  if (ENV_TEMPLATE.test(name)) return 'hash';
  if (/^\.env/.test(name) || SKIP_FILES.test(name)) return null;
  if (JS.test(name)) return 'js';
  if (HASH.test(name)) return 'hash';
  if (/\.jsonc?$/.test(name)) return 'json';
  return null;
}

/** List the files to scan, as `{ path, kind }` with `/` separators, sorted. */
function findFiles(root, ignore = []) {
  const ignored = [].concat(ignore).map((p) => path.resolve(root, p));
  const found = [];
  const skipped = [];
  const walk = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (error) {
      if (dir === root) throw error;
      skipped.push(relative(root, dir));
      return;
    }
    const foundry = entries.some((entry) => entry.name === 'foundry.toml');
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (ignored.includes(full)) continue;
      if (entry.isDirectory()) {
        // .github holds workflows. Other dot folders hold tool state.
        if (SKIP_DIRS.has(entry.name) || (entry.name.startsWith('.') && entry.name !== '.github')) continue;
        // Foundry keeps other projects' code in lib/.
        if (foundry && entry.name === 'lib') continue;
        walk(full);
      } else if (entry.isFile()) {
        const kind = kindOf(entry.name);
        if (!kind) continue;
        if (fs.statSync(full).size > MAX_SIZE) skipped.push(relative(root, full));
        else found.push({ path: relative(root, full), kind });
      }
    }
  };
  walk(root);
  return { files: found.sort((a, b) => (a.path < b.path ? -1 : 1)), skipped };
}

/** Read one listed file, or note it in `skipped` and return null. */
function readFile(root, file, skipped) {
  try {
    return fs.readFileSync(path.join(root, file.path), 'utf8');
  } catch {
    skipped.push(file.path);
    return null;
  }
}

const relative = (root, file) => path.relative(root, file).split(path.sep).join('/');

module.exports = { findFiles, readFile, kindOf };
