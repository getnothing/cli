import { join, posix } from 'node:path';

import { resolveClosure } from '../closure.ts';
import { CliError, readConfig, writeConfig, writeFileEnsuringDir } from '../config.ts';
import { itemDir, noticeText } from '../eject.ts';
import { sha256 } from '../hash.ts';
import { bold, dim, yellow } from '../io.ts';
import type { Context } from '../io.ts';
import { licenseOf, originFiles, snapshotOf, snapshotPath } from '../origin.ts';
import type { Registry } from '../source.ts';
import type { EjectedEntry, NothingConfig, RegistryIndex, RegistryItem } from '../types.ts';
import { installMissing, planItems, planOne, refuseConflicts, validateIds, writePlanned } from './add.ts';
import type { PlannedFile } from './add.ts';

export interface EjectOptions {
  force: boolean;
  install: boolean;
}

/** Registry items `item` imports, in install order, minus those the project ejected: they stay linked to nothing. */
export async function linkedItems(
  registry: Registry,
  item: RegistryItem,
  config: NothingConfig,
): Promise<RegistryItem[]> {
  const closure = await resolveClosure(item.registryDependencies, (id) => registry.item(id));
  return closure.filter((dependency) => dependency.slug !== item.slug && !(dependency.slug in (config.ejected ?? {})));
}

function hashes(files: Array<{ path: string; content: string }>): Record<string, string> {
  return Object.fromEntries(files.map((file) => [file.path, sha256(file.content)]));
}

/** The entry recorded for `item` taken from `registry`. */
export function ejectedEntry(
  registry: Registry,
  index: RegistryIndex,
  item: RegistryItem,
  linked: RegistryItem[],
  notice: { path: string; content: string } | null,
): EjectedEntry {
  return {
    package: index.name,
    version: item.version,
    registry: registry.base,
    snapshot: snapshotPath(item.slug, item.version),
    files: hashes(item.files),
    tests: hashes(item.tests ?? []),
    notice: notice?.path ?? null,
    noticeHash: notice ? sha256(notice.content) : null,
    license: licenseOf(index, item)?.spdx ?? null,
    dependencies: [...item.dependencies],
    linked: linked.map((dependency) => dependency.slug).sort(),
  };
}

/** The notice file of an item: its path (relative to componentsDir) and content. */
export function notice(
  index: RegistryIndex,
  item: RegistryItem,
  linked: RegistryItem[],
): { path: string; content: string } {
  const dir = itemDir(item.files.map((file) => file.path));
  return {
    path: dir === '' ? 'NOTICE.md' : `${dir}/NOTICE.md`,
    content: noticeText({
      id: item.slug,
      name: item.name,
      origin: { package: index.name, version: item.version, homepage: index.homepage },
      linked: linked.map((dependency) => dependency.slug).sort(),
      license: licenseOf(index, item),
    }),
  };
}

export async function writeSnapshot(cwd: string, entry: EjectedEntry, item: RegistryItem): Promise<void> {
  await writeFileEnsuringDir(join(cwd, entry.snapshot), `${JSON.stringify(snapshotOf(item), null, 2)}\n`);
}

/** Copies an item's source into the project for good, recording its origin so `diff` and `update` can compare. */
export async function eject(ctx: Context, registry: Registry, ids: string[], options: EjectOptions): Promise<void> {
  if (ids.length !== 1) throw new CliError('Usage: nothing eject <component>');
  const config = await readConfig(ctx.cwd);
  const [id = ''] = await validateIds(registry, ids);
  if (id.startsWith('util:')) {
    throw new CliError(`Only components and primitives can be ejected; "${id}" stays managed by \`nothing add\`.`);
  }
  const ejected = config.ejected ?? {};
  const previous = ejected[id];
  if (previous) {
    throw new CliError(
      `"${id}" is already ejected from ${previous.package} ${previous.version}. ` +
        `Run \`nothing diff ${id}\` to see your edits, \`nothing update ${id}\` for upstream changes.`,
    );
  }

  const index = await registry.index();
  const item = await registry.item(id);
  const linked = await linkedItems(registry, item, config);
  const noticeFile = notice(index, item, linked);

  // Everything is planned, then checked for conflicts, before a single file is written.
  const managed = await planItems(ctx, config, linked);
  const own = new Map<string, PlannedFile>();
  for (const file of originFiles(item)) await planOne(ctx, config, file.path, file.content, own);
  await planOne(ctx, config, noticeFile.path, noticeFile.content, own);
  const conflicts = refuseConflicts(config, [...managed.values(), ...own.values()], options.force);

  await writePlanned(ctx, config, [...managed.values(), ...own.values()]);
  const entry = ejectedEntry(registry, index, item, linked, noticeFile);
  await writeSnapshot(ctx.cwd, entry, item);

  for (const file of managed.values()) config.installed[file.path] = file.hash;
  for (const path of own.keys()) delete config.installed[path];
  config.items = [
    ...config.items.filter((installed) => installed !== id),
    ...linked.map((dependency) => dependency.slug),
  ];
  config.ejected = { ...ejected, [id]: entry };
  await writeConfig(ctx.cwd, config);

  await installMissing(
    ctx,
    [...item.dependencies, ...linked.flatMap((dependency) => dependency.dependencies)],
    options.install,
  );

  const dir = posix.join(config.componentsDir, posix.dirname(noticeFile.path));
  ctx.out(`\n${bold('Ejected')} ${id} from ${entry.package} ${entry.version} into ${dir}: the copy is yours to edit.`);
  ctx.out(`Origin kept in ${entry.snapshot}; commit it with nothing.json.`);
  ctx.out(`Still linked to nothing: ${entry.linked.length > 0 ? entry.linked.join(', ') : 'none'}.`);
  const tests = Object.keys(entry.tests);
  ctx.out(
    tests.length > 0
      ? `Contract tests: ${tests.map((path) => posix.join(config.componentsDir, path)).join(', ')}.`
      : dim(`The registry publishes no contract tests for ${id} ${entry.version}.`),
  );
  if (entry.license === null) ctx.out(yellow(`No licence published for ${entry.package}: check its terms.`));
  ctx.out(dim(`Next: \`nothing diff ${id}\` shows your edits, \`nothing update ${id}\` proposes upstream changes.`));
  if (conflicts.length > 0) ctx.out(yellow(`${conflicts.length} local file(s) were overwritten (--force).`));
}
