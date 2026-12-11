import { describe, expect, it } from 'vitest';

import { itemFileName, resolveClosure } from '../src/closure.ts';
import { CONFIG_SCHEMA } from '../src/config.ts';
import { detectAlias, detectPackageManager, parseJsonc, rangeAllows } from '../src/detect.ts';
import { diffLines, unifiedDiff } from '../src/diff.ts';
import { sha256 } from '../src/hash.ts';
import { classifyFile, planFile } from '../src/plan.ts';
import { searchComponents } from '../src/search.ts';
import { DEFAULT_REGISTRY, assertSafePath, resolveRegistryBase } from '../src/source.ts';
import { fixtureItems, item, tempDir, writeProject } from './helpers.ts';

describe('closure', () => {
  const items = new Map(fixtureItems().map((entry) => [entry.slug, entry]));
  const load = (id: string) => {
    const found = items.get(id);
    if (!found) throw new Error(`missing ${id}`);
    return found;
  };

  it('orders dependencies before their dependents, without duplicates', async () => {
    const order = (await resolveClosure(['button'], load)).map((entry) => entry.slug);
    expect(order).toEqual(['util:cx', 'primitive:slot', 'button']);
  });

  it('merges several roots', async () => {
    const order = (await resolveClosure(['primitive:slot', 'button'], load)).map((entry) => entry.slug);
    expect(order).toEqual(['util:cx', 'primitive:slot', 'button']);
  });

  it('rejects cycles', async () => {
    const a = item('a', [], ['b']);
    const b = item('b', [], ['a']);
    await expect(resolveClosure(['a'], (id) => (id === 'a' ? a : b))).rejects.toThrow(/Circular/);
  });

  it('maps ids to file names', () => {
    expect(itemFileName('primitive:slot')).toBe('primitive-slot.json');
    expect(itemFileName('button')).toBe('button.json');
  });
});

