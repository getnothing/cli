export type RegistryItemType = 'component' | 'primitive' | 'util';

export interface RegistryFile {
  /** Relative to the registry source root, e.g. `components/button/button.tsx`. */
  path: string;
  type: string;
  content: string;
}

export interface RegistryItem {
  type: RegistryItemType;
  slug: string;
  name: string;
  version: string;
  files: RegistryFile[];
  registryDependencies: string[];
  dependencies: string[];
}

export interface RegistryIndexComponent {
  slug: string;
  name: string;
  category: string;
  status: string;
  since: string;
  description: string;
}

export interface RegistryIndex {
  name: string;
  version: string;
  homepage: string;
  components: RegistryIndexComponent[];
  themes: string[];
  primitives: string[];
}

export interface NothingConfig {
  $schema: string;
  registry: string;
  componentsDir: string;
  aliases: Record<string, string>;
  theme: string;
  /** Registry file path -> SHA-256 of the content last written by the CLI. */
  installed: Record<string, string>;
  /** Ids of the registry items installed (components, `primitive:x`, `util:x`). */
  items: string[];
}
