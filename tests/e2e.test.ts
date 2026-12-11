import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { sha256 } from '../src/hash.ts';
import type { NothingConfig } from '../src/types.ts';
import { cli, fixtureItems, tempDir, writeProject, writeRegistry } from './helpers.ts';

const PACKAGE_JSON = JSON.stringify({
  name: 'app',
  dependencies: { react: '^19.0.0', vite: '^6.0.0', '@floating-ui/dom': '^1.0.0' },
  devDependencies: { typescript: '^5.0.0', tailwindcss: '^4.0.0' },
});

async function project(): Promise<string> {
  const dir = await tempDir('project');
  await writeProject(dir, {
    'package.json': PACKAGE_JSON,
    'pnpm-lock.yaml': '',
    'tsconfig.json': '{ // alias\n "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
    'src/main.tsx': '',
  });
  return dir;
}

async function readConfig(dir: string): Promise<NothingConfig> {
  return JSON.parse(await readFile(join(dir, 'nothing.json'), 'utf8')) as NothingConfig;
}

describe('init + add + diff against a local registry', () => {
  it('runs the whole flow', async () => {
    const registry = await tempDir('registry');
    await writeRegistry(registry, fixtureItems());
    const dir = await project();

    const init = await cli(dir, ['init', '--yes', '--registry', registry]);
    expect(init.code).toBe(0);
    expect(init.out).toContain('@getnothing/ui/styles.css');
    let config = await readConfig(dir);
    expect(config).toMatchObject({
      registry,
      componentsDir: 'src/components/ui',
      aliases: { components: '@/components/ui' },
      theme: 'neutral',
      installed: {},
    });

    // init refuses to overwrite without --force.
    expect((await cli(dir, ['init', '--yes'])).code).toBe(1);

    const add = await cli(dir, ['add', 'button', '--no-install']);
    expect(add.code).toBe(0);
    for (const path of [
      'src/components/ui/components/button/button.tsx',
      'src/components/ui/components/button/button.css',
      'src/components/ui/primitives/slot/slot.tsx',
      'src/components/ui/utils/cx.ts',
    ]) {
      expect(existsSync(join(dir, path)), path).toBe(true);
    }
    // Relative imports resolve inside the componentsDir.
    expect(existsSync(resolve(dir, 'src/components/ui/primitives/slot', '../../utils/cx.ts'))).toBe(true);

    config = await readConfig(dir);
    expect(config.installed['components/button/button.tsx']).toBe(sha256('export const Button = 1;\n'));
    expect(Object.keys(config.installed)).toHaveLength(4);
    expect(config.items).toEqual(['button', 'primitive:slot', 'util:cx']);

    // Nothing changed: diff is clean and a second add is a no-op.
    expect((await cli(dir, ['diff'])).out).toContain('all up to date');
    expect((await cli(dir, ['add', 'button', '--no-install'])).out).toContain('0 created, 0 updated');

    // A local edit shows up and blocks add.
    const button = join(dir, 'src/components/ui/components/button/button.tsx');
    await writeFile(button, 'export const Button = 2;\n');
    const edited = await cli(dir, ['diff', '--patch']);
    expect(edited.out).toContain('modified locally');
    expect(edited.out).toContain('-export const Button = 2;');
    expect(edited.out).toContain('+export const Button = 1;');

    // A registry update is not applied over local edits...
    await writeRegistry(registry, fixtureItems('export const Button = 3;\n'));
    expect((await cli(dir, ['diff'])).out).toContain('both changed');
    const blocked = await cli(dir, ['add', 'button', '--no-install']);
    expect(blocked.code).toBe(1);
    expect(blocked.err).toContain('button.tsx');
    expect(await readFile(button, 'utf8')).toBe('export const Button = 2;\n');

    // ...unless forced.
    expect((await cli(dir, ['add', 'button', '--no-install', '--force'])).code).toBe(0);
    expect(await readFile(button, 'utf8')).toBe('export const Button = 3;\n');
    expect((await cli(dir, ['diff'])).out).toContain('all up to date');
  });

  it('updates files that only changed upstream', async () => {
    const registry = await tempDir('registry');
    await writeRegistry(registry, fixtureItems());
    const dir = await project();
    await cli(dir, ['init', '--yes', '--registry', registry]);
    await cli(dir, ['add', 'button', '--no-install']);

    await writeRegistry(registry, fixtureItems('export const Button = 9;\n'));
    expect((await cli(dir, ['diff'])).out).toContain('changed upstream');
    const update = await cli(dir, ['add', 'button', '--no-install']);
    expect(update.code).toBe(0);
    expect(update.out).toContain('1 updated');
    expect(await readFile(join(dir, 'src/components/ui/components/button/button.tsx'), 'utf8')).toContain('= 9');
  });

  it('lists the missing npm dependencies when install is skipped', async () => {
    const registry = await tempDir('registry');
    await writeRegistry(registry, fixtureItems());
    const dir = await tempDir('bare');
    await writeProject(dir, { 'package.json': '{"name":"x"}' });
    await cli(dir, ['init', '--yes', '--registry', registry]);
    const add = await cli(dir, ['add', 'button', '--no-install']);
    expect(add.out).toContain('Install these packages yourself: @floating-ui/dom');
    expect(await readConfig(dir)).toMatchObject({ componentsDir: 'components/ui' });
  });

  it('reports unknown components with a suggestion', async () => {
    const registry = await tempDir('registry');
    await writeRegistry(registry, fixtureItems());
    const dir = await project();
    await cli(dir, ['init', '--yes', '--registry', registry]);
    const result = await cli(dir, ['add', 'buton']);
    expect(result.code).toBe(1);
    expect(result.err).toContain('Unknown component "buton"');
  });

  it('lists, searches and applies a theme', async () => {
    const registry = await tempDir('registry');
    await writeRegistry(registry, fixtureItems(), ['neutral', 'editorial']);
    const dir = await project();

    const list = await cli(dir, ['--registry', registry, 'list']);
    expect(list.out).toContain('button');
    expect((await cli(dir, ['--registry', registry, 'search', 'butt', '--json'])).out).toContain('"slug": "button"');
    expect((await cli(dir, ['--registry', registry, 'search', 'zzz'])).out).toContain('No component matches');

    await cli(dir, ['init', '--yes', '--registry', registry]);
    const theme = await cli(dir, ['theme', 'apply', 'editorial']);
    expect(theme.code).toBe(0);
    expect(theme.out).toContain('data-nt-theme="editorial"');
    expect(theme.out).toContain("import './styles/nothing-theme.css'");
    expect(await readFile(join(dir, 'src/styles/nothing-theme.css'), 'utf8')).toContain('editorial');
    expect((await readConfig(dir)).theme).toBe('editorial');
    expect((await cli(dir, ['theme', 'apply', 'nope'])).err).toContain('Unknown theme');
  });

  it('prints help and the version, and rejects bad input', async () => {
    const dir = await tempDir('misc');
    expect((await cli(dir, ['--help'])).out).toContain('Usage');
    expect((await cli(dir, ['--version'])).out).toMatch(/^\d+\.\d+\.\d+/);
    expect((await cli(dir, ['--bogus'])).code).toBe(2);
    expect((await cli(dir, ['frobnicate'])).code).toBe(1);
    expect((await cli(dir, ['add', 'button'])).err).toContain('nothing init');
  });
});

const realRegistry = resolve(import.meta.dirname, '../../ui/registry/dist/public');

describe.skipIf(!existsSync(join(realRegistry, 'r/index.json')))('against the built @getnothing/ui registry', () => {
  it('adds a real component with its closure', async () => {
    const dir = await project();
    expect((await cli(dir, ['init', '--yes', '--registry', realRegistry])).code).toBe(0);
    const add = await cli(dir, ['add', 'button', '--no-install']);
    expect(add.code).toBe(0);
    expect(existsSync(join(dir, 'src/components/ui/components/button/button.tsx'))).toBe(true);
    expect(existsSync(join(dir, 'src/components/ui/primitives/slot/slot.tsx'))).toBe(true);
    expect(existsSync(join(dir, 'src/components/ui/utils/cx.ts'))).toBe(true);
    expect((await cli(dir, ['diff'])).out).toContain('all up to date');
    expect((await cli(dir, ['theme', 'apply', 'neutral'])).code).toBe(0);
  });
});
