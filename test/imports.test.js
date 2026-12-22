import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inlineRequirements, jsImports, pythonImports } from '../src/imports.js';

const js = (text, lang = 'tsx') => jsImports(text, lang).map((i) => i.specifier + (i.optional ? '?' : '') + (i.typeOnly ? ':type' : ''));
const python = (text) => pythonImports(text).map(({ level, module, names, optional }) => `${'.'.repeat(level)}${module}${names.length ? `(${names})` : ''}${optional ? '?' : ''}`);

test('js: every import form', () => {
  assert.deepEqual(js(`
import 'a';
import b, { c as d } from "b";
import * as e from 'e'
import {
  f, // comment with 'quotes'
  g,
} from 'fg';
import type { H } from 'h';
import type from 'i';
export * from 'j';
export * as k from 'k';
export { l } from 'l';
export type { M } from 'm';
const n = await import('n');
const o = require("o"), p = require.resolve('p/package.json');
import q = require('q');
const r = import(/* webpackChunkName: "x" */ 'r');
import s from 's' with { type: 'json' };
let t: import('t').Type;
`), ['a', 'b', 'e', 'fg', 'h:type', 'i', 'j', 'k', 'l', 'm:type', 'n', 'o', 'p/package.json', 'q', 'r', 's', 't']);
});

test('js: things that only look like imports', () => {
  assert.deepEqual(js(`
// import a from 'a'
/* require('b') */
const s = "import c from 'c'", t = \`require('d') \${require('real')}\`;
import(name); require('./x/' + name); import(\`./\${name}\`);
obj.require('e'); obj.import('f'); myrequire('g');
export const h = 'h'; export { i }; const j = 'from';
import.meta.resolve('k');
export default 'l';
const el = <p>import m from 'm' don't</p>;
`), ['real']);
  assert.deepEqual(js("(function(require,module,exports){ require('./inside-a-bundle') })()", 'jsx'), []);
});

test('js: imports that may fail', () => {
  assert.deepEqual(js("try { require('a') } catch { require('b') }\nrequire('c'); import('d').catch(() => null)"), ['a?', 'b', 'c', 'd?']);
});

test('vue: only the script part', () => {
  assert.deepEqual(js("<template>import x from 'x'</template>\n<script setup>\nimport y from 'y'\n</script>", 'html'), ['y']);
  assert.equal(jsImports("<p/>\n<script>\nimport y from 'y'</script>", 'html')[0].line, 3);
});

test('python: every import form', () => {
  assert.deepEqual(python(`
import a, b.c as d
from e.f import (
    g,  # comment
    h as i,
)
from . import j
from ..k import l, m
from n \\
    import o
import p; import q
def f():
    import r
if x: import s
`), ['a', 'b.c', 'e.f(g,h)', '.(j)', '..k(l,m)', 'n(o)', 'p', 'q', 'r', 's']);
});

test('python: strings, comments and yield from are not imports', () => {
  assert.deepEqual(python('"""\nimport a\nfrom b import c\n"""\n# import d\nx = "import e"\nyield from f\nimportlib = 1\nraise X from err'), []);
});

test('python: optional imports', () => {
  assert.deepEqual(python(`
try:
    import a
    if x:
        from b import c
except ImportError:
    import d
if TYPE_CHECKING:
    import e
import f
class G:
    def h(self):
        import i
try: import j
except: pass
`), ['a?', 'b(c)?', 'd?', 'e?', 'f', 'i', 'j?']);
});

test('ignore comments', () => {
  assert.deepEqual(js("import a from 'a' // ghostimport: ignore\n// ghostimport: ignore\nimport b from 'b'\nimport c from 'c'"), ['b', 'c'].slice(1));
  assert.deepEqual(python('import a  # ghostimport: ignore\n\nimport c'), ['c']);
});

test('requirements inside a script (PEP 723)', () => {
  assert.deepEqual(inlineRequirements('# /// script\n# dependencies = [\n#   "requests<3",\n#   "rich",\n# ]\n# ///\nimport requests'), ['requests<3', 'rich']);
  assert.deepEqual(inlineRequirements('import requests'), []);
});
