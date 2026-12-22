import { existsSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { ancestors, hasExactCase, isDirectory, isFile, readJson, readText } from './files.js';

const BUILTINS = new Set([...builtinModules.map((name) => name.replace(/^node:/, '')), 'sqlite', 'sea', 'test', 'test/reporters', 'quic']);
const HOSTED = new Set(['vscode', 'k6', 'bun', 'electrobun', 'obsidian', 'figma', 'photoshop', 'uxp', 'aws-lambda']); // provided by the program that runs the code
const PACKAGE = /^(@[a-z\d~-][\w.~-]*\/[a-z\d~_-][\w.~-]*|[a-z\d~_-][\w.~-]*)(?:\/.*)?$/i;
const EXTENSIONS = ['.ts', '.tsx', '.d.ts', '.js', '.jsx', '.mjs', '.cjs', '.mts', '.cts', '.d.mts', '.d.cts', '.json', '.node', '.vue', '.svelte', '.css', '.scss'];
const FROM_JS = { '.js': ['.ts', '.tsx', '.d.ts', '.jsx'], '.jsx': ['.tsx'], '.mjs': ['.mts', '.d.mts'], '.cjs': ['.cts', '.d.cts'] };
const PRODUCED = /(?:^|\/)(?:dist|build|out|output|lib-cov|generated|__generated__|gen|\.next|\.nuxt|\.svelte-kit|\$types|pkg|wasm)(?:\/|$|\.)|\$types|\bgenerated\b/i;
const BUNDLER_CONFIG = /^(?:(?:electron\.)?vite|vitest|webpack|rollup|rspack|rsbuild|babel|jest|next|nuxt|astro|svelte|metro|esbuild|tsup|craco|quasar|vue|gatsby)[\w.-]*\.(?:[cm]?[jt]s|json)$|^\.babelrc/;
const DEPENDENCY_FIELDS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];

export class JsProject {
  constructor(tree) {
    this.tree = tree;
    this.cache = new Map();
  }

  remember(key, compute) {
    if (!this.cache.has(key)) this.cache.set(key, compute());
    return this.cache.get(key);
  }

