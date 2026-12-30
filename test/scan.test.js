'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { scanText } = require('..');

const rules = (text, file = 'src/a.ts', kind) => scanText(text, file, kind).map((f) => `${f.level}:${f.rule}`);

test('Etherscan V1 is an error, with the right chain id', () => {
  const [f] = scanText('\nconst u = `https://api.polygonscan.com/api?module=account&apikey=${k}`', 'src/a.ts');
  assert.equal(f.level, 'error');
  assert.equal(f.line, 2);
  assert.match(f.fix, /chainid=137/);
});

test('Etherscan V1 is found without a scheme and on a bare explorer host', () => {
  assert.deepEqual(rules("const a = { bsc: 'api.bscscan.com/api' }"), ['error:etherscan-v1']);
  assert.deepEqual(rules("const a = 'https://api.basescan.org'"), ['error:etherscan-v1']);
});

test('Etherscan V2 and an unclear bare host are fine', () => {
  assert.deepEqual(rules("f('https://api.etherscan.io/v2/api?chainid=1')"), []);
  assert.deepEqual(rules("f('https://api.etherscan.io')"), []);
  assert.deepEqual(rules("f('https://api.snowtrace.io/api')"), []);
  assert.deepEqual(rules("f('https://etherscan.io/address/0x1')"), []);
});

test('closed testnets', () => {
  assert.deepEqual(rules("f('wss://goerli.infura.io/ws/v3/' + key)"), ['error:retired-testnet']);
  assert.deepEqual(rules("f('https://rpc-mumbai.maticvigil.com')"), ['error:retired-testnet']);
  assert.deepEqual(rules("f('https://rpc.ankr.com/eth_goerli')"), ['error:retired-testnet']);
  assert.deepEqual(rules("f('https://goerli.some-dapp.xyz')"), ['warning:retired-testnet']);
  assert.deepEqual(rules("f('https://mumbai.hotels.com')"), []);
  assert.deepEqual(rules("f('https://sepolia.infura.io/v3/')"), []);
});

test('Ankr without a key is a warning, with a key it is fine', () => {
  assert.deepEqual(rules("f('https://rpc.ankr.com/eth')"), ['warning:retired-rpc']);
  assert.deepEqual(rules('f(`https://rpc.ankr.com/eth/${key}`)'), []);
  assert.deepEqual(rules("f('https://rpc.ankr.com/eth/' + key)"), []);
});

test('links to a closed explorer website and CSP lists are warnings', () => {
  assert.deepEqual(rules("f('https://goerli.etherscan.io/tx/1')"), ['warning:retired-testnet']);
  assert.deepEqual(rules("f('https://api-goerli.etherscan.io/api')"), ['error:retired-testnet']);
  assert.deepEqual(rules("f('connect-src https://api.polygonscan.com')"), ['warning:etherscan-v1']);
});

test('viem blockExplorers.apiUrl is a warning, any other apiUrl is an error', () => {
  assert.deepEqual(rules("blockExplorers: {\n default: {\n  apiUrl: 'https://api.etherscan.io/api',"), ['warning:etherscan-v1']);
  assert.deepEqual(rules("const c = { apiUrl: 'https://api.etherscan.io/api' }"), ['error:etherscan-v1']);
});

test('Blast is a warning because parts of it still answer', () => {
  assert.deepEqual(rules("f('https://eth-mainnet.public.blastapi.io')"), ['warning:deprecated-rpc']);
});

test('comments are skipped, code after them is not', () => {
  assert.deepEqual(rules('// https://polygon-rpc.com\n/* https://polygon-rpc.com */'), []);
  assert.deepEqual(rules("/* a */ f('https://polygon-rpc.com') // b"), ['error:retired-rpc']);
  assert.deepEqual(rules("const r = /['\"`]/; f('https://polygon-rpc.com')"), ['error:retired-rpc']);
  assert.deepEqual(rules("const s = `a ${ {x:1}.x /* } */ } // still text`; f('https://polygon-rpc.com')"), ['error:retired-rpc']);
  assert.deepEqual(rules("<p>Don't</p>\n// https://polygon-rpc.com"), []);
});

test('hash comments in YAML, TOML and env templates', () => {
  assert.deepEqual(rules('# https://polygon-rpc.com\nurl: https://polygon-rpc.com # old', 'a.yml', 'hash'), ['error:retired-rpc']);
  assert.deepEqual(rules('a: 1 # https://polygon-rpc.com', 'a.yml', 'hash'), []);
  assert.deepEqual(rules('a: "x # https://polygon-rpc.com"', 'a.yml', 'hash'), ['error:retired-rpc']);
});

