import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { sha256 } from '../src/hash.ts';
import type { NothingConfig, RegistryItem } from '../src/types.ts';
import { cli, item, tempDir, writeProject } from './helpers.ts';

const BUTTON_V1 = [
  "import { cx } from '../../utils/cx.ts';",
  'export const Button = 1;',
  '',
  'export function label(text: string): string {',
  '  return text.trim();',
  '}',
  '',
  'export function tone(): string {',
  "  return 'primary';",
  '}',
  '',
].join('\n');

// Upstream adds an export at the end: far from the local edit of line 2, so the proposed patch applies on top of it.
const BUTTON_V2 = `${BUTTON_V1}export const size = 'md';\n`;

const CONTRACT_TEST = "import { Button } from './button.tsx';\nimport { expect, it } from 'vitest';\n";

const MIT = 'MIT License\n\nCopyright (c) 2026 Test Author\n\nPermission is hereby granted...\n';

interface Version {
  version: string;
  button: string;
  css: string;
  extra?: [string, string];
}

function items({ version, button, css, extra }: Version): RegistryItem[] {
  const files: Array<[string, string]> = [
    ['components/button/button.tsx', button],
    ['components/button/button.css', css],
  ];
  if (extra) files.push(extra);
  const buttonItem = item('button', files, ['primitive:slot', 'util:cx'], ['@floating-ui/dom']);
  buttonItem.tests = [
    {
      path: 'components/button/button.test.tsx',
      type: 'test',
      content: CONTRACT_TEST,
    },
  ];
  const all = [
    item(
      'icon-button',
      [['components/icon-button/icon-button.tsx', "import { Button } from '../button/button.tsx';\n"]],
      ['button'],
    ),
    item('util:cx', [['utils/cx.ts', 'export const cx = () => "";\n']]),
    item('primitive:slot', [['primitives/slot/slot.tsx', "import { cx } from '../../utils/cx.ts';\n"]], ['util:cx']),
    buttonItem,
  ];
  for (const entry of all) entry.version = version;
  return all;
}

const V1: Version = { version: '1.0.0', button: BUTTON_V1, css: '.nt-button {}\n' };
const V2: Version = {
  version: '2.0.0',
  button: BUTTON_V2,
  css: '.nt-button { display: inline-flex; }\n',
  extra: ['components/button/button-group.tsx', 'export const ButtonGroup = 1;\n'],
};

/** Writes the registry of one version (the `r/` layout), replacing what was there: like a new deploy. */
async function publish(dir: string, version: Version): Promise<void> {
  await rm(dir, { recursive: true, force: true });
  const list = items(version);
  const write = async (path: string, content: string) => {
    await mkdir(dirname(join(dir, path)), { recursive: true });
    await writeFile(join(dir, path), content);
  };
  await write(
    'r/index.json',
    JSON.stringify({
      name: '@getnothing/ui',
      version: version.version,
      homepage: '',
      license: { spdx: 'MIT', text: MIT },
      components: [
        { slug: 'button', name: 'button', category: 'x', status: 'stable', since: '0.1.0', description: 'B.' },
        {
          slug: 'icon-button',
          name: 'icon-button',
          category: 'x',
          status: 'stable',
          since: '0.1.0',
          description: 'I.',
        },
      ],
      themes: ['neutral'],
      primitives: ['slot'],
    }),
  );
  for (const entry of list) await write(`r/${entry.slug.replace(':', '-')}.json`, JSON.stringify(entry));
}

const UI = 'src/components/ui';
const BUTTON = `${UI}/components/button/button.tsx`;
const CSS = `${UI}/components/button/button.css`;
const GROUP = `${UI}/components/button/button-group.tsx`;

async function setup(): Promise<{ dir: string; registry: string }> {
  const registry = await tempDir('registry');
  await publish(registry, V1);
  const dir = await tempDir('project');
  await writeProject(dir, {
    'package.json': JSON.stringify({ name: 'app', dependencies: { react: '^19.0.0' } }),
    'tsconfig.json': '{}',
    'src/main.tsx': '',
  });
  expect((await cli(dir, ['init', '--yes', '--registry', registry])).code).toBe(0);
  return { dir, registry };
}

