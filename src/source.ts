import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';

import { itemFileName } from './closure.ts';
import type { RegistryIndex, RegistryItem } from './types.ts';

export const DEFAULT_REGISTRY = 'https://ui.getnothing.dev';

/** Reads documents of a registry, over HTTP or from a local directory. Paths are relative to the `r/` directory. */
export interface RegistrySource {
  /** The normalised location (URL or absolute directory) of the `r/` directory. */
  readonly base: string;
  readText(path: string): Promise<string>;
}

function isUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}

/**
 * Resolves the `r/` directory of a registry location. Accepts the site root (`https://host/ui`), the `r/` directory,
 * the `r/index.json` URL, or the same three as a local directory path (relative paths resolve against `cwd`).
 */
export function resolveRegistryBase(registry: string, cwd: string): string {
  if (isUrl(registry)) {
    let url = registry.replace(/\/+$/, '').replace(/\/index\.json$/, '');
    if (!url.endsWith('/r')) url += '/r';
    return url;
  }
  const dir = isAbsolute(registry) ? registry : resolve(cwd, registry);
  const file = dir.endsWith('index.json') ? resolve(dir, '..') : dir;
  if (existsSync(join(file, 'r', 'index.json'))) return join(file, 'r');
  return file;
}

export function createSource(registry: string, cwd: string): RegistrySource {
  const base = resolveRegistryBase(registry, cwd);
  if (isUrl(base)) {
    return {
      base,
      async readText(path) {
        const url = `${base}/${path}`;
        let response: Response;
        try {
          response = await fetch(url);
        } catch (error) {
          throw new Error(`Could not reach ${url}: ${error instanceof Error ? error.message : String(error)}`);
        }
        if (!response.ok) throw new Error(`Could not fetch ${url} (HTTP ${response.status})`);
        return response.text();
      },
    };
  }
  return {
    base,
    async readText(path) {
      const file = join(base, path);
      try {
        return await readFile(file, 'utf8');
      } catch {
        throw new Error(`Could not read ${file}`);
      }
    },
  };
}

export class Registry {
  readonly #source: RegistrySource;
  readonly #items = new Map<string, Promise<RegistryItem>>();
  #index: Promise<RegistryIndex> | undefined;

  constructor(source: RegistrySource) {
    this.#source = source;
  }

  get base(): string {
    return this.#source.base;
  }

  index(): Promise<RegistryIndex> {
    this.#index ??= this.#source.readText('index.json').then((text) => JSON.parse(text) as RegistryIndex);
    return this.#index;
  }

  item(id: string): Promise<RegistryItem> {
    let item = this.#items.get(id);
    if (!item) {
      assertSafeId(id);
      item = this.#source.readText(itemFileName(id)).then((text) => {
        const parsed = JSON.parse(text) as RegistryItem;
        assertSafeItem(parsed);
        return parsed;
      });
      this.#items.set(id, item);
    }
    return item;
  }

  themeCss(name: string): Promise<string> {
    return this.#source.readText(`themes/${name}.css`);
  }
}

/** Registry paths are joined under the components directory: refuse anything that could escape it. */
export function assertSafePath(path: unknown): asserts path is string {
  if (typeof path !== 'string') throw new Error(`Refusing unsafe registry file path: ${String(path)}`);
  const parts = path.split(/[\\/]/);
  if (path === '' || isAbsolute(path) || /^[a-zA-Z]:/.test(path) || parts.includes('..') || path.includes('\0')) {
    throw new Error(`Refusing unsafe registry file path: ${path}`);
  }
}

// Ids and versions name files (`r/<id>.json`, `.nothing/origin/<id>@<version>.json`): plain tokens only.
const ID = /^(?:(?:primitive|util):)?[a-z0-9][a-z0-9._-]*$/;
const SEMVER =
  /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

/** A registry id (`button`, `primitive:slot`, `util:cx`) that cannot name a path outside its folder. */
export function assertSafeId(id: unknown): asserts id is string {
  if (typeof id !== 'string' || !ID.test(id)) throw new Error(`Refusing "${String(id)}": not a valid registry id`);
}

/** A strict semver version, the only kind a snapshot file name is built from. */
export function assertSafeVersion(version: unknown): asserts version is string {
  if (typeof version !== 'string' || !SEMVER.test(version)) {
    throw new Error(`Refusing registry version "${String(version)}": not a valid version (semver)`);
  }
}

/** Every name in an item that the CLI turns into a path: its slug, version, file and contract test paths. */
export function assertSafeItem(item: RegistryItem): void {
  assertSafeId(item.slug);
  assertSafeVersion(item.version);
  if (!Array.isArray(item.files)) throw new Error(`Registry item ${item.slug} has no files`);
  if (item.tests !== undefined && !Array.isArray(item.tests)) {
    throw new Error(`Registry item ${item.slug} has invalid tests`);
  }
  for (const file of [...item.files, ...(item.tests ?? [])]) assertSafePath(file.path);
}
