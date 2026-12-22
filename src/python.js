import { existsSync, readdirSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { ancestors, isDirectory, readText } from './files.js';
import { inlineRequirements } from './imports.js';
import { ALWAYS_THERE, COMES_WITH, DISTRIBUTIONS, HOSTED, NAMESPACES, STDLIB } from './python-names.js';
import { scan } from './scanner.js';

const normalize = (name) => name.toLowerCase().replace(/[-_.]+/g, '-');
const requirementName = (text) => /^\s*(?:[\w-]+::)?([a-z\d][\w.-]*)/i.exec(text)?.[1];

export class PythonProject {
  constructor(tree) {
    this.tree = tree;
    this.hasManifest = tree.pythonManifests.length > 0;
    this.declared = new Set();
    for (const path of tree.pythonManifests) for (const name of manifestNames(path)) this.declared.add(normalize(name));
    this.sitePackages = findSitePackages(tree.root);
  }

  // Same results as JsProject.check.
  check(file, entry, text) {
    if (entry.level) return this.relative(file, entry);
    const top = entry.module.split('.')[0];
    const module = NAMESPACES.has(top) && entry.names.length ? `${entry.module}.${entry.names[0]}` : entry.module; // from google.cloud import storage
    if (STDLIB.has(top) || top === '__future__' || top === '__main__') return null;
    const local = this.localPaths(file, top);
    if (local.length) return this.localModule(local, entry, file);
    if (ALWAYS_THERE.has(top) || HOSTED.has(top)) return null;

    const inline = inlineRequirements(text).map(requirementName).filter(Boolean).map(normalize);
    if (!this.hasManifest && !inline.length) return { noManifest: true, name: distributionOf(module), imported: top };
    const declared = inline.length ? new Set([...this.declared, ...inline]) : this.declared;
    const known = candidates(module).find((name) => declared.has(name));
    if (known) return { name: known, imported: top };
    if (NAMESPACES.has(top) && [...declared].some((name) => name.startsWith(`${normalize(top)}-`))) return null;
    const name = distributionOf(module);
    const parent = Object.keys(COMES_WITH).find((dist) => declared.has(dist) && COMES_WITH[dist].includes(top));
    if (parent) return { rule: 'undeclared-package', name, imported: top, via: parent };
    const installed = this.sitePackages.some((dir) => existsSync(join(dir, top)) || existsSync(join(dir, `${top}.py`)));
    return { rule: installed ? 'undeclared-package' : 'missing-package', name, imported: top };
  }

  // Modules of the project itself: next to the file, above it, or anywhere else (sys.path tricks are common).
  localPaths(file, name) {
    const near = ancestors(dirname(file), this.tree.root).flatMap((dir) => [join(dir, name), join(dir, 'src', name), join(dir, `${name}.py`)]);
    return [...new Set([...near.filter((path) => path.endsWith('.py') ? existsSync(path) : isDirectory(path) && this.isPythonDir(path)), ...(this.tree.pythonModules.get(name) ?? [])])];
  }

  isPythonDir(path) { return this.tree.pythonModules.get(basename(path))?.includes(path); }

  // `from app.services.mail import send` when `app` is ours: the module must exist somewhere.
  localModule(paths, { module }) {
    const parts = module.split('.').slice(1);
    if (!parts.length || paths.some((path) => !isDirectory(path) || isDynamic(path) || modulePath(path, parts))) return null;
    return { rule: 'missing-file', name: module };
  }

  relative(file, { level, module, names }) {
    let dir = dirname(file);
    for (let i = 1; i < level; i++) dir = dirname(dir);
    const label = '.'.repeat(level) + module;
    if (module) return isDynamic(dir) || modulePath(dir, module.split('.')) ? null : { rule: 'missing-file', name: label, target: resolve(dir, ...module.split('.')) };
    const init = ['__init__.py', '__init__.pyi'].map((name) => join(dir, name)).filter(existsSync).map(readText).join('\n');
    if (!init && basename(file).startsWith('__init__')) return null;
    if (/import\s*\*|__getattr__|globals\(\)/.test(init) || isDynamic(dir)) return null;
    const missing = names.find((name) => name !== '*' && !name.startsWith('__') && !modulePath(dir, [name]) && !new RegExp(`(?<![\\w.])${name}(?!\\w)`).test(init));
    return missing ? { rule: 'missing-file', name: `${label}${missing}`, target: join(dir, missing) } : null;
  }
}

const isDynamic = (dir) => existsSync(join(dir, '__init__.py')) && /__path__|sys\.modules|extend_path/.test(readText(join(dir, '__init__.py')));

// Follows a dotted path below `dir`; compiled modules (.pyd, .so, .pyx) count too.
function modulePath(dir, parts) {
  for (const [i, part] of parts.entries()) {
    if (isDirectory(join(dir, part))) { dir = join(dir, part); continue; }
    let entries = [];
    try { entries = readdirSync(dir); } catch { return false; }
    const file = entries.some((name) => name.startsWith(`${part}.`) && /\.(?:pyi?|pyx|pyd|so|c|cpp|proto)$/.test(name)) || (/_pb2(?:_grpc)?$|^_?version$/.test(part)); // generated at build time
    return file && i >= parts.length - 1;
  }
  return true;
}

function findSitePackages(root) {
  const found = [];
  for (const dir of ancestors(root)) {
    for (const env of ['.venv', 'venv', 'env']) {
      const lib = join(dir, env, 'lib');
      if (isDirectory(join(dir, env, 'Lib', 'site-packages'))) found.push(join(dir, env, 'Lib', 'site-packages'));
      else if (isDirectory(lib)) found.push(...readdirSync(lib).map((name) => join(lib, name, 'site-packages')).filter(isDirectory));
    }
  }
  return found;
}

// The most likely distribution name for an import, and all names that would satisfy it.
export const distributionOf = (module) => candidates(module)[0];

function candidates(module) {
  const parts = module.split('.');
  const top = normalize(parts[0]);
  const known = [parts.slice(0, 3), parts.slice(0, 2)].filter((p) => p.length > 1).flatMap((p) => DISTRIBUTIONS[p.join('.')] ?? []);
  const namespaced = NAMESPACES.has(parts[0]) ? [parts.slice(0, 3), parts.slice(0, 2)].filter((p) => p.length > 1).map((p) => normalize(p.join('-'))) : [];
  return [...known, ...namespaced, ...(DISTRIBUTIONS[parts[0]] ?? []), top, `python-${top}`, `${top}-python`, `py${top}`, `${top}-py`, `${top}2`, `${top}3`, `django-${top}`, `types-${top}`];
}

// --- Manifests ----------------------------------------------------------------------------------------------------

export function manifestNames(path) {
  const name = basename(path);
  const text = readText(path);
  if (/\.(?:txt|in)$/.test(name)) return requirementsNames(text);
  if (name === 'pyproject.toml' || name === 'Pipfile') return tomlNames(text);
  if (name === 'setup.py') return scan(text, 'python').strings.map((s) => requirementName(text.slice(s.from, s.to))).filter(Boolean);
  return text.split('\n').map((line) => requirementName(line.replace(/^\s*-?\s*/, ''))).filter(Boolean); // setup.cfg, environment.yml
}

export function requirementsNames(text) {
  return text.split('\n').map((line) => {
    const egg = /[#&]egg=([\w.-]+)/.exec(line)?.[1];
    if (egg) return egg;
    const repository = /^\s*(?:-e\s+)?git\+\S+\/([\w.-]+?)(?:\.git)?(?:@\S*)?\s*$/.exec(line)?.[1];
    return repository ?? (/^\s*[-#./]/.test(line) ? null : requirementName(line));
  }).filter(Boolean);
}

// Enough TOML for dependency tables: arrays of requirements and `name = version` tables.
export function tomlNames(text) {
  const { code, strings } = scan(text, 'yaml');
  const names = [];
  let section = '';
  for (let i = 0; i < code.length;) {
    let end = code.indexOf('\n', i);
    if (end < 0) end = code.length;
    const line = code.slice(i, end);
    const header = /^\s*\[\[?\s*([^\]]*?)\s*\]/.exec(line);
    const key = /^\s*("[^"]*"|'[^']*'|[\w.-]+)\s*=\s*/.exec(line);
    if (header) section = text.slice(i, end).replace(/^\s*\[+\s*|\s*\]+[\s\S]*$/g, '');
    else if (key) {
      const from = i + key[0].length;
      if (code[from] === '[') end = Math.max(end, closing(code, from));
      const name = text.slice(i, from).split('=')[0].trim().replace(/^["']|["']$/g, '');
      const isTable = /(?:^|\.)(?:dev-)?dependencies$/.test(section) && section !== 'project.optional-dependencies' || section === 'packages' || section === 'dev-packages';
      if (section === 'project' && name === 'name') names.push(...values(from, end));
      if (isTable) names.push(name);
      if (/dependenc|requires/.test(name) || /optional-dependencies$|^dependency-groups$|\.extras$|dev-dependencies$/.test(section)) names.push(...values(from, end));
    }
    i = end + 1;
  }
  return names.filter((name) => name !== 'python');

  function values(from, to) {
    return strings.filter((s) => s.start >= from && s.end <= to).map((s) => requirementName(text.slice(s.from, s.to))).filter(Boolean);
  }
}

function closing(code, open) {
  let depth = 0;
  for (let i = open; i < code.length; i++) {
    if (code[i] === '[') depth++;
    else if (code[i] === ']' && !--depth) return i + 1;
  }
  return code.length;
}
