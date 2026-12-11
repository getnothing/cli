import { bold, dim } from '../io.ts';
import type { Context } from '../io.ts';
import { searchComponents } from '../search.ts';
import type { Registry } from '../source.ts';

export async function list(ctx: Context, registry: Registry, query: string | null, json: boolean): Promise<void> {
  const index = await registry.index();
  const components = query === null ? index.components : searchComponents(index, query);
  if (json) {
    ctx.out(JSON.stringify(components, null, 2));
    return;
  }
  if (components.length === 0) {
    ctx.out(`No component matches "${query}".`);
    return;
  }
  const width = Math.max(...components.map((component) => component.slug.length));
  for (const component of components) {
    ctx.out(`${bold(component.slug.padEnd(width))}  ${dim(component.category.padEnd(14))} ${component.description}`);
  }
  ctx.out(`\n${components.length} component(s) in ${index.name} ${index.version}.`);
}
