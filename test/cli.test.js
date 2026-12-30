'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { kindOf } = require('../lib/files');
const { scan } = require('..');

const BIN = path.join(__dirname, '..', 'bin', 'chainrot.js');

function run(t, files, ...args) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chainrot-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  return spawnSync(process.execPath, [BIN, dir, ...args], { encoding: 'utf8' });
}
const DEAD = "f('https://polygon-rpc.com')";

test('exit 1 with errors, 0 without, 0 for warnings unless --strict', (t) => {
  const bad = run(t, { 'src/a.ts': DEAD });
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /src\/a\.ts:1 {2}polygon-rpc\.com/);
  assert.match(bad.stdout, /Found 1 error and 0 warnings/);
  assert.equal(run(t, { 'src/a.ts': 'ok' }).status, 0);
  assert.equal(run(t, { 'test/a.ts': DEAD }).status, 0);
  assert.equal(run(t, { 'test/a.ts': DEAD }, '--strict').status, 1);
});

test('exit 2 for a missing folder or a bad option', () => {
  for (const arg of ['no-such-folder', '--nope']) {
    const r = spawnSync(process.execPath, [BIN, arg], { encoding: 'utf8' });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /^chainrot: /);
  }
});

test('--json and --ignore', (t) => {
  const r = run(t, { 'src/a.ts': DEAD, 'old/b.ts': DEAD }, '--json', '--ignore', 'old');
  const report = JSON.parse(r.stdout);
  assert.deepEqual(report.findings.map((f) => f.file), ['src/a.ts']);
  assert.equal(report.errors, 1);
});

test('Foundry lib folders are skipped, other lib folders are not', (t) => {
  assert.equal(run(t, { 'foundry.toml': '', 'lib/oz/a.js': DEAD }).status, 0);
  assert.equal(run(t, { 'lib/oz/a.js': DEAD }).status, 1);
});

test('real .env files, node_modules and build output are not read', (t) => {
  const r = run(t, { '.env': 'A=https://polygon-rpc.com', '.env.local': 'A=https://polygon-rpc.com', 'node_modules/x/a.js': DEAD, 'dist/a.js': DEAD });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /Checked 0 files/);
  assert.equal(kindOf('.env.production'), null);
  assert.equal(kindOf('.env.example'), 'hash');
  assert.equal(kindOf('.env.local.example'), 'hash');
});

test('source files called lock or min are read, lock files are not', () => {
  for (const name of ['lock.ts', 'time-lock.ts', 'min.js', 'vote.lock.tsx']) assert.equal(kindOf(name), 'js', name);
  for (const name of ['package-lock.json', 'pnpm-lock.yaml', 'deno.lock.json', 'app.min.js', 'app-min.js', 'app.min.mjs']) assert.equal(kindOf(name), null, name);
});

test('a file that cannot be read is listed, not fatal', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chainrot-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  fs.writeFileSync(path.join(dir, 'a.ts'), DEAD);
  fs.writeFileSync(path.join(dir, 'b.ts'), DEAD);
  const read = fs.readFileSync;
  t.mock.method(fs, 'readFileSync', (file, ...rest) => {
    if (String(file).endsWith('a.ts')) throw Object.assign(new Error('EACCES'), { code: 'EACCES' });
    return read(file, ...rest);
  });
  const report = scan(dir);
  assert.deepEqual(report.findings.map((f) => f.file), ['b.ts']);
  assert.deepEqual(report.skipped, ['a.ts']);
  assert.equal(report.files, 1);
});

test('ignore takes one path or a list', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chainrot-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  fs.writeFileSync(path.join(dir, 'a.ts'), DEAD);
  assert.equal(scan(dir, { ignore: 'a.ts' }).files, 0);
  assert.equal(scan(dir, { ignore: ['a.ts'] }).files, 0);
});
