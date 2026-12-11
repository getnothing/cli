import { join } from 'node:path';

import { CliError, readConfig, readIfExists } from '../config.ts';
import { unifiedDiff } from '../diff.ts';
import { classifyEjected } from '../eject.ts';
import { sha256 } from '../hash.ts';
import { bold, dim, green, red, yellow } from '../io.ts';
import type { Context } from '../io.ts';
import { OriginUnavailableError, originFiles, readOrigin, recordedHashes } from '../origin.ts';
import { classifyFile } from '../plan.ts';
import type { FileState } from '../plan.ts';
import type { Registry } from '../source.ts';
import type { EjectedEntry, NothingConfig, RegistryItem } from '../types.ts';

export interface DiffOptions {
  patch: boolean;
  json: boolean;
}

export interface FileReport {
  item: string;
  path: string;
  state: FileState;
  patch?: string;
  /** Set for ejected items: the state is against this origin, not against the registry. */
  ejected?: { package: string; version: string; upstream: string | null };
}

/** Converts a missing or altered origin into a user-facing error. */
export async function originOf(
  ctx: Context,
  registry: Registry,
  id: string,
  entry: EjectedEntry,
): Promise<RegistryItem> {
  try {
    return await readOrigin(ctx.cwd, id, entry, registry);
  } catch (error) {
    if (error instanceof OriginUnavailableError) throw new CliError(error.message);
    throw error;
  }
}

async function upstreamVersion(registry: Registry, id: string): Promise<string | null> {
  try {
    return (await registry.item(id)).version;
  } catch {
    return null;
  }
}

/** Compares an ejected copy with the origin recorded at eject time. Upstream changes are left to `nothing update`. */
async function diffEjected(
  ctx: Context,
  registry: Registry,
  config: NothingConfig,
  id: string,
  entry: EjectedEntry,
  patch: boolean,
): Promise<FileReport[]> {
  const upstream = await upstreamVersion(registry, id);
  let origin: Map<string, string> | undefined;
  const reports: FileReport[] = [];
  for (const [path, hash] of Object.entries(recordedHashes(entry))) {
    const current = await readIfExists(join(ctx.cwd, config.componentsDir, path));
    const state = classifyEjected(current === null ? null : sha256(current), hash);
    const report: FileReport = {
      item: id,
      path,
      state,
      ejected: { package: entry.package, version: entry.version, upstream },
    };
    if (patch && state !== 'up-to-date') {
      origin ??= new Map(
        originFiles(await originOf(ctx, registry, id, entry)).map((file) => [file.path, file.content]),
      );
      const shown = join(config.componentsDir, path);
      report.patch = unifiedDiff(
        origin.get(path) ?? '',
        current ?? '',
        `a/${shown} (origin ${entry.package} ${entry.version})`,
        `b/${shown} (local)`,
      );
    }
    reports.push(report);
  }
  return reports;
}

const LABELS: Record<FileState, string> = {
  'up-to-date': 'up to date',
  modified: 'modified locally',
  upstream: 'changed upstream',
  conflict: 'both changed',
  missing: 'missing',
};

const EJECTED_LABELS: Partial<Record<FileState, string>> = {
  'up-to-date': 'ejected, unedited',
  modified: 'ejected, edited',
};

function paint(state: FileState, text: string): string {
  if (state === 'up-to-date') return dim(text);
  if (state === 'upstream') return green(text);
  if (state === 'conflict' || state === 'missing') return red(text);
  return yellow(text);
}

/** Compares installed files with the registry. With no ids, every installed item is checked. */
export async function diff(
  ctx: Context,
  registry: Registry,
  ids: string[],
  options: DiffOptions,
): Promise<FileReport[]> {
  const config = await readConfig(ctx.cwd);
  const ejected = config.ejected ?? {};
  const targets = ids.length > 0 ? ids.map((id) => id.toLowerCase()) : [...config.items, ...Object.keys(ejected)];
  for (const id of targets) {
    if (!config.items.includes(id) && !(id in ejected)) {
      throw new CliError(`"${id}" is not installed. Run \`nothing add ${id}\`.`);
    }
  }
  if (targets.length === 0) {
    ctx.out('Nothing is installed yet. Run `nothing add <component>`.');
    return [];
  }

  const reports: FileReport[] = [];
  const seen = new Set<string>();
  for (const id of targets) {
    const entry = ejected[id];
    if (entry) {
      reports.push(...(await diffEjected(ctx, registry, config, id, entry, options.patch)));
      continue;
    }
    const item = await registry.item(id);
    for (const file of item.files) {
      if (seen.has(file.path)) continue;
      seen.add(file.path);
      const current = await readIfExists(join(ctx.cwd, config.componentsDir, file.path));
      const state = classifyFile(
        current === null ? null : sha256(current),
        config.installed[file.path],
        sha256(file.content),
      );
      const report: FileReport = { item: id, path: file.path, state };
      if (options.patch && (state === 'modified' || state === 'upstream' || state === 'conflict')) {
        const shown = join(config.componentsDir, file.path);
        report.patch = unifiedDiff(current ?? '', file.content, `a/${shown} (local)`, `b/${shown} (registry)`);
      }
      reports.push(report);
    }
  }

  if (options.json) {
    ctx.out(JSON.stringify(reports, null, 2));
    return reports;
  }
  for (const report of reports) {
    const shown = join(config.componentsDir, report.path);
    const label = (report.ejected && EJECTED_LABELS[report.state]) || LABELS[report.state];
    ctx.out(`${paint(report.state, label.padEnd(17))} ${shown}`);
    if (report.patch) ctx.out(`\n${report.patch}`);
  }
  const dirty = reports.filter((report) => report.state !== 'up-to-date');
  ctx.out(
    `\n${bold(String(reports.length))} file(s) checked, ${dirty.length === 0 ? 'all up to date' : `${dirty.length} differ`}.`,
  );
  if (dirty.some((report) => report.state === 'upstream')) {
    ctx.out('Update files that only changed upstream with `nothing add <component>`.');
  }
  for (const id of targets) {
    const entry = ejected[id];
    const upstream = reports.find((report) => report.item === id)?.ejected?.upstream;
    if (entry && upstream && upstream !== entry.version) {
      ctx.out(
        `${id} is ejected from ${entry.package} ${entry.version}; the registry serves ${upstream}: ` +
          `\`nothing update ${id}\` proposes the changes.`,
      );
    }
  }
  return reports;
}
