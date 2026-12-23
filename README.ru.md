# ghostimport

![ghostimport: импорты того, чего не существует](docs/cover.svg)

**ИИ-ассистенты импортируют пакеты, которых не существует, и файлы, которых никто не писал. ghostimport находит их до того, как вы запустите `npm install` с выдуманным именем.**

[English version](README.md)

```console
$ npx github:cacawaca/ghostimport --online
app/main.py:2  error  missing-package
    "yaml" (package pyyaml) is not in requirements.txt, pyproject.toml or similar. It exists on PyPI.

app/main.py:6  error  missing-file
    "app.services.payments" points to a file that does not exist.

app/main.py:10  error  not-in-registry
    "huggingface_cli_helpers" does not exist on PyPI: a made-up or private name.

src/App.tsx:6  error  wrong-case
    "./utils/format" differs from the file name in upper/lower case: works on Windows and macOS, fails on Linux.
...
12 errors, 2 warnings (7 files checked)
```

Выдуманное имя грозит не только сломанной сборкой. Имена, которые модели любят придумывать, регистрируют посторонние люди и кладут туда свой код. Это называется [slopsquatting](https://github.com/trendmicro/slopsquatting), поэтому сначала проверьте, потом устанавливайте.

Без зависимостей и установки, код вашего проекта не запускается. Нужен Node.js 20 или новее.

## Как пользоваться

```bash
npx github:cacawaca/ghostimport                # текущая папка, без сети
npx github:cacawaca/ghostimport src app        # только эти папки
npx github:cacawaca/ghostimport --online       # ещё и спросить npm и PyPI
```

`--online` отправляет на `registry.npmjs.org`, `api.npmjs.org` и `pypi.org` только имена импортированных пакетов. Пакеты из workspaces и области имён со своим реестром в `.npmrc` не отправляются.

## Что он находит

| Находка | Уровень | Что это значит |
| :- | :- | :- |
| `missing-package` | ошибка | импорт есть, а в package.json / requirements.txt / pyproject.toml пакета нет |
| `missing-file` | ошибка | `./x`, `@/x` (по путям из tsconfig) или `from app.x import`, а файла нет |
| `wrong-case` | ошибка | `./Button` вместо `button.tsx`: на Windows и macOS работает, на Linux нет |
| `unknown-builtin` | ошибка | `node:shell` и другие модули, которых в Node.js нет |
| `not-in-registry` | ошибка | `--online`: такого пакета нет в npm или PyPI |
| `undeclared-package` | предупреждение | работает только потому, что пакет притащил кто-то другой |
| `new-package` | предупреждение | `--online`: пакет впервые опубликован меньше 90 дней назад |

Он понимает workspaces, `extends` в tsconfig, алиасы Vite и webpack, `@types`, import map из Deno, папку `src` в Python, Poetry, Pipfile, группы зависимостей, зависимости внутри скрипта (PEP 723) и знает, что `cv2` - это `opencv-python`. Читает файлы JavaScript, TypeScript, JSX, Vue, Svelte и Python.

Импорты внутри `try` считаются необязательными, их число показано в конце. Папки `node_modules`, `dist`, `vendor`, `fixtures` и подобные пропускаются.

## Параметры

| Параметр | Что делает |
| :- | :- |
| `--online` | спрашивает реестры |
| `--ignore a,b` | пропускает эти пакеты |
| `--errors` | скрывает предупреждения |
| `--json` | вывод для скриптов |
| `// ghostimport: ignore` | в комментарии (в Python через `#`): пропустить эту и следующую строку |

Коды возврата: 0 - ничего не найдено, 1 - что-то найдено, 2 - ошибка в параметрах или файл не читается.

## Ограничения

- Отличить выдуманное имя от приватного пакета нельзя: публичный реестр не знает ни того, ни другого. Приватные перечислите в `--ignore`.
- Если пакет существует, это ещё не значит, что он нужный или безопасный. `new-package` - повод присмотреться, а не приговор.
- Проверяется, что пакет или файл есть, но не то, что в нём есть нужная функция.
- Имена, собранные во время работы (`require('./' + name)`), и непонятные алиасы не оцениваются. Непонятные перечислены в конце отчёта.
- В Python имя импорта часто не совпадает с именем пакета. Встроено около 160 частых случаев, для остальных отчёт может назвать не тот пакет. Если файла с зависимостями нет, пакеты Python проверяются только с `--online`.
- Возраст пакета npm учитывается, только если у него меньше 10 000 загрузок в неделю.

Для проверки на ложные срабатывания его запустили на 265 опубликованных пакетах npm (2674 файла): 7 находок, в том числе примеры, которые забыли опубликовать, и модуль Python, который есть только на macOS.

## Похожие инструменты

[Knip](https://github.com/webpro-nl/knip) ищет в JavaScript и TypeScript ещё и неиспользуемые файлы, экспорты и зависимости, а [deptry](https://github.com/osprey-oss/deptry) находит лишние, забытые и транзитивные зависимости в Python. Для полного аудита зависимостей берите их. ghostimport нужен, чтобы быстро проверить код от ИИ: без настройки, сразу для двух языков и с проверкой в реестрах.

<!-- family -->
## Другие инструменты

Маленькие, без зависимостей, каждый делает одно дело.

| | |
| :- | :- |
| **Экономия токенов** | [bigreads](https://github.com/cacawaca/bigreads) · [cachebreak](https://github.com/cacawaca/cachebreak) · [codeskim](https://github.com/cacawaca/codeskim) · [ctxbill](https://github.com/cacawaca/ctxbill) · [jsonslim](https://github.com/cacawaca/jsonslim) · [schemabrief](https://github.com/cacawaca/schemabrief) · [abbench](https://github.com/cacawaca/abbench) |
| **Дизайн** | [a11ypeek](https://github.com/cacawaca/a11ypeek) · [contrastfix](https://github.com/cacawaca/contrastfix) · [darkgap](https://github.com/cacawaca/darkgap) · [design-direction](https://github.com/cacawaca/design-direction) · [huekit](https://github.com/cacawaca/huekit) · [offgrid](https://github.com/cacawaca/offgrid) · [sloplook](https://github.com/cacawaca/sloplook) · [spriteproof](https://github.com/cacawaca/spriteproof) |
| **Безопасность** | [hiddenink](https://github.com/cacawaca/hiddenink) · [redactpipe](https://github.com/cacawaca/redactpipe) · [skillguard](https://github.com/cacawaca/skillguard) · [staylane](https://github.com/cacawaca/staylane) |
| **Код и агенты** | [shiftbook](https://github.com/cacawaca/shiftbook) · [agentsync](https://github.com/cacawaca/agentsync) · [diffdesk](https://github.com/cacawaca/diffdesk) · [envgap](https://github.com/cacawaca/envgap) · [handoff](https://github.com/cacawaca/handoff) · [lazyscan](https://github.com/cacawaca/lazyscan) · [realapi](https://github.com/cacawaca/realapi) · [truexit](https://github.com/cacawaca/truexit) · [winwise](https://github.com/cacawaca/winwise) |
| **Разработка ИИ-приложений** | [anytoken](https://github.com/cacawaca/anytoken) · [fakellm](https://github.com/cacawaca/fakellm) · [jsonmend](https://github.com/cacawaca/jsonmend) · [mcpcheck](https://github.com/cacawaca/mcpcheck) · [mdchunk](https://github.com/cacawaca/mdchunk) · [minieval](https://github.com/cacawaca/minieval) · [sturdyfetch](https://github.com/cacawaca/sturdyfetch) |
| **Тексты и данные** | [csvpeek](https://github.com/cacawaca/csvpeek) · [deslop](https://github.com/cacawaca/deslop) · [i18ngap](https://github.com/cacawaca/i18ngap) · [keepaccents](https://github.com/cacawaca/keepaccents) · [readmeproof](https://github.com/cacawaca/readmeproof) · [texttraps](https://github.com/cacawaca/texttraps) · [srtcheck](https://github.com/cacawaca/srtcheck) |
<!-- /family -->

Лицензия: MIT
