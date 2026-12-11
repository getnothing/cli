import { existsSync } from 'node:fs';
import { isAbsolute, join, relative } from 'node:path';

import { CliError, readConfig, writeConfig, writeFileEnsuringDir, configPath } from '../config.ts';
import { bold, dim } from '../io.ts';
import type { Context } from '../io.ts';
import type { Registry } from '../source.ts';

export interface ThemeOptions {
  out?: string | undefined;
}

export async function themeApply(ctx: Context, registry: Registry, name: string | undefined, options: ThemeOptions) {
  if (!name) throw new CliError('Usage: nothing theme apply <name>');
  const index = await registry.index();
  if (!index.themes.includes(name)) {
    throw new CliError(`Unknown theme "${name}". Available: ${index.themes.join(', ')}.`);
  }
  const css = await registry.themeCss(name);
  const target =
    options.out ?? (existsSync(join(ctx.cwd, 'src')) ? 'src/styles/nothing-theme.css' : 'styles/nothing-theme.css');
  const file = isAbsolute(target) ? target : join(ctx.cwd, target);
  await writeFileEnsuringDir(file, css);

  if (existsSync(configPath(ctx.cwd))) {
    const config = await readConfig(ctx.cwd);
    config.theme = name;
    await writeConfig(ctx.cwd, config);
  }

  const shown = relative(ctx.cwd, file).replaceAll('\\', '/');
  ctx.out(`${bold('Theme')} ${name} written to ${shown}`);
  ctx.out('');
  ctx.out('Import it once, after the nothing ui styles:');
  ctx.out(dim(`  import '@getnothing/ui/styles.css';`));
  const fromSrc = relative(join(ctx.cwd, 'src'), file).replaceAll('\\', '/');
  const specifier = fromSrc.startsWith('..') ? `./${shown}` : `./${fromSrc}`;
  ctx.out(dim(`  import '${specifier}';`));
  ctx.out('');
  ctx.out(`Then select it on the root element: <html data-nt-theme="${name}">`);
}
