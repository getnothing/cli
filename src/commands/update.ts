import { rm } from 'node:fs/promises';
import { isAbsolute, join, posix, relative } from 'node:path';

import { CliError, readConfig, readIfExists, writeConfig, writeFileEnsuringDir } from '../config.ts';
import { unifiedDiff } from '../diff.ts';
import { planUpdateFile } from '../eject.ts';
import type { UpdateAction } from '../eject.ts';
import { sha256 } from '../hash.ts';
import { bold, dim, green, red, yellow } from '../io.ts';
import type { Context } from '../io.ts';
import { isSnapshotPath, originFiles } from '../origin.ts';
import type { Registry } from '../source.ts';
import type { EjectedEntry, NothingConfig, RegistryIndex, RegistryItem } from '../types.ts';
import { installMissing, planItems, refuseConflicts, writePlanned } from './add.ts';
import { originOf } from './diff.ts';
import { ejectedEntry, linkedItems, notice, writeSnapshot } from './eject.ts';

export interface UpdateOptions {
  /** Apply the upstream changes to unedited files and record the new origin. */
  write: boolean;
  /** Record the new origin without touching the files: the changes were merged by hand. */
  accept: boolean;
  install: boolean;
  /** Write the proposed patch to this file. */
  out?: string | undefined;
  json: boolean;
}

export interface UpdateFile {
  path: string;
  action: UpdateAction;
  /** Content the registry serves now, or null when upstream dropped the file. */
  upstream: string | null;
}

export interface UpdateProposal {
  item: string;
  package: string;
  from: string;
  to: string;
  files: UpdateFile[];
  /** Unified diff from the origin to the version the registry serves, with project-relative paths. */
  patch: string;
}

const LABELS: Record<UpdateAction, string> = {
  same: 'no upstream change',
  apply: 'changed upstream',
  create: 'new upstream',
  remove: 'removed upstream',
  conflict: 'both changed',
};

function paint(action: UpdateAction, text: string): string {
  if (action === 'same') return dim(text);
  if (action === 'conflict') return red(text);
  return green(text);
}

/** What updating one ejected item to the version the registry serves would change. Reads only. */
export async function proposeUpdate(
  ctx: Context,
  registry: Registry,
  config: NothingConfig,
  id: string,
  entry: EjectedEntry,
): Promise<{ proposal: UpdateProposal; latest: RegistryItem }> {
  const origin = new Map(
    originFiles(await originOf(ctx, registry, id, entry)).map((file) => [file.path, file.content]),
  );
  const latest = await registry.item(id);
  const upstream = new Map(originFiles(latest).map((file) => [file.path, file.content]));
  const files: UpdateFile[] = [];
  const patches: string[] = [];
  for (const path of [...new Set([...origin.keys(), ...upstream.keys()])]) {
    const before = origin.get(path);
    const after = upstream.get(path);
    const current = await readIfExists(join(ctx.cwd, config.componentsDir, path));
    const hash = (text: string | undefined) => (text === undefined ? undefined : sha256(text));
    files.push({
      path,
      action: planUpdateFile(current === null ? null : sha256(current), hash(before), hash(after)),
      upstream: after ?? null,
    });
    if (before !== after) {
      const shown = posix.join(config.componentsDir, path);
      patches.push(
        unifiedDiff(
          before ?? '',
          after ?? '',
          before === undefined ? '/dev/null' : `a/${shown}`,
          after === undefined ? '/dev/null' : `b/${shown}`,
        ),
      );
    }
  }
  return {
    proposal: {
      item: id,
      package: entry.package,
      from: entry.version,
      to: latest.version,
      files,
      patch: patches.join(''),
    },
    latest,
  };
}

