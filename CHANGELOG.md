# Changelog

## 0.2.0

- This version is stricter: it reads code that 0.1.1 skipped by mistake, so a check that passed may now report an error.
- Files such as `lock.ts`, `time-lock.ts` and `min.ts` are checked. They were skipped as if they were lock files.
- A regex after `return`, such as `return /\/*$/.test(url)`, no longer hides the code after it. Neither does `/*` that never closes, such as `image/*` in JSX text.
- HTML comments in Vue and Svelte files are skipped, as the README said.
- Property names such as `networks.goerli.url` are no longer reported as host names.
- Keys that contain symbols such as `=`, `%` or `~` are hidden in the output.
- `--live` no longer sends or prints URLs with a UUID or a mixed-case key that contains `-` or `_`.
- A file that cannot be read is listed under `skipped`. It used to stop the whole check.
- `scanText` throws a clear `TypeError` if the text is not a string. For `undefined` it used to report no problems.
- `ignore` also accepts a single path.
- Long lines with many URLs are checked in well under a second. 20,000 URLs on one line took about 9 seconds.
- The endpoint list has not changed.

## 0.1.1

- First release published from GitHub Actions with npm provenance. No code changes.

## 0.1.0

- First release: finds Etherscan V1 API calls, closed testnets and retired public RPC URLs. `--live` also tests the
  public RPC URLs in your code.
