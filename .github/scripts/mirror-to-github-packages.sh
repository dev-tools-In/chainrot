#!/usr/bin/env bash
# Mirror the package.json version, once it is live on npm, to GitHub Packages as @dev-tools-in/<name>.
# GitHub Packages only accepts names scoped to the repository owner, so unscoped packages get the scope here.
# Needs NODE_AUTH_TOKEN with packages:write (the workflow's GITHUB_TOKEN).
set -euo pipefail

name=$(node -p "require('./package.json').name")
version=$(node -p "require('./package.json').version")
scoped="@dev-tools-in/${name#@dev-tools-in/}"

npmrc="${RUNNER_TEMP:-/tmp}/github-packages.npmrc"
public_npmrc="${RUNNER_TEMP:-/tmp}/public-npm.npmrc"
: > "$public_npmrc"

# npm can take several minutes to process a new version, so wait for it to go live.
wait_seconds="${NPM_WAIT_SECONDS:-900}"
poll_seconds="${NPM_POLL_SECONDS:-10}"
deadline=$((SECONDS + wait_seconds))
until [ "$(npm view "$name@$version" version --prefer-online --userconfig "$public_npmrc" --registry https://registry.npmjs.org 2>/dev/null)" = "$version" ]; do
  if [ "$SECONDS" -ge "$deadline" ]; then
    echo "::error::$name@$version is not live on npm after ${wait_seconds}s. Once it is, run the GitHub Packages workflow."
    exit 1
  fi
  echo "Waiting for $name@$version on npm"
  sleep "$poll_seconds"
done

printf '@dev-tools-in:registry=https://npm.pkg.github.com\n//npm.pkg.github.com/:_authToken=%s\n' "${NODE_AUTH_TOKEN:?}" > "$npmrc"

if npm view "$scoped@$version" version --userconfig "$npmrc" >/dev/null 2>&1; then
  echo "$scoped@$version is already on GitHub Packages"
  exit 0
fi

npm pkg set name="$scoped"
npm pkg delete publishConfig
npm publish --userconfig "$npmrc" --registry https://npm.pkg.github.com --ignore-scripts
echo "Published $scoped@$version to GitHub Packages"
