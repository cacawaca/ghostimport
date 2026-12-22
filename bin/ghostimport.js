#!/usr/bin/env node
import { readFileSync, statSync } from 'node:fs';
import { relative } from 'node:path';
import { parseArgs } from 'node:util';
import { check } from '../src/index.js';

const USAGE = `ghostimport - find imports of packages and files that do not exist

Usage:
  ghostimport [file|folder]...     check JavaScript, TypeScript, Vue, Svelte and Python (default: current folder)
  ghostimport --online             also ask npm and PyPI whether each package exists and how old it is

Options:
  --online            sends the names of imported packages to registry.npmjs.org, api.npmjs.org and pypi.org
  --ignore <names>    packages to leave out (comma-separated)
  --errors            report only errors, not warnings
  --json              machine-readable output
  --version, --help

Errors:   missing-package, missing-file, wrong-case, unknown-builtin, not-in-registry (--online)
Warnings: undeclared-package, new-package (--online, first published less than 90 days ago)

A comment "ghostimport: ignore" covers its line and the next one. Imports inside try blocks are treated as optional.

Exit codes: 0 nothing found, 1 something found, 2 bad usage or unreadable input.
`;

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      online: { type: 'boolean' }, ignore: { type: 'string', default: '' }, errors: { type: 'boolean' }, json: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' },
    },
  });
  if (values.version) {
    console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
    return 0;
  }
  if (values.help) { process.stdout.write(USAGE); return 0; }

  const paths = positionals.length ? positionals : ['.'];
  for (const path of paths) statSync(path);
  const { files, findings: all, notes } = await check(paths, { online: values.online, ignore: values.ignore.split(',').map((name) => name.trim()).filter(Boolean) });
  const findings = all.filter((f) => !values.errors || f.severity === 'error').map((f) => ({ ...f, places: f.places.map(({ file, line }) => ({ file: shown(file), line })) }));
  if (values.json) console.log(JSON.stringify({ files, findings, notes }, null, 2));
  else report(files, findings, notes, values.online);
  return findings.length ? 1 : 0;
}

function shown(file) {
  const path = relative('.', file);
  return (path.startsWith('..') ? file : path).replaceAll('\\', '/');
}

function report(files, findings, notes, online) {
  for (const { severity, rule, name, imported, message, places, exists, ecosystem } of findings) {
    const more = places.length > 1 ? `  (and ${places.length - 1} more)` : '';
    console.log(`${places[0].file}:${places[0].line}  ${severity}  ${rule}${more}\n    ${title(name, imported)} ${message}${exists ? `. It exists on ${ecosystem}` : ''}.\n`);
  }
  const count = (severity) => findings.filter((f) => f.severity === severity).length;
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  console.log(findings.length ? `${plural(count('error'), 'error')}, ${plural(count('warning'), 'warning')} (${plural(files, 'file')} checked)` : `Nothing found (${plural(files, 'file')} checked)`);
  for (const [ecosystem, names] of Object.entries(notes.noManifest)) {
    console.log(`Note: no ${ecosystem === 'npm' ? 'package.json' : 'requirements file or pyproject.toml'} found, so ${online ? 'these packages were only looked up online' : 'these packages were not checked'}: ${list(names)}`);
  }
  if (notes.unknown.length) console.log(`Note: could not judge (aliases, generated files): ${list(notes.unknown)}`);
  if (notes.optional) console.log(`Note: ${plural(notes.optional, 'missing import')} inside try blocks ignored.`);
  if (notes.failed?.length) console.log(`Note: the registry did not answer for: ${list(notes.failed)}`);
}

// Python packages are often imported under another name: "cv2" (package opencv-python).
const title = (name, imported) => (!imported || imported.toLowerCase().replaceAll('_', '-') === name ? `"${imported ?? name}"` : `"${imported}" (package ${name})`);

const list = (names) => names.slice(0, 8).join(', ') + (names.length > 8 ? ` and ${names.length - 8} more` : '');

process.stdout.on('error', (error) => { if (error.code !== 'EPIPE') throw error; process.exit(); });

try {
  process.exitCode = await main();
} catch (error) {
  if (error.code?.startsWith('ERR_PARSE_ARGS')) console.error(`${error.message}\n\n${USAGE}`);
  else if (error.code === 'ENOENT') console.error(`No such file or folder: ${error.path}`);
  else console.error(error.path ? `Cannot read ${error.path}: ${error.code}` : error);
  process.exitCode = 2;
}