/** Records `latest` as the origin of `id`: new snapshot, hashes, notice, and the linked items it needs installed. */
async function recordOrigin(
  ctx: Context,
  registry: Registry,
  index: RegistryIndex,
  config: NothingConfig,
  id: string,
  latest: RegistryItem,
): Promise<{ entry: EjectedEntry; linked: RegistryItem[] }> {
  const previous = config.ejected?.[id];
  const linked = await linkedItems(registry, latest, config);
  const noticeFile = notice(index, latest, linked);
  const entry = ejectedEntry(registry, index, latest, linked, noticeFile);
  // The notice follows the origin, unless it was edited since nothing wrote it: then it is the user's.
  const noticeTarget = join(ctx.cwd, config.componentsDir, noticeFile.path);
  const current = await readIfExists(noticeTarget);
  const unedited =
    previous?.notice === noticeFile.path && previous.noticeHash === (current === null ? null : sha256(current));
  if (current === null || unedited) {
    await writeFileEnsuringDir(noticeTarget, noticeFile.content);
  } else if (current !== noticeFile.content) {
    ctx.out(
      yellow(
        `${posix.join(config.componentsDir, noticeFile.path)} was edited: kept as it is. It still names ` +
          `${previous?.version ?? 'the old origin'}; update its origin and licence to ${entry.package} ${entry.version} by hand.`,
      ),
    );
  }
  await writeSnapshot(ctx.cwd, entry, latest);
  // Only a snapshot nothing wrote is removed: readOrigin refused any recorded path outside .nothing/origin/.
  if (previous && previous.snapshot !== entry.snapshot && isSnapshotPath(previous.snapshot)) {
    await rm(join(ctx.cwd, previous.snapshot), { force: true });
  }
  config.ejected = { ...config.ejected, [id]: entry };
  return { entry, linked };
}

