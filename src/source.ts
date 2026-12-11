import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';

import { itemFileName } from './closure.ts';
import type { RegistryIndex, RegistryItem } from './types.ts';

export const DEFAULT_REGISTRY = 'https://getnothing.github.io/ui';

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
      item = this.#source.readText(itemFileName(id)).then((text) => {
        const parsed = JSON.parse(text) as RegistryItem;
        for (const file of parsed.files) assertSafePath(file.path);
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
export function assertSafePath(path: string): void {
  const parts = path.split(/[\\/]/);
  if (path === '' || isAbsolute(path) || /^[a-zA-Z]:/.test(path) || parts.includes('..')) {
    throw new Error(`Refusing unsafe registry file path: ${path}`);
  }
}
