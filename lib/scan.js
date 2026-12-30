'use strict';

const path = require('node:path');
const { matchEndpoint } = require('./endpoints');
const { blankJsComments, blankHashComments } = require('./comments');
const { findFiles, readFile } = require('./files');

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
    .map((part) => (/^[^${}]{16,}$/.test(part) ? '***' : part)).join('/');
  return host + clean;
}

function uncomment(text, kind, file) {
  // JSON files such as tsconfig.json may hold JS comments.
  return kind === 'hash' ? blankHashComments(text) : blankJsComments(text, /\.(?:vue|svelte)$/i.test(file));
}

/** Check the text of one file. */
function scanText(text, file, kind = 'js') {
  if (typeof text !== 'string') throw new TypeError('scanText needs the text as a string');
  const findings = [];
  if (!MAY_MATCH.test(text)) return findings;
  const seen = new Set();
  const lines = text.split('\n');
  uncomment(text, kind, file).split('\n').forEach((line, index) => {
    if (!line.includes('.')) return;
    if (/chainrot-ignore/.test(lines[index]) || /chainrot-ignore/.test(lines[index - 1] || '')) return;
    let note; // the same for the whole line
    for (const m of line.matchAll(URL_LIKE)) {
      // YAML holds prose too, so a bare host name there is not enough.
      if (kind === 'hash' && !line.slice(0, m.index).endsWith('://')) continue;
      const urlPath = m[1] || '';
      const host = m[0].slice(0, m[0].length - urlPath.length).replace(/:\d+$/, '').toLowerCase();
      const hit = matchEndpoint(host, urlPath);
      if (!hit) continue;
      // `networks.goerli.url` in code is a property, not a host name.
      if (hit.rule === 'retired-testnet' && hit.level === 'warning' && !hit.note && !urlPath && !/["'`/]/.test(line[m.index - 1] || ' ')) continue;
      const url = safeUrl(host, urlPath);
      const key = `${index}:${url}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (note === undefined) note = reasonToSoften(file, line, lines.slice(Math.max(0, index - 8), index + 1).join('\n'));
      const softened = hit.level === 'error' ? note : null;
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
  let read = 0;
  for (const file of files) {
    const text = readFile(base, file, skipped);
    if (text === null) continue;
    read++;
    for (const finding of scanText(text, file.path, file.kind)) findings.push(finding);
  }
  return { findings, files: read, skipped };
}

module.exports = { scan, scanText, uncomment };