/** Proposes, as a diff, the upstream changes of ejected items since their origin; writes only when asked to. */
export async function update(ctx: Context, registry: Registry, ids: string[], options: UpdateOptions): Promise<void> {
  if (options.write && options.accept) throw new CliError('Pass --write or --accept, not both.');
  const config = await readConfig(ctx.cwd);
  const ejected = config.ejected ?? {};
  const targets = ids.length > 0 ? ids.map((id) => id.toLowerCase()) : Object.keys(ejected);
  if (targets.length === 0) {
    ctx.out(
      'Nothing is ejected. `nothing update` proposes upstream changes of components extracted with `nothing eject`.',
    );
    return;
  }
  const entries = targets.map((id): [string, EjectedEntry] => {
    const entry = ejected[id];
    if (!entry) {
      throw new CliError(`"${id}" is not ejected. Installed components are updated with \`nothing add ${id}\`.`);
    }
    return [id, entry];
  });

  // With --json, stdout holds the JSON only: every other message goes to stderr.
  const log: Context = options.json ? { ...ctx, out: (text) => ctx.err(text) } : ctx;
  const proposals: Array<{ proposal: UpdateProposal; latest: RegistryItem }> = [];
  for (const [id, entry] of entries) proposals.push(await proposeUpdate(ctx, registry, config, id, entry));
  const pending = proposals.filter(({ proposal }) => proposal.patch !== '' || proposal.from !== proposal.to);

  if (options.json) {
    ctx.out(
      JSON.stringify(
        proposals.map(({ proposal }) => proposal),
        null,
        2,
      ),
    );
  } else {
    for (const { proposal } of proposals) {
      if (!pending.some((entry) => entry.proposal === proposal)) {
        ctx.out(`${bold(proposal.item)}: up to date with ${proposal.package} ${proposal.to}.`);
        continue;
      }
      ctx.out(`${bold(proposal.item)}: ${proposal.package} ${proposal.from} -> ${proposal.to}`);
      for (const file of proposal.files) {
        ctx.out(
          `  ${paint(file.action, LABELS[file.action].padEnd(18))} ${posix.join(config.componentsDir, file.path)}`,
        );
      }
      if (proposal.patch !== '' && !options.out) ctx.out(`\n${proposal.patch}`);
    }
  }
  if (pending.length === 0) return;

  const patch = pending.map(({ proposal }) => proposal.patch).join('');
  if (options.out) {
    const file = isAbsolute(options.out) ? options.out : join(ctx.cwd, options.out);
    await writeFileEnsuringDir(file, patch);
    log.out(`\nPatch written to ${relative(ctx.cwd, file).replaceAll('\\', '/')}.`);
  }

  const conflicts = pending.flatMap(({ proposal }) =>
    proposal.files
      .filter((file) => file.action === 'conflict')
      .map((file) => posix.join(config.componentsDir, file.path)),
  );
  const names = pending.map(({ proposal }) => proposal.item).join(' ');
  if (!options.write && !options.accept) {
    if (options.json) return;
    log.out(dim('\nNothing was written.'));
    if (conflicts.length === 0) {
      log.out(`Apply it with \`nothing update ${names} --write\`.`);
    } else {
      log.out(
        `${yellow(`${conflicts.length} file(s) changed on both sides.`)} Save the patch with \`--out <file>\`, apply it ` +
          `with \`git apply <file>\` (or \`patch -p1 < <file>\`) and resolve what does not apply, then record the new ` +
          `origin with \`nothing update ${names} --accept\`.`,
      );
    }
    return;
  }

  if (options.write && conflicts.length > 0) {
    throw new CliError(
      `Refusing to update files you edited that also changed upstream (nothing was written):\n` +
        `${conflicts.map((path) => `  ${path}`).join('\n')}\n` +
        `Save the patch with \`nothing update ${names} --out <file>\`, apply it by hand, then run \`nothing update ${names} --accept\`.`,
    );
  }

  // Linked items the new versions need are planned and checked before anything is written.
  const index = await registry.index();
  const linked = new Map<string, RegistryItem>();
  for (const { latest } of pending) {
    for (const item of await linkedItems(registry, latest, config)) linked.set(item.slug, item);
  }
  const managed = await planItems(log, config, [...linked.values()]);
  refuseConflicts(config, managed.values(), false);

  if (options.accept) {
    // Files still equal to the old origin where upstream changed: the patch was not applied to them.
    const untaken = pending.flatMap(({ proposal }) =>
      proposal.files
        .filter((file) => file.action === 'apply' || file.action === 'create' || file.action === 'remove')
        .map((file) => posix.join(config.componentsDir, file.path)),
    );
    if (untaken.length > 0) {
      log.out(
        yellow(
          `${untaken.length} file(s) do not have the upstream changes yet; \`nothing diff\` will show them as your edits:\n` +
            untaken.map((path) => `  ${path}`).join('\n'),
        ),
      );
    }
  }

  if (options.write) {
    for (const { proposal } of pending) {
      for (const file of proposal.files) {
        const target = join(ctx.cwd, config.componentsDir, file.path);
        if ((file.action === 'apply' || file.action === 'create') && file.upstream !== null) {
          await writeFileEnsuringDir(target, file.upstream);
          log.out(
            `${green(file.action === 'create' ? 'created' : 'updated')}    ${posix.join(config.componentsDir, file.path)}`,
          );
        } else if (file.action === 'remove') {
          await rm(target, { force: true });
          log.out(`${yellow('removed')}    ${posix.join(config.componentsDir, file.path)}`);
        }
      }
    }
  }
  await writePlanned(log, config, managed.values());
  for (const file of managed.values()) config.installed[file.path] = file.hash;
  config.items = [...config.items, ...linked.keys()];

  const npm: string[] = [];
  for (const { proposal, latest } of pending) {
    const { entry } = await recordOrigin(log, registry, index, config, proposal.item, latest);
    npm.push(...entry.dependencies);
    log.out(`${bold(proposal.item)}: origin is now ${entry.package} ${entry.version} (${entry.snapshot}).`);
  }
  await writeConfig(ctx.cwd, config);
  await installMissing(log, [...npm, ...[...linked.values()].flatMap((item) => item.dependencies)], options.install);
}
