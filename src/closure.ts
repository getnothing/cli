import type { RegistryItem } from './types.ts';

/** File name (without directory) of the JSON document of a registry id. */
export function itemFileName(id: string): string {
  return `${id.replace(':', '-')}.json`;
}

/**
 * Transitive registry dependencies of `ids`, in install order: every item comes after the items it depends on.
 * Cycles are rejected.
 */
export async function resolveClosure(
  ids: string[],
  loadItem: (id: string) => Promise<RegistryItem> | RegistryItem,
): Promise<RegistryItem[]> {
  const done = new Map<string, RegistryItem>();
  const visiting: string[] = [];

  async function visit(id: string): Promise<void> {
    if (done.has(id)) return;
    if (visiting.includes(id)) throw new Error(`Circular registry dependency: ${[...visiting, id].join(' -> ')}`);
    visiting.push(id);
    const item = await loadItem(id);
    for (const dependency of item.registryDependencies) await visit(dependency);
    visiting.pop();
    done.set(id, item);
  }

  for (const id of ids) await visit(id);
  return [...done.values()];
}

/** The id under which an item is recorded: its slug (`button`, `primitive:slot`, `util:cx`). */
export function itemId(item: RegistryItem): string {
  return item.slug;
}
