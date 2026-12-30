'use strict';

const path = require('node:path');
const { matchEndpoint } = require('./endpoints');
const { findFiles, readFile } = require('./files');
const { uncomment } = require('./scan');

const FULL_URL = /https:\/\/[^\s"'`<>\\),;|]+/g;
const LOOKS_LIKE_RPC = /(?:^|[.\-/_])(?:rpc|json-?rpc|forno)(?:[.\-/_\d]|$)/i;
const PRIVATE_HOST = /^[\d.]+$|^\[|^[^.]+$|\.(?:local|localhost|internal|intranet|lan|home|corp|test|example|invalid|arpa)$/;

/** Is it safe to send a request here? Only plain public RPC URLs qualify. */
function isPublicRpc(raw) {
  if (/[${}<>*[\]]/.test(raw) || !URL.canParse(raw)) return false;
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return false;
  if (PRIVATE_HOST.test(url.hostname) || /(?:^|\.)example\.(?:com|org|net)$/.test(url.hostname)) return false;
  if (!LOOKS_LIKE_RPC.test(url.hostname + url.pathname)) return false;
  // A long label or path part may be a key, as on QuickNode and Alchemy.
  const parts = [...url.hostname.split('.'), ...url.pathname.split('/')];
  if (parts.some((part) => /[a-z0-9]{16,}/i.test(part))) return false;
  if (parts.some((part) => /[0-9a-f]{8}-[0-9a-f]{4}-/i.test(part))) return false;
  if (url.pathname.split('/').some((part) => part.length >= 20 && /\d/.test(part) && /[A-Z]/.test(part))) return false;
  // `/v2/` or a trailing slash often means the code appends a key.
  return !/\/v\d+\/?$/.test(url.pathname) && !/[^/]\/$/.test(url.pathname);
}

function findPublicRpcs(root, ignore) {
  const base = path.resolve(root);
  const urls = new Map();
  for (const file of findFiles(base, ignore).files) {
    const text = readFile(base, file, []);
    if (text === null || !/https:\/\/\S*(?:rpc|forno)/i.test(text)) continue;
    const raw = text.split('\n');
    uncomment(text, file.kind, file.path).split('\n').forEach((line, index) => {
      if (/chainrot-ignore/.test(raw[index]) || /chainrot-ignore/.test(raw[index - 1] || '')) return;
      for (const m of line.matchAll(FULL_URL)) {
        if (!isPublicRpc(m[0])) continue;
        const { hostname, pathname, href } = new URL(m[0]);
        if (matchEndpoint(hostname, pathname === '/' ? '' : pathname)) continue;
        if (!urls.has(href)) urls.set(href, []);
        urls.get(href).push({ file: file.path, line: index + 1, column: m.index + 1 });
      }
    });
  }
  return urls;
}

/** Returns null when the endpoint answers, or a short reason. */
async function probe(url, fetchFn = fetch, timeout = 8000) {
  let reason;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetchFn(url, {
        method: 'POST',
        redirect: 'manual',
        headers: { 'content-type': 'application/json' },
        body: '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}',
        signal: AbortSignal.timeout(timeout),
      });
      // A busy endpoint, or a non-EVM chain that rejects the method, is alive.
      if (response.status === 429) return null;
      const body = await response.json().catch(() => null);
      if (body && typeof body === 'object' && (body.result !== undefined || body.error?.code === -32601)) return null;
      const detail = typeof body?.error?.message === 'string' ? body.error.message : `HTTP ${response.status}`;
      return `it answered: ${detail.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').slice(0, 120)}`;
    } catch (error) {
      reason = error.cause?.code === 'ENOTFOUND' ? 'its host name does not exist' : `no answer (${error.cause?.code || error.name})`;
    }
  }
  return reason;
}

/** Test every public RPC URL found in a folder. */
async function checkLive(root = '.', { ignore = [], fetch: fetchFn = fetch, timeout } = {}) {
  const urls = [...findPublicRpcs(root, ignore)];
  const findings = [];
  let next = 0;
  let failed = 0;
  await Promise.all(Array.from({ length: 10 }, async () => {
    while (next < urls.length) {
      const [url, places] = urls[next++];
      const reason = await probe(url, fetchFn, timeout);
      if (!reason) continue;
      failed++;
      for (const place of places) {
        findings.push({ ...place, url: url.replace(/^https:\/\/|\/$/g, ''), rule: 'live-check', level: 'warning', message: `This RPC did not work: ${reason}`, fix: 'Check the provider, or use another RPC', source: null });
      }
    }
  }));
  return { findings, tested: urls.length, failed };
}

module.exports = { checkLive, isPublicRpc, probe };
