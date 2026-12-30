'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { checkLive } = require('..');
const { isPublicRpc, probe } = require('../lib/live');

const reply = (status, body) => async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });

test('only plain public RPC URLs are safe to call', () => {
  for (const url of ['https://mainnet.example-chain.io/rpc', 'https://rpc.mychain.io', 'https://forno.celo.org']) assert.equal(isPublicRpc(url), true, url);
  for (const url of [
    'http://rpc.mychain.io', 'https://user:pw@rpc.mychain.io', 'https://rpc.mychain.io?key=1', 'https://rpc.mychain.io/v2/',
    'https://rpc.mychain.io/0123456789abcdef0123', 'https://a-b.rpc.quiknode.pro/0123456789abcdef0123/', 'https://rpc.ankr.com/eth/',
    'https://${net}.rpc.io', 'https://10.0.0.1/rpc', 'https://[::1]/rpc', 'https://localhost/rpc', 'https://rpc.corp.internal', 'https://rpc.example.com', 'https://mychain.io/docs',
  ]) assert.equal(isPublicRpc(url), false, url);
});

test('probe tells working endpoints from broken ones', async () => {
  assert.equal(await probe('u', reply(200, { result: '0x1' })), null);
  assert.equal(await probe('u', reply(429, 'slow down')), null);
  assert.equal(await probe('u', reply(200, { error: { code: -32601, message: 'no method' } })), null);
  assert.match(await probe('u', reply(404, 'nope')), /HTTP 404/);
  assert.match(await probe('u', reply(401, { error: { message: 'key\u001b[31m disabled' } })), /key \[31m disabled/);
  let calls = 0;
  assert.match(await probe('u', async () => { calls++; throw Object.assign(new Error('x'), { cause: { code: 'ENOTFOUND' } }); }), /does not exist/);
  assert.equal(calls, 2);
});

test('checkLive calls each URL once and never one with a key', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chainrot-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  fs.writeFileSync(path.join(dir, 'a.ts'), "a('https://rpc.mychain.io')\nb('https://rpc.mychain.io')\nc('https://rpc.mychain.io/0123456789abcdef0123')\nd('https://polygon-rpc.com')");
  const called = [];
  const report = await checkLive(dir, { fetch: async (url) => { called.push(url); return new Response('', { status: 404 }); } });
  assert.deepEqual(called, ['https://rpc.mychain.io/']);
  assert.deepEqual(report.findings.map((f) => f.line), [1, 2]);
  assert.equal(report.tested, 1);
});

test('UUID and mixed-case keys are not sent', () => {
  assert.equal(isPublicRpc('https://rpc.some-host.io/3f2a0000-0000-4000-8000-000000000000'), false);
  assert.equal(isPublicRpc('https://rpc.some-host.io/aB3_dE6-gH9_jK2-mN5_pQ8'), false);
  assert.equal(isPublicRpc('https://rpc.some-host.io/ethereum-sepolia-testnet-2'), true);
});