async function config(dir: string): Promise<NothingConfig> {
  return JSON.parse(await readFile(join(dir, 'nothing.json'), 'utf8')) as NothingConfig;
}

const read = (dir: string, path: string) => readFile(join(dir, path), 'utf8');

describe('nothing eject', () => {
  it('extracts a component with its origin, hashes, deps, licence notice and contract tests', async () => {
    const { dir, registry } = await setup();
    const eject = await cli(dir, ['eject', 'button', '--no-install']);
    expect(eject.err).toBe('');
    expect(eject.code).toBe(0);

    expect(await read(dir, BUTTON)).toBe(BUTTON_V1);
    expect(await read(dir, CSS)).toBe('.nt-button {}\n');
    expect(existsSync(join(dir, `${UI}/components/button/button.test.tsx`))).toBe(true);
    // What stays linked to nothing is installed as usual, so `add` and `diff` keep managing it.
    expect(existsSync(join(dir, `${UI}/primitives/slot/slot.tsx`))).toBe(true);
    expect(existsSync(join(dir, `${UI}/utils/cx.ts`))).toBe(true);

    const notice = await read(dir, `${UI}/components/button/NOTICE.md`);
    expect(notice).toContain('@getnothing/ui 1.0.0');
    expect(notice).toContain('Copyright (c) 2026 Test Author');
    expect(notice).toContain('primitive:slot');

    const recorded = await config(dir);
    expect(recorded.items).toEqual(['primitive:slot', 'util:cx']);
    expect(Object.keys(recorded.installed).sort()).toEqual(['primitives/slot/slot.tsx', 'utils/cx.ts']);
    expect(recorded.ejected?.['button']).toEqual({
      package: '@getnothing/ui',
      version: '1.0.0',
      registry: join(registry, 'r'),
      snapshot: '.nothing/origin/button@1.0.0.json',
      files: {
        'components/button/button.css': sha256('.nt-button {}\n'),
        'components/button/button.tsx': sha256(BUTTON_V1),
      },
      tests: { 'components/button/button.test.tsx': sha256(CONTRACT_TEST) },
      notice: 'components/button/NOTICE.md',
      noticeHash: sha256(notice),
      license: 'MIT',
      dependencies: ['@floating-ui/dom'],
      linked: ['primitive:slot', 'util:cx'],
    });
    const snapshot = JSON.parse(await read(dir, '.nothing/origin/button@1.0.0.json')) as RegistryItem;
    expect(snapshot.version).toBe('1.0.0');
    expect(snapshot.files.map((file) => file.path)).toContain('components/button/button.tsx');

    expect(eject.out).toContain('Install these packages yourself: @floating-ui/dom');
    expect((await cli(dir, ['eject', 'button'])).err).toContain('already ejected');
  });

  it('round trip: eject, edit, diff shows the edit, update proposes a diff', async () => {
    const { dir, registry } = await setup();
    expect((await cli(dir, ['eject', 'button', '--no-install'])).code).toBe(0);
    expect((await cli(dir, ['diff'])).out).toContain('all up to date');

    // Edit the ejected copy: diff shows the edit against the recorded origin.
    const edited = BUTTON_V1.replace('Button = 1', 'Button = 2');
    await writeFile(join(dir, BUTTON), edited);
    const diff = await cli(dir, ['diff', 'button', '--patch']);
    expect(diff.code).toBe(0);
    expect(diff.out).toContain('edited');
    expect(diff.out).toContain(`--- a/${BUTTON} (origin @getnothing/ui 1.0.0)`);
    expect(diff.out).toContain('-export const Button = 1;');
    expect(diff.out).toContain('+export const Button = 2;');
    const json = JSON.parse((await cli(dir, ['diff', 'button', '--json'])).out) as Array<Record<string, unknown>>;
    expect(json).toContainEqual(
      expect.objectContaining({ item: 'button', path: 'components/button/button.tsx', state: 'modified' }),
    );
    expect(json).toContainEqual(expect.objectContaining({ path: 'components/button/button.css', state: 'up-to-date' }));

    // add never touches an ejected component.
    const add = await cli(dir, ['add', 'button', '--no-install']);
    expect(add.code).toBe(1);
    expect(add.err).toContain('nothing update button');
    expect(await read(dir, BUTTON)).toBe(edited);

    // Upstream moves on: the origin still comes from the snapshot, not from the registry.
    await publish(registry, V2);
    const stillEdited = await cli(dir, ['diff', 'button', '--patch']);
    expect(stillEdited.out).toContain('+export const Button = 2;');
    expect(stillEdited.out).not.toContain('size');
    expect(stillEdited.out).toContain('nothing update button');

    // update proposes a diff from the origin to the new version, and writes nothing.
    const before = await readFile(join(dir, 'nothing.json'), 'utf8');
    const update = await cli(dir, ['update', 'button']);
    expect(update.code).toBe(0);
    expect(update.out).toContain('1.0.0 -> 2.0.0');
    expect(update.out).toContain(`--- a/${BUTTON}`);
    expect(update.out).toContain(`+++ b/${BUTTON}`);
    expect(update.out).toContain("+export const size = 'md';");
    expect(update.out).toContain('+.nt-button { display: inline-flex; }');
    expect(update.out).toContain('--- /dev/null');
    expect(update.out).toMatch(/both changed\s+src\/components\/ui\/components\/button\/button\.tsx/);
    expect(await read(dir, BUTTON)).toBe(edited);
    expect(await read(dir, CSS)).toBe('.nt-button {}\n');
    expect(existsSync(join(dir, GROUP))).toBe(false);
    expect(await readFile(join(dir, 'nothing.json'), 'utf8')).toBe(before);

    // --write refuses while a file changed on both sides; nothing is written.
    const write = await cli(dir, ['update', 'button', '--write']);
    expect(write.code).toBe(1);
    expect(write.err).toContain(BUTTON);
    expect(await read(dir, CSS)).toBe('.nt-button {}\n');
    expect(await readFile(join(dir, 'nothing.json'), 'utf8')).toBe(before);

    // The proposal applies on top of the local edit with standard tools.
    expect((await cli(dir, ['update', 'button', '--out', 'button.patch'])).code).toBe(0);
    const applied = spawnSync('git', ['apply', '--unsafe-paths', 'button.patch'], { cwd: dir, encoding: 'utf8' });
    expect(applied.stderr).toBe('');
    expect(applied.status).toBe(0);
    expect(await read(dir, BUTTON)).toBe(BUTTON_V2.replace('Button = 1', 'Button = 2'));
    expect(await read(dir, GROUP)).toBe('export const ButtonGroup = 1;\n');

    // --accept records the new origin without touching the files.
    const accept = await cli(dir, ['update', 'button', '--accept', '--no-install']);
    expect(accept.code).toBe(0);
    const entry = (await config(dir)).ejected?.['button'];
    expect(entry?.version).toBe('2.0.0');
    expect(entry?.snapshot).toBe('.nothing/origin/button@2.0.0.json');
    expect(entry?.files['components/button/button-group.tsx']).toBe(sha256('export const ButtonGroup = 1;\n'));
    expect(existsSync(join(dir, '.nothing/origin/button@1.0.0.json'))).toBe(false);
    expect(existsSync(join(dir, '.nothing/origin/button@2.0.0.json'))).toBe(true);

    // The local edit is now measured against 2.0.0, and is the only difference left.
    const after = await cli(dir, ['diff', 'button', '--patch']);
    expect(after.out).toContain('-export const Button = 1;');
    expect(after.out).toContain('+export const Button = 2;');
    expect(after.out).not.toContain("+export const size = 'md';");
    expect((await cli(dir, ['update', 'button'])).out).toContain('up to date with @getnothing/ui 2.0.0');
  });

  it('update --write applies upstream changes to an unedited copy', async () => {
    const { dir, registry } = await setup();
    await cli(dir, ['eject', 'button', '--no-install']);
    await publish(registry, V2);

    const write = await cli(dir, ['update', 'button', '--write', '--no-install']);
    expect(write.err).toBe('');
    expect(write.code).toBe(0);
    expect(await read(dir, BUTTON)).toBe(BUTTON_V2);
    expect(await read(dir, CSS)).toBe('.nt-button { display: inline-flex; }\n');
    expect(await read(dir, GROUP)).toBe('export const ButtonGroup = 1;\n');
    expect((await config(dir)).ejected?.['button']?.version).toBe('2.0.0');
    expect((await cli(dir, ['diff'])).out).toContain('all up to date');
  });

  it('adopts an unedited installed component and refuses to overwrite an edited one', async () => {
    const { dir } = await setup();
    await cli(dir, ['add', 'button', '--no-install']);
    await writeFile(join(dir, BUTTON), 'mine\n');

    const refused = await cli(dir, ['eject', 'button', '--no-install']);
    expect(refused.code).toBe(1);
    expect(refused.err).toContain(BUTTON);
    expect(await read(dir, BUTTON)).toBe('mine\n');
    expect((await config(dir)).ejected).toBeUndefined();

    await writeFile(join(dir, BUTTON), BUTTON_V1);
    const adopted = await cli(dir, ['eject', 'button', '--no-install']);
    expect(adopted.code).toBe(0);
    const recorded = await config(dir);
    expect(recorded.items).not.toContain('button');
    expect(recorded.installed['components/button/button.tsx']).toBeUndefined();
    expect(recorded.ejected?.['button']?.version).toBe('1.0.0');
  });

  it('diff still classifies by hash when the snapshot is gone, and says why it cannot print a patch', async () => {
    const { dir, registry } = await setup();
    await cli(dir, ['eject', 'button', '--no-install']);
    await writeFile(join(dir, BUTTON), 'edited\n');
    await rm(join(dir, '.nothing'), { recursive: true });

    // Same version still served: the registry is the origin.
    expect((await cli(dir, ['diff', 'button', '--patch'])).out).toContain('+edited');

    await publish(registry, V2);
    const plain = await cli(dir, ['diff', 'button']);
    expect(plain.code).toBe(0);
    expect(plain.out).toContain('edited');
    const patch = await cli(dir, ['diff', 'button', '--patch']);
    expect(patch.code).toBe(1);
    expect(patch.err).toContain('.nothing/origin/button@1.0.0.json');
  });

  it('update --accept warns about files the patch was not applied to', async () => {
    const { dir, registry } = await setup();
    await cli(dir, ['eject', 'button', '--no-install']);
    await publish(registry, V2);
    const accept = await cli(dir, ['update', 'button', '--accept', '--no-install']);
    expect(accept.code).toBe(0);
    expect(accept.out).toContain('3 file(s) do not have the upstream changes yet');
    expect((await config(dir)).ejected?.['button']?.version).toBe('2.0.0');
    expect((await cli(dir, ['diff', 'button'])).out).toContain('ejected, edited');
  });

  it('add keeps an ejected dependency as it is', async () => {
    const { dir } = await setup();
    await cli(dir, ['eject', 'button', '--no-install']);
    await writeFile(join(dir, BUTTON), 'mine\n');
    const add = await cli(dir, ['add', 'icon-button', '--no-install']);
    expect(add.err).toBe('');
    expect(add.out).toContain('kept       button');
    expect(await read(dir, BUTTON)).toBe('mine\n');
    expect(existsSync(join(dir, `${UI}/components/icon-button/icon-button.tsx`))).toBe(true);
    const recorded = await config(dir);
    expect(recorded.items).toContain('icon-button');
    expect(recorded.items).not.toContain('button');
  });

  it('rejects what cannot be ejected', async () => {
    const { dir } = await setup();
    expect((await cli(dir, ['eject'])).err).toContain('Usage: nothing eject');
    expect((await cli(dir, ['eject', 'buton'])).err).toContain('Unknown component "buton"');
    expect((await cli(dir, ['eject', 'util:cx'])).err).toContain('components and primitives');
    expect((await cli(dir, ['update', 'button'])).err).toContain('not ejected');
  });
});

