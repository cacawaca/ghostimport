import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check } from '../src/index.js';
import { requirementsNames, tomlNames } from '../src/python.js';

const BIN = fileURLToPath(new URL('../bin/ghostimport.js', import.meta.url));
const dirs = [];
function project(files, git = true) {
  const dir = mkdtempSync(join(tmpdir(), 'ghostimport-'));
  dirs.push(dir);
  if (git) mkdirSync(join(dir, '.git'));
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), typeof content === 'string' ? content : JSON.stringify(content));
  }
  return dir;
}
after(() => { for (const dir of dirs) rmSync(dir, { recursive: true, force: true }); });

const names = async (files, options) => (await check([project(files)], options)).findings.map((f) => `${f.rule} ${f.name}`).sort();
const imports = (...specifiers) => specifiers.map((s) => `import '${s}';`).join('\n');

test('npm packages: declared, scoped, subpaths, builtins, types, self', async () => {
  assert.deepEqual(await names({
    'package.json': { name: 'me', dependencies: { a: '1', '@s/b': '1' }, peerDependencies: { c: '1' }, devDependencies: { '@types/d': '1', '@types/x__y': '1' } },
    'src/a.ts': `${imports('a', 'a/sub/path.js', '@s/b/x', 'c', 'me/self', 'fs', 'node:fs/promises', 'path/posix', 'https://x.y/z.js', 'virtual:z', 'npm:q', '@/alias', '~/z', '#i')}\nimport type { D } from 'd'; import type Z from '@x/y';`,
    'src/b.js': imports('gone', 'gone/sub', '@s/gone', 'node:nope'),
  }), ['missing-package @s/gone', 'missing-package gone', 'unknown-builtin node:nope']);
});

test('installed but undeclared is only a warning; workspaces and the root manifest count', async () => {
  const { findings } = await check([project({
    'package.json': { workspaces: ['packages/*'], devDependencies: { shared: '1' } },
    'packages/a/package.json': { name: '@w/a' },
    'packages/b/package.json': { name: '@w/b' },
    'packages/a/i.js': imports('@w/b/x', 'shared', 'phantom'),
    'node_modules/phantom/package.json': { name: 'phantom' },
  })]);
  assert.deepEqual(findings.map((f) => [f.rule, f.severity, f.name]), [['undeclared-package', 'warning', 'phantom']]);
});

test('relative files: extensions, index files, .js for .ts, queries, build output', async () => {
  assert.deepEqual(await names({
    'package.json': {}, 'src/a.ts': '', 'src/dir/index.tsx': '', 'src/data.json': '{}', 'src/pic.svg': '', 'src/Case.js': '', 'lib/package.json': { main: 'x.js' },
    'src/main.ts': imports('./a', './a.js', './dir', './dir/index.js', './data.json', './pic.svg?raw', '../lib', '.', '../dist/out.js', './$types', './generated/x'),
    'src/index.ts': imports('./gone', './a/b', './case'),
  }), ['missing-file ./a/b', 'missing-file ./gone', process.platform === 'linux' ? 'missing-file ./case' : 'wrong-case ./case'].sort());
});

test('tsconfig paths and bundler aliases', async () => {
  assert.deepEqual(await names({
    'package.json': { dependencies: {} },
    'tsconfig.base.json': '{ /* c */ "compilerOptions": { "baseUrl": ".", "paths": { "@/*": ["src/*"], "gen/*": ["dist/*"], }, }, }',
    'tsconfig.json': '{ "extends": "./tsconfig.base.json" }',
    'vite.config.js': "export default { resolve: { alias: { '@ui': '/x', short: './src' } } }",
    'src/ok.ts': '',
    'src/a.ts': imports('@/ok', '@/gone', 'gen/x', 'src/ok', '@ui/button', 'short/x', 'unrelated'),
  }), ['missing-file @/gone', 'missing-package unrelated']);
});

test('python: names, namespaces, local modules', async () => {
  assert.deepEqual(await names({
    'requirements.txt': 'opencv-python-headless==4.1\nPyYAML>=6 ; python_version > "3"\nGoogle_Cloud.Storage\nfastapi[all]\n-r other.txt\n# comment\n-e git+https://x/y.git#egg=eggy\n',
    'app/__init__.py': 'from .core import *\n', 'app/core.py': '', 'app/sub/mail.py': '', 'tools/helper.py': '', 'src/pkg/__init__.py': 'known = 1\n',
    'app/main.py': `import os, cv2, yaml, eggy, helper, distutils.core, pkg
from google.cloud import storage
from google.cloud import bigquery
from azure.storage import blob
from app.sub.mail import x
from app.sub.gone import y
from app import anything
from .core import z
from .gone import q
from starlette.requests import Request
import requests
import bpy
`,
    'src/pkg/m.py': 'from . import known, m, unknown\n',
  }), [ // bigquery is not judged: one google-* package is declared, and the split between them varies
    'missing-file .gone', 'missing-file .unknown', 'missing-file app.sub.gone', 'missing-package azure-storage-blob', 'missing-package requests', 'undeclared-package starlette']);
});

