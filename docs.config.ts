import type { DocsConfig } from '@getnothing/docs';

export default {
  project: 'cli',
  title: 'nothing cli',
  tagline: 'Copy nothing ui components into your project as source you own, and update them without losing your edits.',
  repo: 'getnothing/cli',
  version: { from: 'package.json' },
  contentDir: 'docs/site',
  home: {
    install: 'npx @getnothing/cli init',
    actions: [
      { label: 'Get started', href: '/getting-started/' },
      { label: 'Commands', href: '/commands/init/', variant: 'secondary' },
    ],
    demo: 'docs/site/_demo.tsx',
    features: [
      {
        title: 'Commands',
        description:
          'init, add, diff, list and theme apply, plus search. Pick one: the terminal replays it with its real arguments.',
        icon: 'terminal-window',
      },
      {
        title: 'Your edits are kept',
        description:
          'nothing.json records the SHA-256 of every file written. Edit button.css: add refuses to overwrite it and diff --patch shows the change. --force is your call.',
        icon: 'shield-check',
      },
      {
        title: 'Replayed output',
        description:
          'The lines the CLI printed in an example Vite project, replayed line by line. Paths and the detected stack come from your own project.',
        icon: 'terminal',
      },
      {
        title: 'Exit codes',
        description:
          '0 when it worked, 1 when it refused or a command was misused, 2 for an invalid flag or an unexpected failure. Scripts and CI can rely on them.',
        icon: 'gauge',
      },
      {
        title: 'Zero runtime dependencies',
        description: 'Only Node built-ins: node:util, fetch, node:crypto and node:readline. Node 26 or later.',
        icon: 'package',
      },
      {
        title: 'Works offline',
        description:
          '--registry takes a URL or a local directory, such as the registry built from a nothing ui checkout.',
        icon: 'wifi-slash',
      },
    ],
    specs: [
      { label: 'Commands', value: '6' },
      { label: 'Options', value: '10' },
      { label: 'Exit codes', value: '3' },
      { label: 'Runtime dependencies', value: '0' },
      { label: 'Node', value: '26+' },
      { label: 'Licence', value: 'MIT' },
    ],
  },
  nav: [
    { label: 'Docs', href: '/getting-started/' },
    { label: 'Commands', href: '/commands/init/' },
  ],
  changelog: 'CHANGELOG.md',
  // The JSON schema that `nothing.json` points at: https://getnothing.github.io/cli/schema.json
  static: [{ from: 'docs/static', to: '.' }],
} satisfies DocsConfig;