/** Rewrites one published item of a registry: a compromised or broken registry. */
async function tamper(registry: string, slug: string, change: (item: RegistryItem) => void): Promise<void> {
  const file = join(registry, `r/${slug.replace(':', '-')}.json`);
  const parsed = JSON.parse(await readFile(file, 'utf8')) as RegistryItem;
  change(parsed);
  await writeFile(file, JSON.stringify(parsed));
}

/** A file name no other run uses, for a path a traversal would write to. */
const unique = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2)}`;

describe('nothing eject and update trust no registry path', () => {
  it('eject refuses a contract test path that escapes the project', async () => {
    const { dir, registry } = await setup();
    const name = unique('evil-test');
    await tamper(registry, 'button', (button) => {
      button.tests = [{ path: `../../../../${name}.txt`, type: 'test', content: 'pwned\n' }];
    });
    const eject = await cli(dir, ['eject', 'button', '--no-install']);
    expect(eject.code).toBe(2);
    expect(eject.err).toContain('unsafe registry file path');
    expect(existsSync(resolve(dir, UI, `../../../../${name}.txt`))).toBe(false);
    expect((await config(dir)).ejected).toBeUndefined();
  });

  it('update --write refuses an upstream contract test path that escapes the project', async () => {
    const { dir, registry } = await setup();
    await cli(dir, ['eject', 'button', '--no-install']);
    await publish(registry, V2);
    const name = unique('evil-test');
    await tamper(registry, 'button', (button) => {
      button.tests = [{ path: `../../../../${name}.txt`, type: 'test', content: 'pwned\n' }];
    });
    const write = await cli(dir, ['update', 'button', '--write', '--no-install']);
    expect(write.code).toBe(2);
    expect(write.err).toContain('unsafe registry file path');
    expect(existsSync(resolve(dir, UI, `../../../../${name}.txt`))).toBe(false);
    expect((await config(dir)).ejected?.['button']?.version).toBe('1.0.0');
  });

  it('refuses a registry version that is not semver, so the snapshot path cannot escape', async () => {
    const { dir, registry } = await setup();
    const name = unique('evil-version');
    await tamper(registry, 'button', (button) => {
      button.version = `../../../../../${name}`;
    });
    const eject = await cli(dir, ['eject', 'button', '--no-install']);
    expect(eject.code).toBe(2);
    expect(eject.err).toContain('not a valid version');
    expect(existsSync(resolve(dir, `.nothing/origin/button@../../../../../${name}.json`))).toBe(false);
    expect(existsSync(resolve(dir, `../${name}.json`))).toBe(false);
  });

  it('refuses a registry slug that could escape the snapshot folder', async () => {
    const { dir, registry } = await setup();
    await tamper(registry, 'button', (button) => {
      button.slug = '../../button';
    });
    const eject = await cli(dir, ['eject', 'button', '--no-install']);
    expect(eject.code).toBe(2);
    expect(eject.err).toContain('not a valid registry id');
  });

  it('never removes a recorded snapshot path outside .nothing/origin', async () => {
    const { dir, registry } = await setup();
    await cli(dir, ['eject', 'button', '--no-install']);
    // nothing.json points the snapshot outside the project, at a file that does hold the origin.
    const victim = unique('victim');
    await writeFile(resolve(dir, `../${victim}.json`), await read(dir, '.nothing/origin/button@1.0.0.json'));
    const recorded = await config(dir);
    const entry = recorded.ejected?.['button'];
    if (!entry) throw new Error('button was not ejected');
    entry.snapshot = `../${victim}.json`;
    await writeFile(join(dir, 'nothing.json'), JSON.stringify(recorded));
    await publish(registry, V2);

    const accept = await cli(dir, ['update', 'button', '--accept', '--no-install']);
    expect(accept.code).toBe(1);
    expect(accept.err).toContain('.nothing/origin/');
    expect(existsSync(resolve(dir, `../${victim}.json`))).toBe(true);
    await rm(resolve(dir, `../${victim}.json`));
  });

  it('does not take a snapshot with extra files for the origin', async () => {
    const { dir } = await setup();
    await cli(dir, ['eject', 'button', '--no-install']);
    const path = join(dir, '.nothing/origin/button@1.0.0.json');
    const snapshot = JSON.parse(await readFile(path, 'utf8')) as RegistryItem;
    snapshot.files.push({ path: 'components/button/extra.tsx', type: 'registry:ui', content: 'extra\n' });
    await writeFile(path, JSON.stringify(snapshot));
    await writeFile(join(dir, BUTTON), 'edited\n');
    const diff = await cli(dir, ['diff', 'button', '--patch']);
    expect(diff.code).toBe(1);
    expect(diff.err).toContain('does not match the hashes recorded');
    const update = await cli(dir, ['update', 'button']);
    expect(update.code).toBe(1);
    expect(update.err).toContain('does not match the hashes recorded');
  });

  it('does not take a snapshot with an unsafe path for the origin', async () => {
    const { dir } = await setup();
    await cli(dir, ['eject', 'button', '--no-install']);
    const path = join(dir, '.nothing/origin/button@1.0.0.json');
    const snapshot = JSON.parse(await readFile(path, 'utf8')) as RegistryItem;
    const [first] = snapshot.files;
    if (!first) throw new Error('empty snapshot');
    first.path = `../../../../${first.path}`;
    await writeFile(path, JSON.stringify(snapshot));
    await writeFile(join(dir, BUTTON), 'edited\n');
    const diff = await cli(dir, ['diff', 'button', '--patch']);
    expect(diff.code).toBe(1);
    expect(diff.err).toContain('unsafe registry file path');
  });
});

describe('nothing update output and notice', () => {
  it('keeps a NOTICE.md the user edited, and says so', async () => {
    const { dir, registry } = await setup();
    await cli(dir, ['eject', 'button', '--no-install']);
    const notice = `${UI}/components/button/NOTICE.md`;
    const edited = `${await read(dir, notice)}\nOur changes: rounded corners.\n`;
    await writeFile(join(dir, notice), edited);
    await publish(registry, V2);

    const write = await cli(dir, ['update', 'button', '--write', '--no-install']);
    expect(write.code).toBe(0);
    expect(await read(dir, notice)).toBe(edited);
    expect(write.out).toContain(`${notice} was edited: kept`);
    expect((await config(dir)).ejected?.['button']?.version).toBe('2.0.0');
  });

  it('rewrites an unedited NOTICE.md for the new origin', async () => {
    const { dir, registry } = await setup();
    await cli(dir, ['eject', 'button', '--no-install']);
    await publish(registry, V2);
    expect((await cli(dir, ['update', 'button', '--write', '--no-install'])).code).toBe(0);
    expect(await read(dir, `${UI}/components/button/NOTICE.md`)).toContain('@getnothing/ui 2.0.0');
  });

  it('update --json stays pure JSON when it writes', async () => {
    const { dir, registry } = await setup();
    await cli(dir, ['eject', 'button', '--no-install']);
    await publish(registry, V2);
    const write = await cli(dir, ['update', 'button', '--json', '--write', '--no-install', '--out', 'button.patch']);
    expect(write.code).toBe(0);
    const parsed = JSON.parse(write.out) as Array<{ item: string; to: string }>;
    expect(parsed.map((proposal) => [proposal.item, proposal.to])).toEqual([['button', '2.0.0']]);
    expect(await read(dir, BUTTON)).toBe(BUTTON_V2);
  });
});

const realRegistry = resolve(import.meta.dirname, '../../ui/registry/dist/public');

describe.skipIf(!existsSync(join(realRegistry, 'r/index.json')))(
  'eject against the built @getnothing/ui registry',
  () => {
    it('ejects a real component with the MIT notice of nothing ui', async () => {
      const dir = await tempDir('project');
      await writeProject(dir, { 'package.json': '{"name":"x"}', 'src/main.tsx': '' });
      await cli(dir, ['init', '--yes', '--registry', realRegistry]);
      const eject = await cli(dir, ['eject', 'button', '--no-install']);
      expect(eject.err).toBe('');
      expect(await read(dir, `${UI}/components/button/NOTICE.md`)).toContain('MIT License');
      expect((await cli(dir, ['diff'])).out).toContain('all up to date');
    });
  },
);