describe('hashing', () => {
  it('is a stable hex SHA-256', () => {
    expect(sha256('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

describe('conflict detection', () => {
  const registry = sha256('new');
  it('creates missing files', () => expect(planFile(null, undefined, registry)).toBe('create'));
  it('skips identical files', () => expect(planFile(registry, undefined, registry)).toBe('unchanged'));
  it('updates files untouched since install', () => {
    expect(planFile(sha256('old'), sha256('old'), registry)).toBe('update');
  });
  it('refuses locally edited files', () => {
    expect(planFile(sha256('mine'), sha256('old'), registry)).toBe('conflict');
  });
  it('refuses untracked files that differ', () => {
    expect(planFile(sha256('mine'), undefined, registry)).toBe('conflict');
  });
});

describe('classifyFile', () => {
  const [a, b, c] = [sha256('a'), sha256('b'), sha256('c')];
  it('covers the states', () => {
    expect(classifyFile(null, a, a)).toBe('missing');
    expect(classifyFile(a, a, a)).toBe('up-to-date');
    expect(classifyFile(b, a, a)).toBe('modified');
    expect(classifyFile(a, a, b)).toBe('upstream');
    expect(classifyFile(b, a, c)).toBe('conflict');
    expect(classifyFile(b, undefined, a)).toBe('modified');
    expect(classifyFile(a, b, a)).toBe('up-to-date');
  });
});

describe('diff', () => {
  it('returns nothing for equal texts', () => expect(unifiedDiff('a\nb\n', 'a\nb\n', 'x', 'y')).toBe(''));

  it('prints a unified diff with a hunk header', () => {
    const before = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'].join('\n') + '\n';
    const after = before.replace('5\n', 'five\n');
    expect(unifiedDiff(before, after, 'a/f', 'b/f')).toBe(
      ['--- a/f', '+++ b/f', '@@ -2,7 +2,7 @@', ' 2', ' 3', ' 4', '-5', '+five', ' 6', ' 7', ' 8', ''].join('\n'),
    );
  });

  it('handles additions to an empty file and removals', () => {
    expect(unifiedDiff('', 'x\n', 'a', 'b')).toContain('@@ -0,0 +1 @@\n+x');
    expect(unifiedDiff('x\n', '', 'a', 'b')).toContain('@@ -1 +0,0 @@\n-x');
  });

  it('computes minimal line edits', () => {
    const ops = diffLines(['a', 'b', 'c'], ['a', 'c', 'd']);
    expect(ops.map((op) => op.kind + op.line)).toEqual([' a', '-b', ' c', '+d']);
  });
});

describe('stack detection', () => {
  it('parses tsconfig with comments and trailing commas', () => {
    const parsed = parseJsonc(
      '{ // c\n "compilerOptions": { "paths": { "@/*": ["./src/*",] }, /* x */ "a": "//no" }, }',
    );
    expect(detectAlias(parsed)).toEqual({ prefix: '@/', dir: 'src' });
  });

  it('applies baseUrl to the alias target', () => {
    expect(detectAlias({ compilerOptions: { baseUrl: '.', paths: { '~/*': ['app/*'] } } })).toEqual({
      prefix: '~/',
      dir: 'app',
    });
    expect(detectAlias({ compilerOptions: {} })).toBeNull();
  });

  it('reads React and Tailwind ranges', () => {
    expect(rangeAllows('^19.0.0', 19)).toBe(true);
    expect(rangeAllows('^18.19.0', 19)).toBe(false);
    expect(rangeAllows('^18.2.0 || ^19.0.0', 19)).toBe(true);
    expect(rangeAllows('latest', 4)).toBe(true);
    expect(rangeAllows('^3.4.1', 4)).toBe(false);
  });

  it('detects the package manager from lockfiles, then the packageManager field', async () => {
    const dir = await tempDir('pm');
    expect(detectPackageManager(dir)).toBe('npm');
    expect(detectPackageManager(dir, 'yarn@4.0.0')).toBe('yarn');
    await writeProject(dir, { 'pnpm-lock.yaml': '' });
    expect(detectPackageManager(dir, 'yarn@4.0.0')).toBe('pnpm');
    const bun = await tempDir('bun');
    await writeProject(bun, { 'bun.lock': '' });
    expect(detectPackageManager(bun)).toBe('bun');
  });
});

describe('registry location', () => {
  it('normalises URLs to the r directory', () => {
    for (const input of [
      'https://x.dev/ui',
      'https://x.dev/ui/',
      'https://x.dev/ui/r',
      'https://x.dev/ui/r/index.json',
    ]) {
      expect(resolveRegistryBase(input, '/tmp')).toBe('https://x.dev/ui/r');
    }
  });

  it('defaults to the nothing ui site on getnothing.dev', () => {
    expect(DEFAULT_REGISTRY).toBe('https://ui.getnothing.dev');
    expect(resolveRegistryBase(DEFAULT_REGISTRY, '/tmp')).toBe('https://ui.getnothing.dev/r');
    expect(CONFIG_SCHEMA).toBe('https://cli.getnothing.dev/schema.json');
  });

  it('rejects unsafe file paths', () => {
    expect(() => assertSafePath('../x.ts')).toThrow();
    expect(() => assertSafePath('/etc/x')).toThrow();
    expect(() => assertSafePath('components/a/a.tsx')).not.toThrow();
  });
});

describe('search', () => {
  it('ranks by slug first', () => {
    const index = {
      name: '',
      version: '',
      homepage: '',
      themes: [],
      primitives: [],
      components: [
        { slug: 'icon-button', name: 'Icon Button', category: 'foundations', status: 's', since: '', description: '' },
        { slug: 'button', name: 'Button', category: 'foundations', status: 's', since: '', description: '' },
      ],
    };
    expect(searchComponents(index, 'button').map((c) => c.slug)).toEqual(['button', 'icon-button']);
    expect(searchComponents(index, 'zzz')).toEqual([]);
  });
});
