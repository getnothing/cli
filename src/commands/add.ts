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

export interface AddOptions {
  force: boolean;
  install: boolean;
}

/** Validates user input ids against the index, with a suggestion for typos. */
async function validateIds(registry: Registry, ids: string[]): Promise<string[]> {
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

interface PlannedFile {
  path: string;
  content: string;
  hash: string;
  action: WriteAction;
}

export async function add(ctx: Context, registry: Registry, ids: string[], options: AddOptions): Promise<void> {
  if (ids.length === 0) throw new CliError('Usage: nothing add <component...>');
  const config = await readConfig(ctx.cwd);
  const requested = await validateIds(registry, ids);
  const items = await resolveClosure(requested, (id) => registry.item(id));

  const planned = new Map<string, PlannedFile>();
  for (const item of items) {
    for (const file of item.files) {
      if (planned.has(file.path)) continue;
      const hash = sha256(file.content);
      const current = await readIfExists(join(ctx.cwd, config.componentsDir, file.path));
      const action = planFile(current === null ? null : sha256(current), config.installed[file.path], hash);
      planned.set(file.path, { path: file.path, content: file.content, hash, action });
    }
  }

  const conflicts = [...planned.values()].filter((file) => file.action === 'conflict');
  if (conflicts.length > 0 && !options.force) {
    const list = conflicts.map((file) => `  ${join(config.componentsDir, file.path)}`).join('\n');
    throw new CliError(
      `Refusing to overwrite files with local changes (nothing was written):\n${list}\n` +
        'Run `nothing diff --patch` to review them, or pass --force to overwrite.',
    );
  }

  const counts = { create: 0, update: 0, unchanged: 0, overwritten: 0 };
  for (const file of planned.values()) {
    const shown = join(config.componentsDir, file.path);
    if (file.action === 'unchanged') {
      counts.unchanged++;
      ctx.out(`${dim('unchanged')}  ${shown}`);
    } else {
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
    config.installed[file.path] = file.hash;
  }
  config.items = [...config.items, ...items.map((item) => item.slug)];
  await writeConfig(ctx.cwd, config);

  const wanted = [...new Set(items.flatMap((item) => item.dependencies))];
  const info = await detectProject(ctx.cwd);
  const missing = wanted.filter((name) => !info.dependencies.includes(name));
  if (missing.length > 0) {
    if (options.install) {
      ctx.out(`\nInstalling ${missing.join(', ')} with ${info.packageManager}...`);
      const status = installPackages(info.packageManager, missing, ctx.cwd);
      if (status !== 0)
        throw new CliError(`${info.packageManager} failed (exit ${status}). Install ${missing.join(' ')} yourself.`);
    } else {
      ctx.out(`\nInstall these packages yourself: ${missing.join(' ')}`);
    }
  }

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