test('python: without a manifest packages are not judged, and the note says so', async () => {
  const { findings, notes } = await check([project({ 'a.py': 'import requests\nimport json\nfrom . import b\nfrom .c import d', 'b.py': '' })]);
  assert.deepEqual(findings.map((f) => f.name), ['.c']);
  assert.deepEqual(notes.noManifest, { PyPI: ['requests'] });
});

test('python manifests', () => {
  assert.deepEqual(requirementsNames('a==1\nb[x]~=2 # c\n--hash=x\n./local\ngit+https://github.com/o/repo.git@main\nd @ https://x/y.whl\n\n'), ['a', 'b', 'repo', 'd']);
  assert.deepEqual(tomlNames(`
[project]
name = "me"
dependencies = [
  "a>=1", # "commented"
  'b[x]',
]
description = "not a package"
[project.optional-dependencies]
dev = ["c"]
[dependency-groups]
test = ["d", {include-group = "x"}]
[tool.poetry.dependencies]
python = "^3"
e = "^1"
f = { version = "1", extras = ["g"] }
[tool.poetry.group.dev.dependencies]
h = "*"
[tool.ruff]
select = ["E501"]
[build-system]
requires = ["hatchling"]
`), ['me', 'a', 'b', 'c', 'd', 'x', 'e', 'f', 'h', 'hatchling']);
});

test('one finding per package, one per missing file', async () => {
  const { findings } = await check([project({ 'package.json': {}, 'a.js': imports('gone', './x'), 'b.js': imports('gone', './x') })]);
  assert.deepEqual(findings.map((f) => [f.name, f.places.length]), [['gone', 2], ['./x', 1], ['./x', 1]]);
  assert.deepEqual(await names({ 'package.json': {}, 'a.js': imports('gone') }, { ignore: ['gone'] }), []);
});

test('files covered by .gitignore are not reported', async () => {
  const dir = project({ '.gitignore': '/src/version.ts\n', 'package.json': {}, 'src/a.ts': imports('./version', './gone') }, false);
  assert.equal(spawnSync('git', ['init', '-q'], { cwd: dir }).status, 0);
  assert.deepEqual((await check([dir])).findings.map((f) => f.name), ['./gone']);
});

test('--online: missing, new, popular and failing packages; private scopes are never sent', async () => {
  const asked = [];
  const day = 86_400_000;
  const reply = (status, body) => ({ status, ok: status === 200, json: async () => body });
  const fetch = async (url) => {
    asked.push(url);
    if (url.includes('fresh')) return url.includes('downloads') ? reply(200, { downloads: 7 }) : reply(200, { time: { created: new Date(Date.now() - 5 * day).toISOString() } });
    if (url.includes('popular')) return url.includes('downloads') ? reply(200, { downloads: 1e6 }) : assert.fail('no need to ask');
    if (url.includes('broken')) return reply(500);
    if (url.includes('pypi.org/pypi/requests')) return reply(200, { releases: { 1: [{ upload_time_iso_8601: '2011-02-14T00:00:00Z' }] } });
    return reply(404);
  };
  const { findings, notes } = await check([project({
    '.npmrc': '@corp:registry=https://npm.corp.test/\n',
    'package.json': { dependencies: { fresh: '1', popular: '1', madeup: '1', broken: '1', '@corp/x': '1' } },
    'requirements.txt': 'flask\n',
    'a.js': imports('fresh', 'popular', 'madeup', 'broken', '@corp/x', './a.js'),
    'b.py': 'import requests\n',
  })], { online: true, fetch });
  assert.deepEqual(findings.map((f) => [f.rule, f.name, f.days, f.exists]), [['not-in-registry', 'madeup', undefined, undefined], ['missing-package', 'requests', undefined, true], ['new-package', 'fresh', 5, undefined]]);
  assert.deepEqual(notes.failed, ['broken']);
  assert.ok(!asked.some((url) => url.includes('corp')));
});

test('cli', () => {
  const dir = project({ 'package.json': {}, 'ok.js': "import 'fs'", 'bad.js': "\nimport 'gone'", 'cv.py': 'import cv2', 'requirements.txt': 'flask' });
  const run = (...args) => spawnSync(process.execPath, [BIN, ...args], { cwd: dir, encoding: 'utf8' });
  assert.equal(run('ok.js').status, 0);
  const { status, stdout } = run();
  assert.equal(status, 1);
  assert.match(stdout, /^bad\.js:2 {2}error {2}missing-package\n {4}"gone" is not in package\.json/);
  assert.match(stdout, /"cv2" \(package opencv-python\) is not in requirements\.txt/);
  assert.equal(JSON.parse(run('--json', 'bad.js').stdout).findings[0].name, 'gone');
  assert.equal(run('--ignore', 'gone,opencv-python').status, 0);
  assert.deepEqual([run('nope').status, run('--nope').status, run('--help').status], [2, 2, 0]);
  assert.match(run('nope').stderr, /^No such file or folder: .*nope\n$/);
});
