import type { RegistryIndex, RegistryIndexComponent } from './types.ts';

function score(component: RegistryIndexComponent, term: string): number {
  const slug = component.slug.toLowerCase();
  const name = component.name.toLowerCase();
  if (slug === term || name === term) return 100;
  let total = 0;
  if (slug.startsWith(term) || name.startsWith(term)) total += 60;
  else if (slug.includes(term) || name.includes(term)) total += 40;
  if (component.category.toLowerCase().includes(term)) total += 15;
  if (component.description.toLowerCase().includes(term)) total += 10;
  return total;
}

/** Ranks components against a query; every term must match. An empty query returns everything in index order. */
export function searchComponents(index: RegistryIndex, query: string): RegistryIndexComponent[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [...index.components];
  const ranked: Array<{ component: RegistryIndexComponent; total: number; order: number }> = [];
  index.components.forEach((component, order) => {
    let total = 0;
    for (const term of terms) {
      const value = score(component, term);
      if (value === 0) return;
      total += value;
    }
    ranked.push({ component, total, order });
  });
  return ranked.sort((a, b) => b.total - a.total || a.order - b.order).map((entry) => entry.component);
}
