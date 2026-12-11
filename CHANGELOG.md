# @getnothing/cli

## 0.1.0

### Minor Changes

- First release of the `nothing` command line: `init`, `add`, `diff`, `list`, `search` and `theme apply`, with no
  runtime dependency. Reads the nothing ui registry over HTTP or from a local directory, records the SHA-256 of
  every file it writes in `nothing.json`, and never overwrites a locally modified file without `--force`.
