import { join } from 'node:path';

import { resolveClosure } from '../closure.ts';
import { CliError, readConfig, readIfExists, writeConfig, writeFileEnsuringDir } from '../config.ts';
import { detectProject } from '../detect.ts';
import { sha256 } from '../hash.ts';
import { bold, dim, green, red, yellow } from '../io.ts';
import type { Context } from '../io.ts';
import { planFile } from '../plan.ts';
import type { WriteAction } from '../plan.ts';
import { installPackages } from '../pm.ts';
import { searchComponents } from '../search.ts';
import type { Registry } from '../source.ts';
import type { NothingConfig, RegistryItem } from '../types.ts';

export interface AddOptions {
  force: boolean;
  install: boolean;
}

/** Validates user input ids against the index, with a suggestion for typos. */
export async function validateIds(registry: Registry, ids: string[]): Promise<string[]> {
  const index = await registry.index();
  const known = new Set(index.components.map((component) => component.slug));
  const primitives = new Set(index.primitives);
  const normalised: string[] = [];
  for (const raw of ids) {
    const id = raw.trim().toLowerCase();
    if (known.has(id) || id.startsWith('util:') || (id.startsWith('primitive:') && primitives.has(id.slice(10)))) {
      normalised.push(id);
    } else {
      const guesses = searchComponents(index, id)
        .slice(0, 3)
        .map((component) => component.slug);
      throw new CliError(
        `Unknown component "${raw}".${guesses.length > 0 ? ` Did you mean: ${guesses.join(', ')}?` : ''} Run \`nothing list\` to see them all.`,
      );
    }
  }
  return normalised;
}

export interface PlannedFile {
  path: string;
  content: string;
  hash: string;
  action: WriteAction;
}

/** Plans the files of `items` (first owner of a path wins) against the disk and the hashes recorded in `nothing.json`. */
export async function planItems(
  ctx: Context,
  config: NothingConfig,
  items: RegistryItem[],
  planned = new Map<string, PlannedFile>(),
): Promise<Map<string, PlannedFile>> {
  for (const item of items) {
    for (const file of item.files) await planOne(ctx, config, file.path, file.content, planned);
  }
  return planned;
}

/** Plans one file. A file the CLI did not record is a conflict unless it already has the wanted content. */
export async function planOne(
  ctx: Context,
  config: NothingConfig,
  path: string,
  content: string,
  planned: Map<string, PlannedFile>,
): Promise<void> {
  if (planned.has(path)) return;
  const hash = sha256(content);
  const current = await readIfExists(join(ctx.cwd, config.componentsDir, path));
  const action = planFile(current === null ? null : sha256(current), config.installed[path], hash);
  planned.set(path, { path, content, hash, action });
}

/** Throws, before anything is written, when a planned file would overwrite local changes and `force` is off. */
export function refuseConflicts(config: NothingConfig, planned: Iterable<PlannedFile>, force: boolean): PlannedFile[] {
  const conflicts = [...planned].filter((file) => file.action === 'conflict');
  if (conflicts.length > 0 && !force) {
    const list = conflicts.map((file) => `  ${join(config.componentsDir, file.path)}`).join('\n');
    throw new CliError(
      `Refusing to overwrite files with local changes (nothing was written):\n${list}\n` +
        'Run `nothing diff --patch` to review them, or pass --force to overwrite.',
    );
  }
  return conflicts;
}

export interface WriteCounts {
  create: number;
  update: number;
  unchanged: number;
  overwritten: number;
}

/** Writes planned files and prints one line each. Hashes are not recorded: the caller decides where they go. */
export async function writePlanned(
  ctx: Context,
  config: NothingConfig,
  planned: Iterable<PlannedFile>,
): Promise<WriteCounts> {
  const counts: WriteCounts = { create: 0, update: 0, unchanged: 0, overwritten: 0 };
  for (const file of planned) {
    const shown = join(config.componentsDir, file.path);
    if (file.action === 'unchanged') {
      counts.unchanged++;
      ctx.out(`${dim('unchanged')}  ${shown}`);
      continue;
    }
    await writeFileEnsuringDir(join(ctx.cwd, config.componentsDir, file.path), file.content);
    if (file.action === 'create') {
      counts.create++;
      ctx.out(`${green('created')}    ${shown}`);
    } else if (file.action === 'update') {
      counts.update++;
      ctx.out(`${green('updated')}    ${shown}`);
    } else {
      counts.overwritten++;
      ctx.out(`${yellow('overwrote')}  ${shown}`);
    }
  }
  return counts;
}

/** Installs the npm packages the project does not declare yet, or lists them when `install` is off. */
export async function installMissing(ctx: Context, wanted: string[], install: boolean): Promise<void> {
  const info = await detectProject(ctx.cwd);
  const missing = [...new Set(wanted)].filter((name) => !info.dependencies.includes(name));
  if (missing.length === 0) return;
  if (install) {
    ctx.out(`\nInstalling ${missing.join(', ')} with ${info.packageManager}...`);
    const status = installPackages(info.packageManager, missing, ctx.cwd);
    if (status !== 0)
      throw new CliError(`${info.packageManager} failed (exit ${status}). Install ${missing.join(' ')} yourself.`);
  } else {
    ctx.out(`\nInstall these packages yourself: ${missing.join(' ')}`);
  }
}

export async function add(ctx: Context, registry: Registry, ids: string[], options: AddOptions): Promise<void> {
  if (ids.length === 0) throw new CliError('Usage: nothing add <component...>');
  const config = await readConfig(ctx.cwd);
  const requested = await validateIds(registry, ids);
  const ejected = config.ejected ?? {};
  for (const id of requested) {
    if (id in ejected) {
      throw new CliError(
        `"${id}" is ejected: its files are yours and \`nothing add\` never writes them. Run \`nothing update ${id}\` to see the upstream changes.`,
      );
    }
  }
  const closure = await resolveClosure(requested, (id) => registry.item(id));
  const items = closure.filter((item) => !(item.slug in ejected));
  for (const item of closure) {
    if (item.slug in ejected) ctx.out(`${dim('kept')}       ${item.slug} ${dim('(ejected: yours)')}`);
  }

  const planned = await planItems(ctx, config, items);
  const conflicts = refuseConflicts(config, planned.values(), options.force);
  const counts = await writePlanned(ctx, config, planned.values());
  for (const file of planned.values()) config.installed[file.path] = file.hash;
  config.items = [...config.items, ...items.map((item) => item.slug)];
  await writeConfig(ctx.cwd, config);

  await installMissing(
    ctx,
    items.flatMap((item) => item.dependencies),
    options.install,
  );

  const styles = [...planned.keys()].filter((path) => path.endsWith('.css'));
  ctx.out(
    `\n${bold('Done')}: ${counts.create} created, ${counts.update} updated, ${counts.overwritten} overwritten, ${counts.unchanged} unchanged.`,
  );
  if (styles.length > 0) {
    ctx.out(
      `Component styles are in ${config.componentsDir}; ${dim('`@getnothing/ui/styles.css` already covers them if you import it.')}`,
    );
  }
  if (conflicts.length > 0) ctx.out(red(`${conflicts.length} local file(s) were overwritten (--force).`));
}
