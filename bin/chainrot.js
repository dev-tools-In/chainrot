#!/usr/bin/env node
'use strict';

const { parseArgs } = require('node:util');
const { scan, checkLive, checkedOn } = require('../index.js');
const { version } = require('../package.json');

const HELP = `chainrot ${version}
Find dead blockchain endpoints in your code.

Usage: chainrot [folder] [options]

  --live           Also send one request to each public RPC URL in the code
  --ignore <path>  Skip a file or folder. Can be repeated.
  --strict         Exit with 1 for warnings too
  --json           Print the report as JSON
  --version        Print the version
  --help           Print this help

Exit codes: 0 no errors, 1 errors found, 2 could not run`;

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function print(report) {
  // One block per problem, with every place it appears.
  const groups = new Map();
  for (const f of report.findings) {
    const key = [f.level, f.message, f.fix, f.note].join('\n');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(f);
  }
  for (const places of [...groups.values()].sort((a, b) => a[0].level.localeCompare(b[0].level))) {
    const [f] = places;
    console.log(`${f.level}  ${f.message}  [${f.rule}]`);
    for (const p of places) console.log(`    ${p.file}:${p.line}  ${p.url}`);
    console.log(`  Fix: ${f.fix}`);
    if (f.source) console.log(`  Source: ${f.source}`);
    if (f.note) console.log(`  Warning only: ${f.note}`);
    console.log('');
  }
  if (report.skipped.length) console.log(`Not read (over 1 MB or no access): ${report.skipped.join(', ')}\n`);
  if (report.live) {
    console.log(`Tested ${plural(report.live.tested, 'public RPC URL')}. ${report.live.failed} did not work.`);
    if (report.live.tested > 1 && report.live.failed === report.live.tested) console.log('All of them failed, so check your own connection first.');
  }
  console.log(`Checked ${plural(report.files, 'file')}. Found ${plural(report.errors, 'error')} and ${plural(report.warnings, 'warning')}. Endpoint list tested ${checkedOn}.`);
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      live: { type: 'boolean' }, ignore: { type: 'string', multiple: true }, strict: { type: 'boolean' },
      json: { type: 'boolean' }, version: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) return console.log(HELP);
  if (values.version) return console.log(version);
  if (positionals.length > 1) throw new Error('Pass one folder only');

  const root = positionals[0] ?? '.';
  const options = { ignore: values.ignore ?? [] };
  const report = scan(root, options);
  if (values.live) {
    const { findings, ...live } = await checkLive(root, options);
    report.findings.push(...findings);
    report.live = live;
  }
  report.errors = report.findings.filter((f) => f.level === 'error').length;
  report.warnings = report.findings.length - report.errors;

  if (values.json) console.log(JSON.stringify({ ...report, checkedOn }, null, 2));
  else print(report);
  process.exitCode = report.errors || (values.strict && report.warnings) ? 1 : 0;
}

main().catch((error) => {
  console.error(`chainrot: ${error.message}`);
  process.exitCode = 2;
});
