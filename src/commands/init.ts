import { existsSync } from 'node:fs';
import { posix } from 'node:path';

import { CONFIG_FILE, CONFIG_SCHEMA, CliError, configPath, writeConfig } from '../config.ts';
import { detectProject } from '../detect.ts';
import type { ProjectInfo } from '../detect.ts';
import { bold, dim, yellow } from '../io.ts';
import type { Context } from '../io.ts';
import { DEFAULT_REGISTRY } from '../source.ts';
import type { NothingConfig } from '../types.ts';

export interface InitOptions {
  registry?: string | undefined;
  yes: boolean;
  force: boolean;
}

export function buildAliases(info: ProjectInfo, componentsDir: string): Record<string, string> {
  const dir = componentsDir.replace(/^\.\//, '').replace(/\/$/, '');
  const stylesDir = info.srcDir ? 'src/styles' : 'styles';
  const toAlias = (path: string): string => {
    if (info.alias && info.alias.dir !== '' && path.startsWith(`${info.alias.dir}/`)) {
      return `${info.alias.prefix}${path.slice(info.alias.dir.length + 1)}`;
    }
    if (info.alias && info.alias.dir === '') return `${info.alias.prefix}${path}`;
    return `./${path}`;
  };
  return { components: toAlias(dir), styles: toAlias(stylesDir) };
}

export async function init(ctx: Context, options: InitOptions): Promise<void> {
  const info = await detectProject(ctx.cwd);
  if (!info.hasPackageJson) throw new CliError(`No package.json in ${ctx.cwd}. Run \`nothing init\` inside a project.`);
  if (existsSync(configPath(ctx.cwd)) && !options.force) {
    throw new CliError(`${CONFIG_FILE} already exists. Pass --force to overwrite it.`);
  }

  let componentsDir = info.srcDir ? 'src/components/ui' : 'components/ui';
  let theme = 'neutral';
  if (ctx.interactive && !options.yes) {
    componentsDir = await ctx.ask('Where should components go?', componentsDir);
    theme = await ctx.ask('Which theme?', theme);
  }
  componentsDir = posix.normalize(componentsDir.replaceAll('\\', '/')).replace(/\/$/, '');
  if (componentsDir.startsWith('..') || posix.isAbsolute(componentsDir)) {
    throw new CliError('componentsDir must be a path inside the project.');
  }

  const config: NothingConfig = {
    $schema: CONFIG_SCHEMA,
    registry: options.registry ?? DEFAULT_REGISTRY,
    componentsDir,
    aliases: buildAliases(info, componentsDir),
    theme,
    installed: {},
    items: [],
  };
  await writeConfig(ctx.cwd, config);

  const yes = (value: boolean, label: string) => `  ${value ? 'yes' : 'no '}  ${label}`;
  ctx.out(`${bold('nothing')} initialised: wrote ${CONFIG_FILE}`);
  ctx.out('');
  ctx.out('Detected');
  ctx.out(yes(info.typescript, 'TypeScript'));
  ctx.out(yes(info.react19, `React 19${info.react ? ` (declared ${info.react})` : ''}`));
  ctx.out(`  ${info.framework === 'unknown' ? 'none' : info.framework}  framework`);
  ctx.out(yes(info.tailwind, 'Tailwind CSS v4'));
  ctx.out(`  ${info.alias ? `${info.alias.prefix}* -> ${info.alias.dir || '.'}` : 'none'}  path alias`);
  ctx.out(`  ${info.packageManager}  package manager`);

  if (!info.react19)
    ctx.out(yellow('\nWarning: nothing ui needs React 19. Add or upgrade `react` and `react-dom` first.'));
  if (!info.typescript)
    ctx.out(yellow('\nWarning: components are shipped as TypeScript (.tsx); your build must handle it.'));

  ctx.out('');
  ctx.out(bold('Next steps'));
  ctx.out(`1. Import the styles once, at the root of your app (your source files are not edited):`);
  ctx.out(dim(`     import '@getnothing/ui/styles.css';`));
  ctx.out(
    `   Install the package for them: ${info.packageManager} ${info.packageManager === 'npm' ? 'install' : 'add'} @getnothing/ui`,
  );
  ctx.out(`2. Apply a theme:  nothing theme apply ${theme}`);
  ctx.out(`3. Add components: nothing add button`);
}
