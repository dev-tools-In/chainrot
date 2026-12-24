'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { matchEndpoint } = require('./endpoints');
const { blankJsComments, blankHashComments } = require('./comments');
const { findFiles } = require('./files');

// A host name with at least one dot, then an optional port and path.
const URL_LIKE = /(?<![\w.@-])(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?![\w-])(?::\d+)?(\/[^\s"'`<>\\),;|]*)?/gi;
// Cheap check that lets most files skip the slower steps.
const MAY_MATCH = /scan\.|lineascan|ropsten|rinkeby|kovan|goerli|mumbai|holesky|alfajores|polygon-rpc|polygon\.technology|maticvigil|sepolia\.org|ankr\.com|blastapi/i;
const LOW_RISK_PATH = /(?:^|\/)(?:tests?|__tests__|__mocks__|mocks?|fixtures?|e2e|specs?|examples?|stories|docs?|archived?|csps?)\/|[._-](?:test|spec|e2e|mock|stories)\.[^/]+$/i;
const TOOL_CONFIG = /(?:^|\/)(?:hardhat[^/]*\.[cm]?[jt]s|truffle[^/]*\.[cm]?js|foundry\.toml)$/i;

function reasonToSoften(file, line, context) {
  if (TOOL_CONFIG.test(file)) return 'tool config: used only when this network or explorer is selected';
  if (LOW_RISK_PATH.test(file)) return 'test, example, docs or archive file';
  if (/connect-?src/i.test(line)) return 'content security policy, not an API call';
  // viem and wagmi chain objects carry this field, but apps rarely call it.
  if (/\bapiUrl\b/.test(line) && /\bblockExplorers\b/.test(context)) return 'blockExplorers.apiUrl: many apps never call it';
  return null;
}

/** Hide anything in a path that could be a key. */
function safeUrl(host, urlPath) {
  const clean = urlPath.replace(/[?#].*$/, '').split('/')
    .map((part) => (/^[\w.-]{16,}$/.test(part) ? '***' : part)).join('/');
  return host + clean;
}

function uncomment(text, kind) {
  // JSON files such as tsconfig.json may hold JS comments.
  return kind === 'hash' ? blankHashComments(text) : blankJsComments(text);
}

/** Check the text of one file. */
function scanText(text, file, kind = 'js') {
  const findings = [];
  if (!MAY_MATCH.test(text)) return findings;
  const seen = new Set();
  const lines = text.split('\n');
  uncomment(text, kind).split('\n').forEach((line, index) => {
    if (!line.includes('.')) return;
    for (const m of line.matchAll(URL_LIKE)) {
      // YAML holds prose too, so a bare host name there is not enough.
      if (kind === 'hash' && !line.slice(0, m.index).endsWith('://')) continue;
      const urlPath = m[1] || '';
      const host = m[0].slice(0, m[0].length - urlPath.length).replace(/:\d+$/, '').toLowerCase();
      const hit = matchEndpoint(host, urlPath);
      if (!hit) continue;
      if (/chainrot-ignore/.test(lines[index]) || /chainrot-ignore/.test(lines[index - 1] || '')) continue;
      const url = safeUrl(host, urlPath);
      const key = `${index}:${url}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const softened = hit.level === 'error' ? reasonToSoften(file, line, lines.slice(Math.max(0, index - 8), index + 1).join('\n')) : null;
      findings.push({ file, line: index + 1, column: m.index + 1, url, ...hit, level: softened ? 'warning' : hit.level, ...(softened && { note: softened }) });
    }
  });
  return findings;
}

/** Check a folder. Reads files only: no network, no code is run. */
function scan(root = '.', { ignore = [] } = {}) {
  const base = path.resolve(root);
  const { files, skipped } = findFiles(base, ignore);
  const findings = [];
  for (const file of files) {
    findings.push(...scanText(fs.readFileSync(path.join(base, file.path), 'utf8'), file.path, file.kind));
  }
  return { findings, files: files.length, skipped };
}

module.exports = { scan, scanText, uncomment };
