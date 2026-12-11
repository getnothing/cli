import { readFileSync } from 'node:fs';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { add } from './commands/add.ts';
import { diff } from './commands/diff.ts';
import { eject } from './commands/eject.ts';
import { init } from './commands/init.ts';
import { list } from './commands/list.ts';
import { themeApply } from './commands/theme.ts';
import { update } from './commands/update.ts';
import { CONFIG_FILE, CliError, configPath } from './config.ts';
import { createContext } from './io.ts';
import type { Context } from './io.ts';
import { DEFAULT_REGISTRY, Registry, createSource } from './source.ts';

export function readVersion(): string {
  const file = new URL('../package.json', import.meta.url);
  return (JSON.parse(readFileSync(file, 'utf8')) as { version: string }).version;
}

export const HELP = `nothing - add nothing ui components to your project as source

Usage
  nothing <command> [options]

Commands
  init                      Detect the project and write ${CONFIG_FILE}
  add <component...>        Copy components (and what they need) into your project
  diff [component...]       Show local edits and upstream changes of installed files
  eject <component>         Copy a component's source into your project for good, recording its origin
  update [component...]     Propose upstream changes of ejected components as a diff
  list                      List the components of the registry
  search <query>            Search the components
  theme apply <name>        Write a theme stylesheet and tell how to enable it

Options
  --registry <url|path>     Registry location (default ${DEFAULT_REGISTRY})
  --cwd <dir>               Run as if started in <dir>
  -y, --yes                 init: accept the defaults, ask nothing
  --force                   init/add/eject: overwrite ${CONFIG_FILE} / locally modified files
  --no-install              add/eject/update: do not install npm dependencies
  --patch                   diff: print a unified diff of each changed file
  --write                   update: apply upstream changes to unedited files, record the new origin
  --accept                  update: record the new origin after merging the patch by hand
  --out <path>              theme apply: where to write the stylesheet; update: where to write the patch
  --json                    list/search/diff/update: machine-readable output
  -h, --help                Show this help
  -v, --version             Show the version

Examples
  nothing init --yes
  nothing add button dialog
  nothing diff --patch
  nothing eject dialog
  nothing update dialog --out dialog.patch
  nothing theme apply editorial
  nothing --registry ../ui/registry/dist/public list
`;

const options = {
  registry: { type: 'string' },
  cwd: { type: 'string' },
  yes: { type: 'boolean', short: 'y' },
  force: { type: 'boolean' },
  'no-install': { type: 'boolean' },
  patch: { type: 'boolean' },
  write: { type: 'boolean' },
  accept: { type: 'boolean' },
  out: { type: 'string' },
  json: { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
} as const;

/** Runs the CLI and returns the exit code. `makeContext` lets tests capture the output. */
export async function run(argv: string[], makeContext: (cwd: string) => Context = createContext): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({ args: argv, options, allowPositionals: true, strict: true });
  } catch (error) {
    const ctx = makeContext(process.cwd());
    ctx.err(`${error instanceof Error ? error.message : String(error)}\nRun \`nothing --help\` for usage.`);
    return 2;
  }
  const { values, positionals } = parsed;
  const cwd = resolve(values.cwd ?? process.cwd());
  const ctx = makeContext(cwd);

  if (values.version) {
    ctx.out(readVersion());
    return 0;
  }
  const [command, ...rest] = positionals;
  if (values.help || !command || command === 'help') {
    ctx.out(HELP);
    return values.help || command === 'help' ? 0 : 1;
  }

  try {
    const registryOf = async (): Promise<Registry> => {
      let location = values.registry;
      if (!location && existsSync(configPath(cwd))) {
        try {
          const { readConfig } = await import('./config.ts');
          location = (await readConfig(cwd)).registry;
        } catch {
          // Reading the config again below reports the real problem.
        }
      }
      return new Registry(createSource(location || DEFAULT_REGISTRY, cwd));
    };

    switch (command) {
      case 'init':
        await init(ctx, { registry: values.registry, yes: values.yes ?? false, force: values.force ?? false });
        break;
      case 'add':
        await add(ctx, await registryOf(), rest, { force: values.force ?? false, install: !values['no-install'] });
        break;
      case 'diff':
        await diff(ctx, await registryOf(), rest, { patch: values.patch ?? false, json: values.json ?? false });
        break;
      case 'eject':
        await eject(ctx, await registryOf(), rest, { force: values.force ?? false, install: !values['no-install'] });
        break;
      case 'update':
        await update(ctx, await registryOf(), rest, {
          write: values.write ?? false,
          accept: values.accept ?? false,
          install: !values['no-install'],
          out: values.out,
          json: values.json ?? false,
        });
        break;
      case 'list':
      case 'ls':
        await list(ctx, await registryOf(), null, values.json ?? false);
        break;
      case 'search':
        if (rest.length === 0) throw new CliError('Usage: nothing search <query>');
        await list(ctx, await registryOf(), rest.join(' '), values.json ?? false);
        break;
      case 'theme': {
        const [sub, name] = rest;
        if (sub !== 'apply') throw new CliError('Usage: nothing theme apply <name>');
        await themeApply(ctx, await registryOf(), name, { out: values.out });
        break;
      }
      default:
        throw new CliError(`Unknown command "${command}". Run \`nothing --help\`.`);
    }
    return 0;
  } catch (error) {
    ctx.err(`error: ${error instanceof Error ? error.message : String(error)}`);
    return error instanceof CliError ? 1 : 2;
  }
}
