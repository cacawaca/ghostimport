import { lineFinder, scan, scanMarkup } from './scanner.js';

// Finds the imports of a JavaScript/TypeScript/Vue/Svelte file: [{ specifier, line, optional, typeOnly }].
// `optional` means that the code expects the import to fail (it sits in a try block or has a catch).
export function jsImports(text, lang) {
  const { code, strings, comments } = lang === 'html' ? scanMarkup(text) : scan(text, lang);
  const stringAt = new Map(strings.map((s) => [s.start, s]));
  const lineAt = lineFinder(text);
  const tries = blocksAfter(code, /\btry\s*\{/g);
  const found = [];
  const add = (match, typeOnly, call) => {
    const string = stringAt.get(match.index + match[0].length - 1);
    if (!string?.plain) return;
    const specifier = text.slice(string.from, string.to);
    if (!specifier || specifier.includes('\\')) return;
    const after = code.slice(string.end, string.end + 40);
    if (call && !/^\s*[),]/.test(after)) return; // require('./a' + name)
    const optional = tries.some(([from, to]) => from < match.index && to > match.index) || (call && /^\s*\)\s*\.catch\b/.test(after));
    found.push({ specifier, line: lineAt(string.start), optional, typeOnly });
  };
  for (const m of code.matchAll(/(?<![.\w$])import\s*(type\s+(?!from\s*['"]))?(?:[^;'"`()=]*?\bfrom\s*)?['"]/g)) add(m, Boolean(m[1]), false);
  for (const m of code.matchAll(/(?<![.\w$])export\s*(type\s+)?(?:\*(?:\s*as\s+[^\s'"]+)?|\{[^{}]*\})\s*from\s*['"]/g)) add(m, Boolean(m[1]), false);
  // In a browserify bundle or an AMD module `require` is a parameter with rules of its own.
  const ownRequire = /\bfunction\s*[\w$]*\s*\([^()]*\brequire\b[^()]*\)/.test(code);
  const calls = ownRequire ? /(?<![.\w$])import\s*\(\s*['"`]/g : /(?<![.\w$])(?:import|require(?:\s*\.\s*resolve)?)\s*\(\s*['"`]/g;
  for (const m of code.matchAll(calls)) add(m, false, true);
  return withoutIgnored(found, text, comments, lineAt).sort((a, b) => a.line - b.line);
}

function blocksAfter(code, pattern) {
  return [...code.matchAll(pattern)].map((match) => {
    const open = match.index + match[0].length - 1;
    let depth = 0;
    let i = open;
    for (; i < code.length; i++) {
      if (code[i] === '{') depth++;
      else if (code[i] === '}' && !--depth) break;
    }
    return [open, i];
  });
}

// Finds Python imports: [{ level, module, names, line, optional }]. `import a.b, c` gives two entries without names.
export function pythonImports(text) {
  const scanned = scan(text, 'python');
  const code = scanned.code.replace(/\\\r?\n/g, (end) => ' '.repeat(end.length));
  const lineAt = lineFinder(text);
  const found = [];
  const isOptional = optionalChecker(code);
  for (const m of code.matchAll(/(?<=^|[;:])([ \t]*)import[ \t]+([^\n;]+)/gm)) {
    for (const part of m[2].split(',')) {
      const module = part.trim().split(/\s/)[0];
      if (/^[\p{ID_Start}_][\p{ID_Continue}.]*$/u.test(module)) found.push({ level: 0, module, names: [], line: lineAt(m.index + m[1].length), optional: isOptional(m.index) });
    }
  }
  for (const m of code.matchAll(/(?<=^|[;:])([ \t]*)from[ \t]+(\.*)[ \t]*([\p{ID_Continue}.]*)[ \t]+import[ \t]*(\([^)]*\)|[^\n;]+)/gmu)) {
    const names = m[4].replace(/[()]/g, '').split(',').map((name) => name.trim().split(/\s/)[0]).filter(Boolean);
    if (m[2] || m[3]) found.push({ level: m[2].length, module: m[3], names, line: lineAt(m.index + m[1].length), optional: isOptional(m.index) });
  }
  return withoutIgnored(found, text, scanned.comments, lineAt).sort((a, b) => a.line - b.line);
}

// Is the line inside `try:`, `except ImportError:` or `if TYPE_CHECKING:`?
function optionalChecker(code) {
  const lines = code.split('\n');
  const lineAt = lineFinder(code);
  const indentOf = (line) => /^[ \t]*/.exec(line)[0].replace(/\t/g, '        ').length;
  return (index) => {
    let at = lineAt(index) - 1;
    if (/^\s*(?:try|except\b[^:]*):/.test(lines[at])) return true;
    for (let indent = indentOf(lines[at]); indent > 0 && at > 0;) {
      at--;
      if (!lines[at].trim() || indentOf(lines[at]) >= indent) continue;
      indent = indentOf(lines[at]);
      if (/^\s*(?:try\s*:|except\b|if\b.*\bTYPE_CHECKING\b)/.test(lines[at])) return true;
    }
    return false;
  };
}

// `ghostimport: ignore` covers its own line and the next one.
function withoutIgnored(imports, text, comments, lineAt) {
  const ignored = new Set();
  for (const { start, end } of comments) {
    if (/\bghostimport:\s*ignore\b/.test(text.slice(start, end))) ignored.add(lineAt(start)).add(lineAt(end - 1) + 1);
  }
  return imports.filter(({ line }) => !ignored.has(line));
}

// Dependencies written inside a script (PEP 723): `# /// script` ... `# ///`.
export function inlineRequirements(text) {
  const block = /^# \/\/\/ script\r?\n((?:#.*\r?\n)*?)# \/\/\/\s*$/m.exec(text)?.[1] ?? '';
  const list = /dependencies\s*=\s*\[([\s\S]*?)^#?\s*\]|dependencies\s*=\s*\[(.*)\]/m.exec(block);
  return [...(list?.[1] ?? list?.[2] ?? '').matchAll(/["']([^"']+)["']/g)].map((m) => m[1]);
}
