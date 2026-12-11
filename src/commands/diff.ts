import { join } from 'node:path';

import { CliError, readConfig, readIfExists } from '../config.ts';
import { unifiedDiff } from '../diff.ts';
import { sha256 } from '../hash.ts';
import { bold, dim, green, red, yellow } from '../io.ts';
import type { Context } from '../io.ts';
import { classifyFile } from '../plan.ts';
import type { FileState } from '../plan.ts';
import type { Registry } from '../source.ts';

export interface DiffOptions {
  patch: boolean;
  json: boolean;
}

export interface FileReport {
  item: string;
  path: string;
  state: FileState;
  patch?: string;
}

const LABELS: Record<FileState, string> = {
  'up-to-date': 'up to date',
  modified: 'modified locally',
  upstream: 'changed upstream',
  conflict: 'both changed',
  missing: 'missing',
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
  const targets = ids.length > 0 ? ids.map((id) => id.toLowerCase()) : config.items;
  for (const id of targets) {
    if (!config.items.includes(id)) throw new CliError(`"${id}" is not installed. Run \`nothing add ${id}\`.`);
  }
  if (targets.length === 0) {
    ctx.out('Nothing is installed yet. Run `nothing add <component>`.');
    return [];
  }

  const reports: FileReport[] = [];
  const seen = new Set<string>();
  for (const id of targets) {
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
    ctx.out(`${paint(report.state, LABELS[report.state].padEnd(17))} ${shown}`);
    if (report.patch) ctx.out(`\n${report.patch}`);
  }
  const dirty = reports.filter((report) => report.state !== 'up-to-date');
  ctx.out(
    `\n${bold(String(reports.length))} file(s) checked, ${dirty.length === 0 ? 'all up to date' : `${dirty.length} differ`}.`,
  );
  if (dirty.some((report) => report.state === 'upstream')) {
    ctx.out('Update files that only changed upstream with `nothing add <component>`.');
  }
  return reports;
}