  // Returns null when the import is fine, { unknown: true } when it cannot be judged, or { rule, name?, ... }.
  check(file, { specifier, typeOnly }) {
    const path = specifier.replace(/^[\w-]+!/, '').replace(/(?<=.)[?#].*$/, '');
    if (/^[a-z][\w+.-]+:/i.test(path) && !path.startsWith('node:')) return null; // https:, npm:, virtual:, astro:
    if (path.startsWith('node:')) return BUILTINS.has(path.slice(5)) ? null : { rule: 'unknown-builtin', name: path };
    if (/^\.{1,2}(?:\/|$)/.test(path)) return this.relative(dirname(file), path);
    if (BUILTINS.has(path)) return null;

    const alias = this.tsconfigPath(dirname(file), path);
    if (alias) return alias.found ? null : alias.checkable ? { rule: 'missing-file', name: specifier, via: 'tsconfig paths' } : { unknown: true };
    const name = PACKAGE.exec(path)?.[1];
    if (!name || path.startsWith('~')) return { unknown: true }; // @/x, ~/x, #x, $lib/x, /x
    if (BUILTINS.has(name) || HOSTED.has(name)) return { fine: true };
    const declared = this.declared(dirname(file));
    if (!declared) return { noManifest: true, name };
    if (declared.has(name)) return { name };
    const types = `@types/${name.replace(/^@(.+)\/(.+)$/, '$1__$2')}`;
    if ((typeOnly || /\.[cm]?tsx?$/.test(file)) && declared.has(types)) return null;
    if (this.workspaceNames().has(name)) return null;
    if (this.isAliased(dirname(file), path, name)) return { unknown: true };
    const installed = ancestors(dirname(file)).some((dir) => existsSync(join(dir, 'node_modules', name, 'package.json')));
    return { rule: installed ? 'undeclared-package' : 'missing-package', name };
  }

  relative(dir, path) {
    const target = resolve(dir, path);
    const found = resolveFile(target);
    if (!found) return PRODUCED.test(path) ? { unknown: true } : { rule: 'missing-file', name: path, target };
    const base = path.startsWith('..') ? resolve(dir, /^(?:\.\.\/?)+/.exec(path)[0]) : dir;
    return hasExactCase(found, base) ? null : { rule: 'wrong-case', name: path };
  }

  // Names from every package.json (and Deno import map) between the file and the project root; null when there is none.
  declared(dir) {
    return this.remember(`declared:${dir}`, () => {
      let names = null;
      for (const parent of ancestors(dir, this.tree.root)) {
        const manifest = this.json(join(parent, 'package.json'));
        const deno = this.json(join(parent, 'deno.json')) ?? this.json(join(parent, 'deno.jsonc')) ?? this.json(join(parent, 'import_map.json'));
        if (manifest || deno?.imports) names ??= new Set();
        if (manifest?.name) names.add(manifest.name);
        for (const field of DEPENDENCY_FIELDS) for (const name of Object.keys(manifest?.[field] ?? {})) names.add(name);
        for (const name of Object.keys(deno?.imports ?? {})) names.add(name.replace(/\/$/, ''));
      }
      return names;
    });
  }

  // Scopes with a registry of their own in .npmrc are not looked up in public.
  isPrivate(name) {
    const npmrc = this.remember('npmrc', () => { const path = join(this.tree.root, '.npmrc'); return isFile(path) ? readText(path) : ''; });
    return name.startsWith('@') && npmrc.includes(`${name.split('/')[0]}:registry`);
  }

  json(path) { return this.remember(`json:${path}`, () => (isFile(path) ? readJson(path) : null)); }

  workspaceNames() {
    return this.remember('workspaces', () => new Set(this.tree.packageJsons.map((path) => this.json(path)?.name).filter(Boolean)));
  }

  // `paths` and `baseUrl` of the tsconfig files above `dir`. Returns null when no pattern matches.
  tsconfigPath(dir, path) {
    for (const { base, baseUrl, paths } of this.tsconfigs(dir)) {
      for (const [pattern, targets] of paths) {
        const [prefix, suffix] = pattern.split('*');
        const matches = suffix === undefined ? path === pattern : path.startsWith(prefix) && path.endsWith(suffix) && path.length >= prefix.length + suffix.length;
        if (!matches || !Array.isArray(targets)) continue;
        const rest = suffix === undefined ? '' : path.slice(prefix.length, path.length - suffix.length);
        const files = targets.map((target) => resolve(base, target.replace('*', () => rest)));
        if (files.some(resolveFile)) return { found: true };
        if (!prefix) continue; // "*" also covers ordinary packages
        const checkable = targets.every((target) => !PRODUCED.test(target) && !target.includes('node_modules') && isDirectory(resolve(base, target.split('*')[0]))) && !PRODUCED.test(path);
        return { found: false, checkable };
      }
      if (baseUrl && resolveFile(resolve(baseUrl, path))) return { found: true };
    }
    return null;
  }

  tsconfigs(dir) {
    return this.remember(`tsconfigs:${dir}`, () => ancestors(dir, this.tree.root).flatMap((parent) => ['tsconfig.json', 'jsconfig.json', 'tsconfig.app.json', 'tsconfig.base.json', '.svelte-kit/tsconfig.json']
      .flatMap((name) => this.tsconfig(join(parent, name), 0))));
  }

  tsconfig(path, depth) {
    const config = depth < 6 && this.json(path);
    if (!config) return [];
    const dir = dirname(path);
    const { baseUrl, paths } = config.compilerOptions ?? {};
    const own = baseUrl || paths ? [{ base: resolve(dir, baseUrl ?? '.'), baseUrl: baseUrl && resolve(dir, baseUrl), paths: Object.entries(paths ?? {}) }] : [];
    const parents = [config.extends ?? []].flat().filter((name) => typeof name === 'string' && name.startsWith('.'))
      .flatMap((name) => this.tsconfig(resolve(dir, name.endsWith('.json') ? name : `${name}.json`), depth + 1));
    return [...own, ...parents];
  }

  // Bundler aliases live in code, so it is enough that a config file mentions the first part of the path in quotes.
  isAliased(dir, path, name) {
    const first = path.split('/')[0];
    if (ancestors(dir, this.tree.root).some((parent) => isDirectory(join(parent, first)) || resolveFile(join(parent, first)))) return true; // `src/x` through some base path
    const texts = this.remember(`configs:${dir}`, () => ancestors(dir, this.tree.root).flatMap((parent) => this.configTexts(parent)));
    return texts.some((text) => [name, first].some((alias) => [`'${alias}'`, `"${alias}"`, `'${alias}/`, `"${alias}/`, `^${alias}/`, `^${alias}$`].some((quoted) => text.includes(quoted)))
      || new RegExp(`\\balias\\b[\\s\\S]*?[{,]\\s*${first.replace(/[^\w]/g, '\\$&')}\\s*:`).test(text));
  }

  configTexts(dir) {
    return this.remember(`configTexts:${dir}`, () => {
      const manifest = this.json(join(dir, 'package.json')) ?? {};
      const inline = [manifest.alias, manifest.browser, manifest._moduleAliases, manifest.jest?.moduleNameMapper, manifest.imports].filter((value) => value && typeof value === 'object');
      const configs = this.tree.code.filter((path) => dirname(path) === dir && BUNDLER_CONFIG.test(path.slice(dir.length + 1)));
      return [...inline.map((value) => JSON.stringify(value)), ...configs.map(readText)];
    });
  }
}

export function resolveFile(target) {
  if (isFile(target)) return target;
  for (const extension of EXTENSIONS) if (isFile(target + extension)) return target + extension;
  const js = /\.[cm]?jsx?$/.exec(target)?.[0];
  for (const extension of FROM_JS[js] ?? []) if (isFile(target.slice(0, -js.length) + extension)) return target.slice(0, -js.length) + extension;
  if (!isDirectory(target)) return null;
  for (const extension of EXTENSIONS) if (isFile(join(target, `index${extension}`))) return join(target, `index${extension}`);
  const main = existsSync(join(target, 'package.json'));
  return main ? join(target, 'package.json') : null;
}
