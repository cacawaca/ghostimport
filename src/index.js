import { spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { kindOf, projectRoot, readText, readTree } from './files.js';
import { jsImports, pythonImports } from './imports.js';
import { JsProject } from './javascript.js';
import { PythonProject } from './python.js';
import { lookUp } from './registry.js';
import { langOf } from './scanner.js';

export { jsImports, pythonImports };

export const RULES = {
  'missing-package': { severity: 'error', message: ({ ecosystem }) => (ecosystem === 'npm' ? 'is not in package.json and not installed' : 'is not in requirements.txt, pyproject.toml or similar') },
  'missing-file': { severity: 'error', message: ({ via }) => (via ? `matches ${via}, but there is no such file` : 'points to a file that does not exist') },
  'wrong-case': { severity: 'error', message: () => 'differs from the file name in upper/lower case: works on Windows and macOS, fails on Linux' },
  'unknown-builtin': { severity: 'error', message: () => 'is not a Node.js module' },
  'not-in-registry': { severity: 'error', message: ({ ecosystem }) => `does not exist on ${ecosystem}: a made-up or private name` },
  'undeclared-package': { severity: 'warning', message: ({ via }) => (via ? `is not declared, it only comes along with ${via}` : 'is installed but not declared: it may be missing on another machine') },
  'new-package': { severity: 'warning', message: ({ ecosystem, days, downloads }) => `was first published on ${ecosystem} ${days} days ago${downloads === undefined ? '' : ` and has ${downloads} downloads a week`}. Check that it is the package you mean` },
};

const NEW_DAYS = 90;

// Checks files and folders. Returns { files, findings, notes }.
// options: ignore (package names), online, fetch (for tests)
export async function check(paths, { ignore = [], online = false, fetch: fetcher } = {}) {
  const findings = new Map();
  const packages = new Map(); // everything imported by name, for the registry
  const notes = { optional: 0, unknown: new Set(), noManifest: new Map() };
  const projects = new Map();
  const files = new Set();

  for (const path of paths) {
    const root = projectRoot(path);
    if (!projects.has(root)) projects.set(root, load(root));
    const { tree, js, python } = projects.get(root);
    const code = statSync(path).isDirectory() ? (resolve(path) === root ? tree : readTree(resolve(path))).code : [resolve(path)];
    for (const file of code) {
      if (files.has(file)) continue;
      files.add(file);
      const text = readText(file);
      if (isBundle(text)) continue;
      const isPython = kindOf(file) === 'python';
      const ecosystem = isPython ? 'PyPI' : 'npm';
      for (const entry of isPython ? pythonImports(text) : jsImports(text, langOf(file))) {
        const result = (isPython ? python : js).check(file, entry, text);
        if (!result || result.fine) continue;
        const place = { file, line: entry.line };
        const shown = entry.specifier ?? '.'.repeat(entry.level) + entry.module;
        if (result.unknown) { notes.unknown.add(shown); continue; }
        if (entry.optional) { notes.optional += result.rule ? 1 : 0; continue; }
        if (result.noManifest) notes.noManifest.set(ecosystem, (notes.noManifest.get(ecosystem) ?? new Set()).add(result.name ?? shown));
        if (ignore.includes(result.name)) continue;
        if (result.name && (!result.rule || /package/.test(result.rule)) && !js.isPrivate(result.name)) register(packages, `${ecosystem}:${result.name}`, { ecosystem, name: result.name, imported: result.imported }, place);
        if (result.rule) register(findings, `${result.rule}:${ecosystem}:${result.name}:${/package/.test(result.rule) ? '' : `${file}:${entry.line}`}`, { ...result, ecosystem, root }, place);
      }
    }
  }
  dropGitIgnored(findings, notes);
  if (online) await addRegistryFindings(packages, findings, notes, fetcher);

  const list = [...findings.values()].map(({ root, target, ...finding }) => ({ ...finding, severity: RULES[finding.rule].severity, message: RULES[finding.rule].message(finding) }));
  const order = (f) => [f.severity, f.places[0].file, String(f.places[0].line).padStart(7)].join('\0');
  list.sort((a, b) => (order(a) < order(b) ? -1 : 1));
  return {
    files: files.size, findings: list,
    notes: { ...notes, unknown: [...notes.unknown], noManifest: Object.fromEntries([...notes.noManifest].map(([key, names]) => [key, [...names]])) },
  };
}

function load(root) {
  const tree = readTree(root);
  return { tree, js: new JsProject(tree), python: new PythonProject(tree) };
}

function register(map, key, value, place) {
  if (!map.has(key)) map.set(key, { ...value, places: [] });
  map.get(key).places.push(place);
}

// Bundled output carries `require` calls of its own.
const isBundle = (text) => text.length > 5000 && text.length / text.split('\n').length > 300;

// A missing file that .gitignore covers is produced by a build step.
function dropGitIgnored(findings, notes) {
  const missing = [...findings].filter(([, f]) => f.target);
  for (const root of new Set(missing.map(([, f]) => f.root))) {
    if (!existsSync(resolve(root, '.git'))) continue;
    const own = missing.filter(([, f]) => f.root === root);
    const variants = own.flatMap(([key, f]) => ['', '.js', '.ts', '.json', '.py'].map((extension) => [relative(root, f.target).replaceAll('\\', '/') + extension, key])).filter(([path]) => !path.startsWith('..'));
    const { stdout } = spawnSync('git', ['check-ignore', '--stdin', '-z'], { cwd: root, input: variants.map(([path]) => path).join('\0'), encoding: 'utf8' });
    const ignored = new Set((stdout ?? '').split('\0').filter(Boolean));
    for (const [path, key] of variants) {
      if (!ignored.has(path) || !findings.has(key)) continue;
      notes.unknown.add(findings.get(key).name);
      findings.delete(key);
    }
  }
}

async function addRegistryFindings(packages, findings, notes, fetcher) {
  const list = [...packages.values()];
  const results = await lookUp(list, fetcher);
  notes.lookedUp = results.filter((r) => !r.error).length;
  notes.failed = results.filter((r) => r.error).map((r) => r.name);
  for (const [i, { exists, created, downloads, error }] of results.entries()) {
    if (error) continue;
    const { ecosystem, name, imported, places } = list[i];
    const missing = findings.get(`missing-package:${ecosystem}:${name}:`);
    if (!exists) {
      findings.delete(`missing-package:${ecosystem}:${name}:`);
      findings.set(`not-in-registry:${ecosystem}:${name}`, { rule: 'not-in-registry', ecosystem, name, imported, places });
      continue;
    }
    const days = created && Math.floor((Date.now() - created) / 86_400_000);
    if (missing) missing.exists = true;
    if (days !== undefined && days < NEW_DAYS) findings.set(`new-package:${ecosystem}:${name}`, { rule: 'new-package', ecosystem, name, imported, days, downloads, places });
  }
}
