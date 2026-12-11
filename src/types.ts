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
  /** Contract tests of the item, copied by `nothing eject` when the registry publishes them. */
  tests?: RegistryFile[];
  /** Licence of the item, when it differs from the registry's. */
  license?: RegistryLicense;
}

export interface RegistryLicense {
  /** SPDX identifier, e.g. `MIT`. */
  spdx: string;
  /** Full text, with the copyright line. */
  text: string;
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
  /** Licence of every item, when the registry publishes it. */
  license?: RegistryLicense;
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
  /** Items extracted with `nothing eject`: the copy is the project's, these record where it came from. */
  ejected?: Record<string, EjectedEntry>;
}

/** What `nothing eject` records about one extracted item. Paths are relative to `componentsDir`. */
export interface EjectedEntry {
  /** Package the source came from, e.g. `@getnothing/ui`. */
  package: string;
  /** Version of that package the copy was taken from: the origin `nothing diff` compares with. */
  version: string;
  /** The registry it was read from. */
  registry: string;
  /** Project-relative path of the origin item kept at eject time (`.nothing/origin/<id>@<version>.json`). */
  snapshot: string;
  /** Source file path -> SHA-256 of its content at the origin. */
  files: Record<string, string>;
  /** Contract test path -> SHA-256 of its content at the origin. */
  tests: Record<string, string>;
  /** Path of the licence and provenance notice written next to the copy, or null. */
  notice: string | null;
  /** SHA-256 of the notice nothing wrote, so `update` keeps a notice you edited. */
  noticeHash: string | null;
  /** SPDX identifier of the origin licence, or null when the registry did not publish one. */
  license: string | null;
  /** npm packages the copy needs. */
  dependencies: string[];
  /** Registry ids the copy imports that stay managed by nothing (`add`, `diff`). */
  linked: string[];
}
