# chainrot

Find dead RPC URLs, closed testnets and retired Etherscan V1 API calls in your code.

[![npm version](https://img.shields.io/npm/v/chainrot.svg)](https://www.npmjs.com/package/chainrot)
[![npm downloads](https://img.shields.io/npm/dm/chainrot.svg)](https://www.npmjs.com/package/chainrot)
[![CI](https://github.com/dev-tools-In/chainrot/actions/workflows/ci.yml/badge.svg)](https://github.com/dev-tools-In/chainrot/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

[Website](https://chainrot.vijaymisal.tech) · [Source on GitHub](https://github.com/dev-tools-In/chainrot) · [Report an issue](https://github.com/dev-tools-In/chainrot/issues)

Testnets close and public APIs retire, but their URLs stay in your code. Nothing warns you: the code compiles, and fails only when it runs.

```sh
npx chainrot
```

```text
error  The Etherscan V1 API is closed. Requests return "You are using a deprecated V1 endpoint"  [etherscan-v1]
    src/abi.ts:20  api.polygonscan.com/api
  Fix: Use https://api.etherscan.io/v2/api?chainid=137 with an Etherscan API key
  Source: https://docs.etherscan.io/v2-migration

error  Polygon closed this public RPC on 2026-07-31  [retired-rpc]
    src/chains.ts:8  polygon-rpc.com
  Fix: Pick a provider from https://docs.polygon.technology/pos/reference/rpc-endpoints
  Source: https://forum.polygon.technology/t/deprecation-of-polygons-public-rpc-endpoints-mainnet-amoy/22014

Checked 42 files. Found 2 errors and 0 warnings. Endpoint list tested 2026-12-24.
```

No runtime dependencies. Works offline by default.

## What it finds

| Rule | Level | Problem |
| --- | --- | --- |
| `etherscan-v1` | error | V1 API of Etherscan, PolygonScan, BaseScan, Arbiscan, BscScan and related explorers |
| `retired-testnet` | error or warning | Ropsten, Rinkeby, Kovan, Goerli, Mumbai, Holesky and Alfajores. A warning if the provider is not a known one. |
| `retired-rpc` | error | Public RPCs that were shut down, such as `polygon-rpc.com` |
| `retired-rpc` | warning | `rpc.ankr.com` without an API key. Your code may add the key elsewhere. |
| `deprecated-rpc` | warning | Blast API: closed, but some endpoints still answer |
| `live-check` | warning | A public RPC did not answer. Only with `--live`. |

It reads JavaScript, TypeScript, Vue, Svelte, JSON, YAML, TOML and env templates such as `.env.example`. Comments are skipped, also HTML comments in Vue and Svelte files.

It does not open files over 1 MB, lock files, `.min.js`, `.d.ts` and source maps, or these folders: `node_modules`,
`bower_components`, `vendor`, `dist`, `build`, `out`, `coverage`, `target`, `artifacts`, `cache`, `broadcast`, `deployments`,
`typechain`, `typechain-types`, `generated`, `__generated__`, folders that start with a dot (except `.github`), and `lib` beside a
`foundry.toml`.

Errors become warnings in:

- tests, examples, docs and archive folders
- Hardhat, Foundry and Truffle config, because newer verify tools can ignore the old URLs
- links to explorer websites, and content security policies
- `blockExplorers.apiUrl` in viem chain objects, because many apps never call it

## Use it in CI

```yaml
- run: npx chainrot
```

| Exit code | Meaning |
| --- | --- |
| `0` | No errors. Warnings are allowed, unless you use `--strict`. |
| `1` | One or more errors |
| `2` | It could not run |

## Options

| Option | What it does |
| --- | --- |
| `[folder]` | Folder to check. Default: the current folder. |
| `--live` | Also send an `eth_chainId` request to each public RPC URL in the code. It asks once more if there is no answer. |
| `--ignore <path>` | Skip a file or folder, given relative to the checked folder. Can be repeated. |
| `--strict` | Exit with `1` for warnings too |
| `--json` | Print the report as JSON |

To keep a URL on purpose, put `chainrot-ignore` in a comment on the same line or the line above:

```js
const old = 'https://polygon-rpc.com'; // chainrot-ignore
```

## Your keys stay private

- Real `.env` files are never opened.
- Query strings and long path parts, which may be keys, are not printed.
- `--live` skips URLs that have a query string, a login, a placeholder or anything that looks like a key. It also skips private hosts.

## JavaScript and TypeScript

```js
import { scan } from 'chainrot';

const report = scan('.');
console.log(report.findings[0]);
// { file: 'src/chains.ts', line: 8, rule: 'retired-rpc', level: 'error', url: 'polygon-rpc.com', ... }
```

CommonJS works with `require('chainrot')`. TypeScript declarations are included.

## Limits

- The list is built in, so new shutdowns need a new release. [Report a dead endpoint](https://github.com/dev-tools-In/chainrot/issues).
- It does not see URLs built from parts, such as `https://api-${network}.etherscan.io`.
- It does not find network names without a URL, such as `polygonMumbai`.
- It finds the URL, but does not know if that code still runs.

Requires Node.js 20 or newer.

## License

MIT

## Support

[Sponsor this project on GitHub](https://github.com/sponsors/vjymisal0) or [buy me a coffee](https://buymeacoffee.com/vjymisal0).
