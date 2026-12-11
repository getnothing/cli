import type { DocsConfig } from '@getnothing/docs';

export default {
  project: 'cli',
  title: 'nothing cli',
  tagline: 'Copy nothing ui components into your project as source you own, and update them without losing your edits.',
  repo: 'getnothing/cli',
  version: { from: 'package.json' },
  contentDir: 'docs/site',
  home: false,
  nav: [
    { label: 'Docs', href: '/getting-started/' },
    { label: 'Commands', href: '/commands/init/' },
  ],
  changelog: 'CHANGELOG.md',
  // The JSON schema that `nothing.json` points at: https://getnothing.github.io/cli/schema.json
  static: [{ from: 'docs/static', to: '.' }],
} satisfies DocsConfig;
