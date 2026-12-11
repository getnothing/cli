# @getnothing/cli

## 0.3.0

### Minor Changes

- 6c5211e: Add `nothing eject` and `nothing update`: eject copies a component's source for good and records its origin (package, version, file hashes, deps, licence notice, contract tests, what stays linked); `nothing diff` compares an ejected copy with that origin, and `nothing update` proposes upstream changes as a diff, writing only with `--write` or `--accept`. Registry paths, ids and versions that could leave the project are refused, and a `NOTICE.md` you edited is kept.

## 0.2.1

### Patch Changes

- 03a46f1: The default registry is now `https://ui.getnothing.dev` and `nothing init` writes the schema URL `https://cli.getnothing.dev/schema.json`. Existing `nothing.json` files with the old `getnothing.github.io` URLs keep working through GitHub's redirect.

## 0.2.0

### Minor Changes

- dea4b31: Require Node 26 or later, the current LTS (`engines.node` `>=26`).

## 0.1.0

### Minor Changes

- First release of the `nothing` command line: `init`, `add`, `diff`, `list`, `search` and `theme apply`, with no
  runtime dependency. Reads the nothing ui registry over HTTP or from a local directory, records the SHA-256 of
  every file it writes in `nothing.json`, and never overwrites a locally modified file without `--force`.
