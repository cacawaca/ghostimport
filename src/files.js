import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { scan } from './scanner.js';

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', 'vendor', '__pycache__', '.venv', 'venv', 'env', '.next', '.nuxt', '.svelte-kit', '.tox', 'site-packages',
  'fixtures', '__fixtures__', 'testdata', 'test-fixtures', 'third_party']);
const JS = /\.(?:[cm]?[jt]s|[jt]sx|vue|svelte)$/;
const PYTHON = /\.pyi?$/;
export const PYTHON_MANIFEST = /^(?:.*requirements.*\.(?:txt|in)|pyproject\.toml|setup\.(?:py|cfg)|Pipfile|environment\.ya?ml)$/;

export const readText = (path) => readFileSync(path, 'utf8').replace(/^\uFEFF/, '');
export const isFile = (path) => { try { return statSync(path).isFile(); } catch { return false; } };
export const isDirectory = (path) => { try { return statSync(path).isDirectory(); } catch { return false; } };

export const kindOf = (path) => (/\.min\.\w+$/.test(path) ? null : JS.test(path) ? 'js' : PYTHON.test(path) ? 'python' : null);

// Everything the checks need to know about a folder tree, read once.
export function readTree(root) {
  const tree = { root, code: [], packageJsons: [], pythonManifests: [], pythonModules: new Map() };
  const visit = (dir) => {
    let hasPython = false;
    for (const entry of list(dir)) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name) || entry.name.startsWith('.')) continue;
        if (visit(path)) { hasPython = true; addModule(tree, entry.name, path); }
      } else if (entry.isFile()) {
        if (kindOf(entry.name)) tree.code.push(path);
        if (entry.name === 'package.json') tree.packageJsons.push(path);
        if (PYTHON_MANIFEST.test(entry.name) || (basename(dir) === 'requirements' && entry.name.endsWith('.txt'))) tree.pythonManifests.push(path);
        const module = /^(.+?)\.(?:pyi?|pyx|pyd|so|.*\.(?:pyd|so))$/.exec(entry.name)?.[1];
        if (module) { hasPython = true; addModule(tree, module, path); }
      }
    }
    return hasPython;
  };
  visit(root);
  return tree;
}

function list(dir) {
  try {
    return readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1));
  } catch (error) {
    if (error.code === 'EACCES' || error.code === 'EPERM') return []; // a folder this user may not read
    throw error;
  }
}

function addModule(tree, name, path) {
  if (!tree.pythonModules.has(name)) tree.pythonModules.set(name, []);
  tree.pythonModules.get(name).push(path);
}

// The repository a path belongs to: the nearest folder with .git, else the nearest one with a manifest.
export function projectRoot(path) {
  const start = isDirectory(path) ? resolve(path) : dirname(resolve(path));
  const parents = ancestors(start);
  return parents.find((dir) => existsSync(join(dir, '.git')))
    ?? parents.find((dir) => ['package.json', 'pyproject.toml', 'setup.py', 'requirements.txt'].some((name) => existsSync(join(dir, name))))
    ?? start;
}

// `dir` and its parents, up to and including `root`.
export function ancestors(dir, root) {
  const list = [dir];
  while (dir !== root && dirname(dir) !== dir) list.push(dir = dirname(dir));
  return list;
}

// JSON with comments and trailing commas (tsconfig.json). Returns null when it cannot be read.
export function readJson(path) {
  try {
    const text = readText(path);
    const { code, comments } = scan(text, 'jsx');
    const chars = [...Array(text.length).keys()].map((i) => text[i]);
    for (const { start, end } of comments) chars.fill(' ', start, end);
    for (const m of code.matchAll(/,(?=\s*[\]}])/g)) chars[m.index] = ' ';
    return JSON.parse(chars.join(''));
  } catch { return null; }
}

// Does every folder and file named in `path` below `base` have exactly this spelling? Windows and macOS do not care, Linux does.
const listings = new Map();
export function hasExactCase(path, base) {
  for (let at = path; relative(base, at) && !relative(base, at).startsWith('..'); at = dirname(at)) {
    const dir = dirname(at);
    if (!listings.has(dir)) listings.set(dir, new Set(readdirSync(dir)));
    if (!listings.get(dir).has(basename(at))) return false;
  }
  return true;
}
