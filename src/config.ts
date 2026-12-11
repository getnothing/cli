import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import type { NothingConfig } from './types.ts';

export const CONFIG_FILE = 'nothing.json';
export const CONFIG_SCHEMA = 'https://getnothing.github.io/cli/schema.json';

export class CliError extends Error {}

export function configPath(cwd: string): string {
  return join(cwd, CONFIG_FILE);
}

export async function readConfig(cwd: string): Promise<NothingConfig> {
  const file = configPath(cwd);
  if (!existsSync(file)) throw new CliError(`No ${CONFIG_FILE} in ${cwd}. Run \`nothing init\` first.`);
  let raw: Partial<NothingConfig>;
  try {
    raw = JSON.parse(await readFile(file, 'utf8')) as Partial<NothingConfig>;
  } catch (error) {
    throw new CliError(`${CONFIG_FILE} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (typeof raw.componentsDir !== 'string') throw new CliError(`${CONFIG_FILE} has no "componentsDir".`);
  const config: NothingConfig = {
    $schema: raw.$schema ?? CONFIG_SCHEMA,
    registry: raw.registry ?? '',
    componentsDir: raw.componentsDir,
    aliases: raw.aliases ?? {},
    theme: raw.theme ?? 'neutral',
    installed: raw.installed ?? {},
    items: raw.items ?? [],
  };
  if (raw.ejected && Object.keys(raw.ejected).length > 0) config.ejected = raw.ejected;
  return config;
}

function sortKeys<T>(record: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.entries(record).sort(([a], [b]) => a.localeCompare(b)));
}

/** Writes `nothing.json` with sorted `installed`, `items` and `ejected` so diffs stay small. */
export async function writeConfig(cwd: string, config: NothingConfig): Promise<void> {
  const { ejected, ...rest } = config;
  const sorted: NothingConfig = {
    ...rest,
    installed: sortKeys(config.installed),
    items: [...new Set(config.items)].sort(),
  };
  if (ejected && Object.keys(ejected).length > 0) {
    sorted.ejected = sortKeys(
      Object.fromEntries(
        Object.entries(ejected).map(([id, entry]) => [
          id,
          { ...entry, files: sortKeys(entry.files), tests: sortKeys(entry.tests) },
        ]),
      ),
    );
  }
  await writeFile(configPath(cwd), `${JSON.stringify(sorted, null, 2)}\n`);
}

export async function readIfExists(file: string): Promise<string | null> {
  try {
    return await readFile(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

export async function writeFileEnsuringDir(file: string, content: string): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, content);
}
