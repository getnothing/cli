<div align="center">
  <img src=".github/logo.svg" width="96" alt="nothing cli" />
  <h1>nothing cli</h1>
  <p><strong>Copy nothing ui components into your project as source you own.</strong></p>
  <p>Install, theme and update components from the registry without losing your local edits.</p>
  <p><a href="https://getnothing.github.io/cli/">Website</a> · <a href="https://getnothing.github.io/cli/getting-started/">Docs</a> · <a href="https://getnothing.github.io/cli/changelog/">Changelog</a></p>

[![Release](https://img.shields.io/github/v/release/getnothing/cli?color=0e5a85)](https://github.com/getnothing/cli/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-44474a)](LICENSE)
[![CI](https://github.com/getnothing/cli/actions/workflows/ci.yml/badge.svg)](https://github.com/getnothing/cli/actions/workflows/ci.yml)
[![Built by AI](https://img.shields.io/badge/built%20by-AI%20agents-8ccfe8)](#-built-by-ai)

</div>

<p align="center"><img src=".github/assets/hero.webp" width="860" alt="The nothing cli docs home: the npx init and add commands, the three promises (zero dependencies, safe updates, offline) and how it works, with the commands in the sidebar" /></p>

> [!NOTE]
> Early development: 0.x. Run it with `npx @getnothing/cli`; releases are on the
> [releases page](https://github.com/getnothing/cli/releases). Part of [getnothing](https://github.com/getnothing).

## 📖 Table of Contents

- [✨ What it is](#-what-it-is)
- [⚙️ How it works](#%EF%B8%8F-how-it-works)
- [💾 Install](#-install)
- [🚀 Usage](#-usage)
- [📟 Commands](#-commands)
- [🗒️ nothing.json](#%EF%B8%8F-nothingjson)
- [🔄 Updates and local edits](#-updates-and-local-edits)
- [📡 Offline and local registries](#-offline-and-local-registries)
- [🛠️ Build from source](#%EF%B8%8F-build-from-source)
- [📂 Project layout](#-project-layout)
- [🤖 Built by AI](#-built-by-ai)
- [🤝 Contributing](#-contributing)
- [📄 License](#-license)
- [⭐ Star History](#-star-history)

## ✨ What it is

`nothing`, the command line of [getnothing](https://github.com/getnothing). Copy [nothing ui](https://github.com/getnothing/ui)
components into your project as **source you own**, apply a theme from one file, and update installed components
without losing your local edits.

- **Zero runtime dependencies.** Only Node built-ins (`node:util`, `fetch`, `node:crypto`, `node:readline`).
- **Safe updates.** The SHA-256 of every file it writes is recorded; a file you edited is never overwritten unless you
  pass `--force`.
- **Works offline.** The registry can be a local directory.

## ⚙️ How it works

The CLI reads the [nothing ui registry](https://getnothing.github.io/ui/r/index.json) (a URL or a local directory),
resolves the transitive closure of what you ask for (components, primitives, utilities), plans every file before
writing any, and records the SHA-256 of what it wrote in `nothing.json`. Comparing that hash with your file and with
the registry tells it whether you, upstream, or both changed a file.

## 💾 Install

```sh
npx @getnothing/cli init       # no install needed
pnpm add -D @getnothing/cli    # or add it to the project: the binary is `nothing`
```

Requires Node 22 or newer.

## 🚀 Usage

```sh
nothing init                   # detect the project, write nothing.json
nothing add button             # copy Button and everything it needs
nothing theme apply editorial  # write the theme stylesheet
nothing diff                   # what changed locally, what changed upstream
nothing eject dialog           # take Dialog's source for good, with a record of its origin
nothing update dialog          # upstream changes since that origin, as a diff
```

Components import their primitives and utilities with relative paths, so the copied tree works as is under
`componentsDir`:

```text
src/components/ui/
├── components/button/{button.tsx,button.css,index.ts}
├── primitives/slot/slot.tsx
└── utils/cx.ts
```

## 📟 Commands

### `nothing init`

Detects the project and writes `nothing.json`. It reads `package.json` (React version, Next.js or Vite, Tailwind
CSS v4, TypeScript), the `paths` of `tsconfig.json` (for example `@/*`), the presence of `src/`, and the package
manager from the lockfile (pnpm, npm, yarn or bun). On a terminal it asks for the components directory and the theme;
`--yes` accepts the defaults, and so does a non-interactive shell. It does **not** edit your source files: it prints
what to import.

```sh
nothing init
nothing init --yes --registry ../ui/registry/dist/public
nothing init --force           # replace an existing nothing.json
```

### `nothing add <component...>`

Fetches `r/index.json` and the items, resolves the transitive closure (components, `primitive:<name>`,
`util:<name>`) in install order, writes the files under `componentsDir`, installs the npm dependencies that are
missing (for example `@floating-ui/dom`) with your package manager, and records each file's hash.

```sh
nothing add button
nothing add tooltip popover --no-install   # skip the package manager, just list the packages
nothing add button --force                 # overwrite files you edited
```

Before writing anything it plans every file: new files are created, unchanged files are skipped, files untouched
since the last install are updated, and files with local changes make the command stop **without writing
anything** (list the conflicts, suggest `nothing diff --patch`).

### `nothing diff [component...]`

Compares, for every installed file, the local content, the hash recorded at install time and the registry content.

| State              | Meaning                                                              |
| ------------------ | -------------------------------------------------------------------- |
| `up to date`       | local file equals the registry                                       |
| `modified locally` | you edited it, the registry did not change                           |
| `changed upstream` | the registry changed, you did not touch it: `nothing add` updates it |
| `both changed`     | conflict: review with `--patch`, then merge by hand or `--force`     |
| `missing`          | the file was deleted                                                 |

```sh
nothing diff                  # every installed component
nothing diff button --patch   # plus a unified diff, local -> registry
nothing diff --json
```

For an ejected component, `diff` compares your copy with the origin recorded at eject time (`ejected, unedited`,
`ejected, edited`, `missing`) and `--patch` shows your edits, origin -> local.

### `nothing eject <component>`

Copies a component's source, styles and types **for good**: `add` never writes them again. It records the origin in
`nothing.json` (`ejected.<name>`: package, version, file hashes, npm dependencies, licence, what stays linked), keeps
the origin item in `.nothing/origin/<name>@<version>.json`, writes a licence and origin `NOTICE.md` next to the copy,
and copies the contract tests when the registry publishes them. The primitives and utilities it imports stay linked:
installed and managed by `add` and `diff` as usual. Like `add`, it plans everything first and refuses to overwrite
local changes without `--force`.

```sh
nothing eject dialog
nothing diff dialog --patch    # your edits against the origin
```

### `nothing update [component...]`

Proposes the upstream changes of ejected components since their origin, as a unified diff with project-relative
paths. It writes nothing unless asked: `--write` applies the changes to files you did not edit and records the new
origin (it refuses, writing nothing, when a file changed on both sides); `--out <file>` saves the patch for
`git apply`; `--accept` records the new origin after you merged by hand.

```sh
nothing update                              # every ejected component
nothing update dialog --write               # take the update when you did not edit the changed files
nothing update dialog --out dialog.patch    # then: git apply dialog.patch, resolve, and
nothing update dialog --accept              # record the new origin
```

### `nothing list` and `nothing search <query>`

```sh
nothing list
nothing search "date picker"
nothing search button --json
```

### `nothing theme apply <name>`

Fetches `r/themes/<name>.css`, writes it to `--out` (default `src/styles/nothing-theme.css`), records the theme in
`nothing.json`, and prints the import line and the attribute to set:

```sh
nothing theme apply editorial
# import './styles/nothing-theme.css';
# <html data-nt-theme="editorial">
```

### Global options

| Option                        | Description                                                                              |
| ----------------------------- | ---------------------------------------------------------------------------------------- |
| `--registry <url\|path>`      | Registry location. A URL or a local directory. Default `https://getnothing.github.io/ui` |
| `--cwd <dir>`                 | Run as if started in `<dir>`                                                             |
| `-y, --yes`                   | `init`: accept the defaults                                                              |
| `--force`                     | `init`: overwrite `nothing.json`; `add`, `eject`: overwrite modified files               |
| `--no-install`                | `add`, `eject`, `update`: do not run the package manager                                 |
| `--patch`, `--json`           | `diff`, `list`, `search`, `update` output modes                                          |
| `--write`, `--accept`         | `update`: apply the changes / record the new origin after a manual merge                 |
| `--out <path>`                | `theme apply`: stylesheet path; `update`: where to write the patch                       |
| `-h, --help`, `-v, --version` |                                                                                          |

Exit codes: `0` success, `1` a problem with your input or project (conflicts, unknown component, missing
`nothing.json`), `2` an unexpected failure.

## 🗒️ nothing.json

```json
{
  "$schema": "https://getnothing.github.io/cli/schema.json",
  "registry": "https://getnothing.github.io/ui",
  "componentsDir": "src/components/ui",
  "aliases": { "components": "@/components/ui", "styles": "@/styles" },
  "theme": "neutral",
  "installed": {
    "components/button/button.tsx": "9f86d0818...",
    "primitives/slot/slot.tsx": "2c26b46b6..."
  },
  "items": ["button", "primitive:slot", "util:cx"]
}
```

| Field           | Meaning                                                                                 |
| --------------- | --------------------------------------------------------------------------------------- |
| `registry`      | Where items are read from (URL or directory). `--registry` overrides it for one run     |
| `componentsDir` | Where files are written, relative to the project                                        |
| `aliases`       | Import aliases of your project, informational (copied files use relative imports)       |
| `theme`         | The theme last applied                                                                  |
| `installed`     | Registry path to the SHA-256 of the content the CLI last wrote. Commit it               |
| `items`         | Registry ids installed, so `diff` knows what to compare                                 |
| `ejected`       | Components taken with `nothing eject`, each with its origin. Commit it with `.nothing/` |

## 🔄 Updates and local edits

Files are yours: edit them freely. The recorded hash tells the CLI what it last wrote, so it can tell your edits
from upstream changes.

1. `nothing diff` shows which files changed on either side.
2. `nothing add <component>` updates the files that only changed upstream and skips the unchanged ones.
3. If a file changed on both sides, `add` stops before writing anything. Read `nothing diff <component> --patch`,
   apply the upstream changes by hand (or copy your edits aside), then run `nothing add <component> --force`.

To own a component outright, `nothing eject` it: `add` stops managing it, `diff` measures your edits against the
recorded origin, and `nothing update` proposes each new upstream version as a diff instead of writing it.

## 📡 Offline and local registries

Build the registry from a checkout of nothing ui and point `--registry` at it, or store the path in `nothing.json`:

```sh
pnpm --filter @getnothing/ui registry
nothing --registry ../ui/registry/dist/public add button
```

A directory is accepted either as the site root (containing `r/`) or as the `r/` directory itself. The URL forms
`https://host/ui`, `https://host/ui/r` and `https://host/ui/r/index.json` are equivalent.

## 🛠️ Build from source

This repository is the `packages/cli` submodule of [getnothing/monorepo](https://github.com/getnothing/monorepo); work
from the monorepo root (Node 26, pnpm 12).

```sh
git clone https://github.com/getnothing/monorepo.git getnothing && cd getnothing
git submodule update --init packages/cli
pnpm install
pnpm --filter @getnothing/cli build
pnpm --filter @getnothing/cli test
```

The end-to-end tests run `init`, `add`, `diff`, `eject` and `update` against a temporary project and a generated registry; when the
nothing ui registry is built next to this repository they also run against it.

## 📂 Project layout

```text
cli/
├── src/
│   ├── main.ts, cli.ts     entry point and argument parsing
│   ├── commands/           init, add, diff, eject, update, list, search, theme
│   ├── eject.ts, origin.ts the eject rules, the origin of ejected copies and their licence
│   ├── closure.ts, plan.ts dependency resolution and the write plan
│   ├── hash.ts, diff.ts    hashes and the three-way comparison
│   └── detect.ts, pm.ts    project and package-manager detection
└── tests/                  unit and end-to-end tests
```

## 🤖 Built by AI

nothing cli is written by AI coding agents ([Claude Code](https://claude.com/claude-code)) directed and reviewed by the
getnothing maintainer. Every change goes through a pull request, tests and CI.

## 🤝 Contributing

Issues and pull requests are welcome. Commits follow [gitmoji](https://gitmoji.dev) (`✨ add the thing`), one logical
change per pull request, tests included; a change to the package carries a changeset.

## 📄 License

[MIT](LICENSE)

## ⭐ Star History

[![Star History Chart](https://api.star-history.com/svg?repos=getnothing/cli&type=Date)](https://star-history.com/#getnothing/cli&Date)
