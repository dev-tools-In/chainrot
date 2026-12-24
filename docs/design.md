# chainrot design

Approved 2026-12-24.

## Why

Testnets close and public APIs retire, but their URLs stay in code. The code still compiles, and it fails only when that path runs. A sample of GitHub search results on 2026-12-24 held 116 active, non-fork repositories with retired URLs.

## Goals

- `npx chainrot` finds retired blockchain endpoints in a repository, without configuration and offline.
- Every finding says why the endpoint is dead, when that was last checked, and what to use instead.
- An error means the endpoint is dead and the code can use it. Anything less certain is a warning.

## Not goals

- Automatic rewriting. An Etherscan V2 request also needs a `chainid` and a different key.
- Finding network names such as `polygonMumbai` without a URL.
- Checking that a live endpoint is good or fast.

## Approaches considered

1. **Match host names in text after removing comments (chosen).** Works for JS, TS, JSON, YAML, TOML and env templates, with no dependencies.
2. Parse each file into a syntax tree. More exact for JS, but slow, needs a parser, and does not cover config files.
3. Test every URL over the network. Finds everything, but it is slow and unreliable in CI, and it could leak keys. Offered as `--live`, for public URLs only.

## Rules

| Rule | Level |
| --- | --- |
| `etherscan-v1`: Etherscan-family V1 API | error |
| `retired-testnet`: a host that names a closed testnet | error for known providers, otherwise warning |
| `retired-rpc`: a public RPC that was shut down | error |
| `retired-rpc`: Ankr without a key. The key may be added elsewhere | warning |
| `deprecated-rpc`: announced as closed, but some endpoints still answer | warning |
| `live-check`: a public RPC did not answer (`--live` only) | warning |

Errors become warnings for explorer website links and CSP lists, in tests, examples, docs and archives, and in Hardhat, Foundry or Truffle config. Verify tools may ignore old explorer URLs, and a dead network entry does nothing until it is selected.

## Safety

- Real `.env` files are never read. Only templates such as `.env.example` are.
- URLs are printed without query strings, credentials, or path parts that could be keys.
- `--live` skips any URL with a key, credentials, query string or placeholder. It also skips IP addresses and private host names, and does not follow redirects.

## Release gate

Run on the 116 repositories and open every error in a random sample of 30. Publish only if at least 90% are real and at least 10 repositories have a real error. If the sample leads to a rule change, draw a new sample.

### Result, 2026-12-24

Narrowly missed on accuracy, passed on reach.

- 107 of 117 repositories were cloned in full. 50 of the 111 folders scanned, which include some partial clones, had at least one error. There were no crashes.
- First sample: 26 of 30 errors were real. Three misses were viem `blockExplorers.apiUrl` fields that the app did not seem to call. They are now warnings.
- Second sample, after that change: 26 of 30 (87%, the bar was 90%). The misses were prose in a YAML block (fixed afterwards), mock data in a shared constants file, an unused method in ethers, and an unused field in Hardhat Ignition.
- In both samples, 59 of the 60 were dead URLs in code. The other misses are dead URLs that nothing seems to call.
- "Real" means the URL is dead and the surrounding code can use it. It was judged by reading the code. None of these projects was run.
- More than 10 repositories had a real error.

No third sample was drawn, because repeating until one passes would prove nothing.
