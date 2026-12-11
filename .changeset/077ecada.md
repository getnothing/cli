---
'@getnothing/cli': minor
---

Add `nothing eject` and `nothing update`: eject copies a component's source for good and records its origin (package, version, file hashes, deps, licence notice, contract tests, what stays linked); `nothing diff` compares an ejected copy with that origin, and `nothing update` proposes upstream changes as a diff, writing only with `--write` or `--accept`. Registry paths, ids and versions that could leave the project are refused, and a `NOTICE.md` you edited is kept.
