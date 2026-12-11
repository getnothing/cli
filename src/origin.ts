// Where an ejected item came from: its licence, and the exact origin item `nothing diff` and `nothing update` compare
// with. Catalogue-side code (no command, no config writing): it moves with the reader to `@getnothing/catalog`.
import { join } from 'node:path';

import { itemFileName } from './closure.ts';
import { readIfExists } from './config.ts';
import { sha256 } from './hash.ts';
import type { Registry } from './source.ts';
import type { EjectedEntry, RegistryFile, RegistryIndex, RegistryItem, RegistryLicense } from './types.ts';

/** The package of the default registry, whose licence the CLI knows when the registry does not publish it. */
export const NOTHING_UI_PACKAGE = '@getnothing/ui';

/** The licence of `@getnothing/ui`, as in its repository's LICENSE file. */
export const NOTHING_UI_LICENSE: RegistryLicense = {
  spdx: 'MIT',
  text: `MIT License

Copyright (c) 2026 Théo BIET

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`,
};

/** Licence of an item: its own, the registry's, the known one of nothing ui, or null. */
export function licenseOf(index: RegistryIndex, item: RegistryItem): RegistryLicense | null {
  return item.license ?? index.license ?? (index.name === NOTHING_UI_PACKAGE ? NOTHING_UI_LICENSE : null);
}

/** Project-relative path of the origin item kept for `id` at `version`. */
export function snapshotPath(id: string, version: string): string {
  return `.nothing/origin/${itemFileName(id).replace(/\.json$/, '')}@${version}.json`;
}

/** The part of a registry item an ejected copy is compared with (documentation metadata left out). */
export function snapshotOf(item: RegistryItem): RegistryItem {
  const snapshot: RegistryItem = {
    type: item.type,
    slug: item.slug,
    name: item.name,
    version: item.version,
    files: item.files,
    registryDependencies: item.registryDependencies,
    dependencies: item.dependencies,
  };
  if (item.tests) snapshot.tests = item.tests;
  if (item.license) snapshot.license = item.license;
  return snapshot;
}

/** Every file of an item an ejected copy holds: sources, then contract tests. */
export function originFiles(item: RegistryItem): RegistryFile[] {
  return [...item.files, ...(item.tests ?? [])];
}

/** Path -> hash of every file an entry records. */
export function recordedHashes(entry: EjectedEntry): Record<string, string> {
  return { ...entry.files, ...entry.tests };
}

function matches(item: RegistryItem, entry: EjectedEntry): boolean {
  const contents = new Map(originFiles(item).map((file) => [file.path, file.content]));
  return Object.entries(recordedHashes(entry)).every(([path, hash]) => {
    const content = contents.get(path);
    return content !== undefined && sha256(content) === hash;
  });
}

export class OriginUnavailableError extends Error {}

/**
 * The origin item of an ejected copy: the snapshot kept at eject time, or the registry when it still serves that
 * version. Either must match the recorded hashes, so a hand-edited snapshot is never taken for the origin.
 */
export async function readOrigin(
  cwd: string,
  id: string,
  entry: EjectedEntry,
  registry: Registry,
): Promise<RegistryItem> {
  const text = await readIfExists(join(cwd, entry.snapshot));
  if (text !== null) {
    let snapshot: RegistryItem;
    try {
      snapshot = JSON.parse(text) as RegistryItem;
    } catch {
      throw new OriginUnavailableError(`${entry.snapshot} is not valid JSON. Restore it from version control.`);
    }
    if (snapshot.version !== entry.version || !matches(snapshot, entry)) {
      throw new OriginUnavailableError(
        `${entry.snapshot} does not match the hashes recorded in nothing.json. Restore it from version control.`,
      );
    }
    return snapshot;
  }
  const current = await registry.item(id);
  if (current.version === entry.version && matches(current, entry)) return snapshotOf(current);
  throw new OriginUnavailableError(
    `The origin of ${id} (${entry.package} ${entry.version}) is not available: ${entry.snapshot} is missing and the ` +
      `registry serves ${current.version}. Restore the snapshot from version control.`,
  );
}
