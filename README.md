# ghostimport

![ghostimport: Imports of things that do not exist](docs/cover.svg)

**AI assistants import packages that do not exist and files nobody has written. This finds them before you run `npm install` on a made-up name.**

[Русская версия](README.ru.md)

```console
$ npx github:cacawaca/ghostimport --online
app/main.py:2  error  missing-package
    "yaml" (package pyyaml) is not in requirements.txt, pyproject.toml or similar. It exists on PyPI.

app/main.py:6  error  missing-file
    "app.services.payments" points to a file that does not exist.

app/main.py:10  error  not-in-registry
    "huggingface_cli_helpers" does not exist on PyPI: a made-up or private name.

src/App.tsx:5  error  missing-file
    "@/hooks/useAuth" matches tsconfig paths, but there is no such file.

src/App.tsx:6  error  wrong-case
    "./utils/format" differs from the file name in upper/lower case: works on Windows and macOS, fails on Linux.
...
12 errors, 2 warnings (7 files checked)
```

A made-up name is not only a broken build. People register names that models tend to invent and put their own code there, which is called [slopsquatting](https://github.com/trendmicro/slopsquatting). So look before you install.

No dependencies, no install step, nothing from your project is executed. Needs Node.js 20 or newer.

## Usage

```bash
npx github:cacawaca/ghostimport                # the current folder, no network
npx github:cacawaca/ghostimport src app        # only these folders
npx github:cacawaca/ghostimport --online       # also ask npm and PyPI
```

`--online` sends the names of the imported packages, and nothing else, to `registry.npmjs.org`, `api.npmjs.org` and `pypi.org`. Workspace packages and scopes with their own registry in `.npmrc` are not sent.

## What it finds

| Finding | Level | Meaning |
| :- | :- | :- |
| `missing-package` | error | imported, but not in package.json / requirements.txt / pyproject.toml |
| `missing-file` | error | `./x`, `@/x` (from tsconfig paths) or `from app.x import` without such a file |
| `wrong-case` | error | `./Button` for `button.tsx`: fine on Windows and macOS, broken on Linux |
| `unknown-builtin` | error | `node:shell` and other modules Node.js does not have |
| `not-in-registry` | error | `--online`: no such package on npm or PyPI |
| `undeclared-package` | warning | works only because another package brings it along |
| `new-package` | warning | `--online`: first published less than 90 days ago |

It knows npm, pnpm and yarn workspaces, `extends` in tsconfig, Vite and webpack aliases, `@types`, Deno import maps, `src` layouts in Python, Poetry, Pipfile, dependency groups, inline script requirements (PEP 723), and that `cv2` comes from `opencv-python`. JavaScript, TypeScript, JSX, Vue, Svelte and Python files are read.

Imports inside `try` are treated as optional and only counted. Folders like `node_modules`, `dist`, `vendor` and `fixtures` are skipped.

## Options

| Option | Effect |
| :- | :- |
| `--online` | ask the registries |
| `--ignore a,b` | leave out these packages |
| `--errors` | hide warnings |
| `--json` | machine-readable output |
| `// ghostimport: ignore` | in a comment (`#` in Python): skip this line and the next one |

Exit codes: 0 nothing found, 1 something found, 2 bad usage or unreadable input.

## Limits

- It cannot tell a made-up name from a private package: both are "not found" for a public registry. Use `--ignore` for private ones.
- A package that exists is not automatically the right one or a safe one. `new-package` is a hint to look closer, not a verdict.
- It checks that packages and files exist, not that they export the function you import.
- Names built at run time (`require('./' + name)`) and aliases it cannot resolve are not judged. It lists the unresolved ones at the end instead of guessing.
- Python import names often differ from package names. About 160 common cases are built in; for others the report may name the wrong package. Without a requirements file Python packages are only checked with `--online`.
- npm considers age only for packages with fewer than 10,000 downloads a week.

As a check for false alarms, it was run on 265 published npm packages (2,674 files): 7 findings, among them example files that were never published and a macOS-only Python module.

## Related

[Knip](https://github.com/webpro-nl/knip) also finds unused files, exports and dependencies in JavaScript and TypeScript, and [deptry](https://github.com/osprey-oss/deptry) does unused, missing and transitive dependencies for Python. If you want a full dependency audit in one of these languages, use them. ghostimport is for a quick look at AI-written code: no setup, both languages, and the registry check.

<!-- family -->
## More tools

Small, no dependencies, one job each.

| | |
| :- | :- |
| **Saving tokens** | [bigreads](https://github.com/cacawaca/bigreads) · [cachebreak](https://github.com/cacawaca/cachebreak) · [codeskim](https://github.com/cacawaca/codeskim) · [ctxbill](https://github.com/cacawaca/ctxbill) · [jsonslim](https://github.com/cacawaca/jsonslim) · [schemabrief](https://github.com/cacawaca/schemabrief) · [abbench](https://github.com/cacawaca/abbench) |
| **Design** | [a11ypeek](https://github.com/cacawaca/a11ypeek) · [contrastfix](https://github.com/cacawaca/contrastfix) · [darkgap](https://github.com/cacawaca/darkgap) · [design-direction](https://github.com/cacawaca/design-direction) · [huekit](https://github.com/cacawaca/huekit) · [offgrid](https://github.com/cacawaca/offgrid) · [sloplook](https://github.com/cacawaca/sloplook) · [spriteproof](https://github.com/cacawaca/spriteproof) |
| **Safety** | [hiddenink](https://github.com/cacawaca/hiddenink) · [redactpipe](https://github.com/cacawaca/redactpipe) · [skillguard](https://github.com/cacawaca/skillguard) · [staylane](https://github.com/cacawaca/staylane) |
| **Code and agents** | [shiftbook](https://github.com/cacawaca/shiftbook) · [agentsync](https://github.com/cacawaca/agentsync) · [diffdesk](https://github.com/cacawaca/diffdesk) · [envgap](https://github.com/cacawaca/envgap) · [handoff](https://github.com/cacawaca/handoff) · [lazyscan](https://github.com/cacawaca/lazyscan) · [realapi](https://github.com/cacawaca/realapi) · [truexit](https://github.com/cacawaca/truexit) · [winwise](https://github.com/cacawaca/winwise) |
| **Building AI apps** | [anytoken](https://github.com/cacawaca/anytoken) · [fakellm](https://github.com/cacawaca/fakellm) · [jsonmend](https://github.com/cacawaca/jsonmend) · [mcpcheck](https://github.com/cacawaca/mcpcheck) · [mdchunk](https://github.com/cacawaca/mdchunk) · [minieval](https://github.com/cacawaca/minieval) · [sturdyfetch](https://github.com/cacawaca/sturdyfetch) |
| **Text and data** | [csvpeek](https://github.com/cacawaca/csvpeek) · [deslop](https://github.com/cacawaca/deslop) · [i18ngap](https://github.com/cacawaca/i18ngap) · [keepaccents](https://github.com/cacawaca/keepaccents) · [readmeproof](https://github.com/cacawaca/readmeproof) · [texttraps](https://github.com/cacawaca/texttraps) · [srtcheck](https://github.com/cacawaca/srtcheck) |
<!-- /family -->

## License

MIT
