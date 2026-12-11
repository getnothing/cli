// Pure rules of `nothing eject`, `nothing diff` on ejected items and `nothing update`. Arguments are content hashes.
import type { FileState } from './plan.ts';
import type { RegistryLicense } from './types.ts';

/** State of an ejected file against its origin. Upstream changes are `nothing update`'s business, not diff's. */
export function classifyEjected(
  local: string | null,
  origin: string,
): Extract<FileState, 'up-to-date' | 'modified' | 'missing'> {
  if (local === null) return 'missing';
  return local === origin ? 'up-to-date' : 'modified';
}

export type UpdateAction = 'same' | 'apply' | 'create' | 'remove' | 'conflict';

/**
 * What `nothing update` does with one file.
 * @param local hash of the file on disk, or null when it does not exist
 * @param origin hash at the recorded origin, or undefined when the file is new upstream
 * @param upstream hash in the version the registry serves, or undefined when upstream dropped the file
 */
export function planUpdateFile(
  local: string | null,
  origin: string | undefined,
  upstream: string | undefined,
): UpdateAction {
  if (origin === upstream) return 'same';
  if (local === (upstream ?? null)) return 'same';
  if (origin === undefined) return local === null ? 'create' : 'conflict';
  if (local === origin) return upstream === undefined ? 'remove' : 'apply';
  if (local === null && upstream === undefined) return 'same';
  return 'conflict';
}

/** The folder shared by the files of an item (`components/button`). */
export function itemDir(paths: string[]): string {
  const split = paths.map((path) => path.split('/').slice(0, -1));
  const first = split[0] ?? [];
  let length = first.length;
  for (const parts of split) {
    let common = 0;
    while (common < length && parts[common] === first[common]) common++;
    length = common;
  }
  return first.slice(0, length).join('/');
}

export interface NoticeInput {
  id: string;
  name: string;
  origin: { package: string; version: string; homepage: string };
  linked: string[];
  license: RegistryLicense | null;
}

/** The provenance and licence notice written next to an ejected copy. */
export function noticeText({ id, name, origin, linked, license }: NoticeInput): string {
  const lines = [
    `# ${name}, ejected from ${origin.package} ${origin.version}`,
    '',
    `The files in this folder were copied from ${origin.package} ${origin.version} by \`nothing eject ${id}\`. They are`,
    'yours to edit: nothing never overwrites them unless you ask it to.',
    '',
    `- \`nothing diff ${id}\` shows your edits against that origin.`,
    `- \`nothing update ${id}\` proposes the upstream changes as a diff; \`--write\` applies them to unedited files.`,
    '- `nothing.json` (`ejected`) and `.nothing/origin/` record the origin: commit them.',
    '- nothing rewrites this notice when `nothing update --write` or `--accept` records a new origin, unless you',
    '  edited it.',
    '',
    '## Still linked to nothing',
    '',
    'These registry items stay installed and managed by `nothing add` and `nothing diff`:',
    '',
    ...(linked.length > 0
      ? linked.map((dependency) => `- \`${dependency}\``)
      : ['None: it has no registry dependency.']),
    '',
    '## Licence',
    '',
  ];
  if (license) {
    lines.push(
      `${origin.package} is distributed under the ${license.spdx} licence:`,
      '',
      '```text',
      license.text.trimEnd(),
      '```',
    );
  } else {
    lines.push(
      `The registry did not publish a licence for ${origin.package}. Check its terms before redistributing: ${origin.homepage}`,
    );
  }
  return `${lines.join('\n')}\n`;
}
