# nothing cli

`nothing`, the command line of [getnothing](https://github.com/getnothing). Copy [nothing ui](https://github.com/getnothing/ui)
components into your project as **source you own**, apply a theme from one file, and update installed components
without losing your local edits.

- **Zero runtime dependencies.** Only Node built-ins (`node:util`, `fetch`, `node:crypto`, `node:readline`).
- **Safe updates.** The SHA-256 of every file it writes is recorded; a file you edited is never overwritten unless you
  pass `--force`.
- **Works offline.** The registry can be a local directory.

## Install

```sh
npx @getnothing/cli init       # no install needed
pnpm add -D @getnothing/cli    # or add it to the project: the binary is `nothing`
```

Requires Node 22 or newer.

## Quick start

```sh
nothing init                   # detect the project, write nothing.json
nothing add button             # copy Button and everything it needs
nothing theme apply editorial  # write the theme stylesheet
nothing diff                   # what changed locally, what changed upstream
```

Components import their primitives and utilities with relative paths, so the copied tree works as is under
`componentsDir`:

```text
src/components/ui/
├── components/button/{button.tsx,button.css,index.ts}
├── primitives/slot/slot.tsx
└── utils/cx.ts
```

## Commands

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
| `--force`                     | `init`: overwrite `nothing.json`; `add`: overwrite modified files                        |
| `--no-install`                | `add`: do not run the package manager                                                    |
| `--patch`, `--json`           | `diff`, `list`, `search` output modes                                                    |
| `--out <path>`                | `theme apply`: stylesheet path                                                           |
| `-h, --help`, `-v, --version` |                                                                                          |

Exit codes: `0` success, `1` a problem with your input or project (conflicts, unknown component, missing
`nothing.json`), `2` an unexpected failure.

## `nothing.json`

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

| Field           | Meaning                                                                             |
| --------------- | ----------------------------------------------------------------------------------- |
| `registry`      | Where items are read from (URL or directory). `--registry` overrides it for one run |
| `componentsDir` | Where files are written, relative to the project                                    |
| `aliases`       | Import aliases of your project, informational (copied files use relative imports)   |
| `theme`         | The theme last applied                                                              |
| `installed`     | Registry path to the SHA-256 of the content the CLI last wrote. Commit it           |
| `items`         | Registry ids installed, so `diff` knows what to compare                             |

## Updates and local edits

Files are yours: edit them freely. The recorded hash tells the CLI what it last wrote, so it can tell your edits
from upstream changes.

1. `nothing diff` shows which files changed on either side.
2. `nothing add <component>` updates the files that only changed upstream and skips the unchanged ones.
3. If a file changed on both sides, `add` stops before writing anything. Read `nothing diff <component> --patch`,
   apply the upstream changes by hand (or copy your edits aside), then run `nothing add <component> --force`.

## Offline and local registries

Build the registry from a checkout of nothing ui and point `--registry` at it, or store the path in `nothing.json`:

```sh
pnpm --filter @getnothing/ui registry
nothing --registry ../ui/registry/dist/public add button
```

A directory is accepted either as the site root (containing `r/`) or as the `r/` directory itself. The URL forms
`https://host/ui`, `https://host/ui/r` and `https://host/ui/r/index.json` are equivalent.

## Development

```sh
pnpm install
pnpm --filter @getnothing/cli check-types test build
```

The end-to-end tests run `init`, `add` and `diff` against a temporary project and a generated registry; when the
nothing ui registry is built next to this repository they also run against it.

## License

MIT