test('host names in YAML prose are not findings', () => {
  assert.deepEqual(rules('description: |\n  Avoids polygon-rpc.com, which is closed', 'a.yml', 'hash'), []);
});

test('tool config, tests and examples give warnings', () => {
  const code = "f('https://api.basescan.org/api')";
  for (const file of ['hardhat.config.ts', 'packages/x/hardhat.config.js', 'test/a.ts', 'src/a.test.ts', 'examples/a.ts']) {
    assert.deepEqual(rules(code, file), ['warning:etherscan-v1'], file);
  }
  assert.deepEqual(rules(code, 'src/latest/contest.ts'), ['error:etherscan-v1']);
});

test('chainrot-ignore on the same line or the line above', () => {
  assert.deepEqual(rules("f('https://polygon-rpc.com') // chainrot-ignore"), []);
  assert.deepEqual(rules("// chainrot-ignore\nf('https://polygon-rpc.com')"), []);
});

test('keys are never printed', () => {
  const [f] = scanText("f('https://goerli.infura.io/v3/0123456789abcdef0123456789abcdef?x=secret')", 'src/a.ts');
  assert.equal(f.url, 'goerli.infura.io/v3/***');
});

test('a regex after return does not start a comment', () => {
  assert.deepEqual(rules("const t = (u) => { return /\\/*$/.test(u) }\nf('https://polygon-rpc.com')"), ['error:retired-rpc']);
  assert.deepEqual(rules("const t = (u) => { return /^https:\\/\\//.test(u) ? u : 'https://polygon-rpc.com' }"), ['error:retired-rpc']);
  assert.deepEqual(rules('const half = o.return / 2 // https://polygon-rpc.com'), []);
});

test('/* that never closes, as in JSX text, hides nothing', () => {
  assert.deepEqual(rules("<p>Use image/* files</p>\nf('https://polygon-rpc.com')", 'src/a.tsx'), ['error:retired-rpc']);
});

test('HTML comments are skipped in Vue and Svelte files', () => {
  const text = "<!--\n https://polygon-rpc.com -->\n<a href='https://polygon-rpc.com'/>";
  assert.deepEqual(scanText(text, 'src/a.vue').map((f) => f.line), [3]);
  assert.deepEqual(scanText(text, 'src/a.svelte').map((f) => f.line), [3]);
});

test('property names are not host names', () => {
  assert.deepEqual(rules('const url = config.networks.goerli.url'), []);
  assert.deepEqual(rules('f(chains.goerli.id, `${networks.goerli.rpc}`)'), []);
  assert.deepEqual(rules("f('goerli.some-dapp.xyz')"), ['warning:retired-testnet']);
  assert.deepEqual(rules("f('connect-src goerli.infura.io')"), ['warning:retired-testnet']);
});

test('keys with symbols are never printed', () => {
  for (const key of ['abcdefgh12345678ab==', 'abcdefgh%2B12345678', 'abcdefgh~12345678~ab']) {
    assert.equal(scanText(`f('https://goerli.infura.io/v3/${key}')`, 'src/a.ts')[0].url, 'goerli.infura.io/v3/***');
  }
  assert.equal(scanText('f(`https://goerli.infura.io/v3/${INFURA_PROJECT_ID}`)', 'src/a.ts')[0].url, 'goerli.infura.io/v3/${INFURA_PROJECT_ID}');
});

test('text that is not a string is refused', () => {
  for (const text of [undefined, null, 5, Buffer.from("'https://polygon-rpc.com'")]) {
    assert.throws(() => scanText(text, 'src/a.ts'), /^TypeError: scanText needs the text as a string/);
  }
});

test('long lines are checked in seconds', { timeout: 20_000 }, () => {
  const start = Date.now();
  const many = Array.from({ length: 20_000 }, (_, i) => `"https://goerli.infura.io/v3/a${i}"`).join();
  assert.equal(scanText(many, 'a.json', 'json').length, 20_000);
  assert.ok(Date.now() - start < 4000, 'many findings on one line');
  for (const part of ['=/[', '\\"', '/*', '<!--']) {
    const from = Date.now();
    scanText(`polygon-rpc "${part.repeat(60_000)}`, 'a.vue');
    assert.ok(Date.now() - from < 4000, part);
  }
});
