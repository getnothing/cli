import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import type { Context } from '../src/io.ts';
import { run } from '../src/main.ts';
import type { RegistryItem } from '../src/types.ts';

export async function tempDir(prefix: string): Promise<string> {
  return mkdtemp(join(tmpdir(), `nothing-${prefix}-`));
}

export function item(
  slug: string,
  files: Array<[string, string]>,
  registryDependencies: string[] = [],
  dependencies: string[] = [],
): RegistryItem {
  const colon = slug.indexOf(':');
  const type: RegistryItem['type'] = colon === -1 ? 'component' : (slug.slice(0, colon) as RegistryItem['type']);
  const name = colon === -1 ? slug : slug.slice(colon + 1);
  return {
    type,
    slug,
    name,
    version: '1.0.0',
    files: files.map(([path, content]) => ({ path, type: type, content })),
    registryDependencies,
    dependencies,
  };
}

export function fixtureItems(buttonSource = 'export const Button = 1;\n'): RegistryItem[] {
  return [
    item('util:cx', [['utils/cx.ts', 'export const cx = () => "";\n']]),
    item('primitive:slot', [['primitives/slot/slot.tsx', "import { cx } from '../../utils/cx.ts';\n"]], ['util:cx']),
    item(
      'button',
      [
        ['components/button/button.tsx', buttonSource],
        ['components/button/button.css', '.nt-button {}\n'],
      ],
      ['primitive:slot', 'util:cx'],
      ['@floating-ui/dom'],
    ),
  ];
}

/** Writes a small registry (the `r/` layout) into `dir`. */
export async function writeRegistry(dir: string, items: RegistryItem[], themes = ['neutral']): Promise<void> {
  const write = async (path: string, content: string) => {
    await mkdir(dirname(join(dir, path)), { recursive: true });
    await writeFile(join(dir, path), content);
  };
  const components = items
    .filter((entry) => entry.type === 'component')
    .map((entry) => ({
      slug: entry.slug,
      name: entry.name,
      category: 'foundations',
      status: 'stable',
      since: '0.1.0',
      description: `The ${entry.name} component.`,
    }));
  const primitives = items.filter((entry) => entry.type === 'primitive').map((entry) => entry.name);
  await write(
    'r/index.json',
    JSON.stringify({ name: '@getnothing/ui', version: '1.0.0', homepage: '', components, themes, primitives }),
  );
  for (const entry of items) await write(`r/${entry.slug.replace(':', '-')}.json`, JSON.stringify(entry));
  for (const theme of themes) await write(`r/themes/${theme}.css`, `[data-nt-theme='${theme}'] {}\n`);
}

export interface Captured {
  code: number;
  out: string;
  err: string;
}

/** Runs the CLI in-process and captures what it prints. */
export async function cli(cwd: string, args: string[]): Promise<Captured> {
  let out = '';
  let err = '';
  const code = await run(['--cwd', cwd, ...args], (dir): Context => ({
    cwd: dir,
    out: (text) => void (out += `${text}\n`),
    err: (text) => void (err += `${text}\n`),
    interactive: false,
    ask: (_question, fallback) => Promise.resolve(fallback),
  }));
  return { code, out, err };
}

export async function writeProject(dir: string, files: Record<string, string>): Promise<void> {
  for (const [path, content] of Object.entries(files)) {
    await mkdir(dirname(join(dir, path)), { recursive: true });
    await writeFile(join(dir, path), content);
  }
}
