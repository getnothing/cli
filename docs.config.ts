import type { DocsConfig } from '@getnothing/docs';

/** The English list with another language's words, item by item, in the same order. */
function translate<T extends object>(items: T[], words: Array<Partial<T>>): T[] {
  return items.map((item, index) => ({ ...item, ...words[index] }));
}

const actions = [
  { label: 'Get started', href: '/getting-started/' },
  { label: 'Commands', href: '/commands/init/', variant: 'secondary' as const },
];

const features = [
  {
    title: 'Commands',
    description:
      'init, add, diff, list and theme apply, plus search. Pick one: the terminal replays it with its real arguments.',
    icon: 'terminal-window' as const,
  },
  {
    title: 'Your edits are kept',
    description:
      'nothing.json records the SHA-256 of every file written. Edit button.css: add refuses to overwrite it and diff --patch shows the change. --force is your call.',
    icon: 'shield-check' as const,
  },
  {
    title: 'Replayed output',
    description:
      'The lines the CLI printed in an example Vite project, replayed line by line. Paths and the detected stack come from your own project.',
    icon: 'terminal' as const,
  },
  {
    title: 'Exit codes',
    description:
      '0 when it worked, 1 when it refused or a command was misused, 2 for an invalid flag or an unexpected failure. Scripts and CI can rely on them.',
    icon: 'gauge' as const,
  },
  {
    title: 'Zero runtime dependencies',
    description: 'Only Node built-ins: node:util, fetch, node:crypto and node:readline. Node 26 or later.',
    icon: 'package' as const,
  },
  {
    title: 'Works offline',
    description: '--registry takes a URL or a local directory, such as the registry built from a nothing ui checkout.',
    icon: 'wifi-slash' as const,
  },
];

const specs = [
  { label: 'Commands', value: '6' },
  { label: 'Options', value: '10' },
  { label: 'Exit codes', value: '3' },
  { label: 'Runtime dependencies', value: '0' },
  { label: 'Node', value: '26+' },
  { label: 'Licence', value: 'MIT' },
];

const nav = [
  { label: 'Docs', href: '/getting-started/' },
  { label: 'Commands', href: '/commands/init/' },
];

export default {
  project: 'cli',
  title: 'nothing cli',
  tagline: 'Copy nothing ui components into your project as source you own, and update them without losing your edits.',
  seo: {
    title: 'nothing cli — nothing ui components as source you own',
    description:
      'A command line that copies nothing ui components and their dependencies into your project, then shows and merges upstream changes without losing your edits.',
  },
  repo: 'getnothing/cli',
  version: { from: 'package.json' },
  contentDir: 'docs/site',
  home: {
    install: 'npx @getnothing/cli init',
    actions,
    demo: 'docs/site/_demo.tsx',
    features,
    specs,
  },
  nav,
  changelog: 'CHANGELOG.md',
  locales: ['en', 'fr', 'es'],
  translations: {
    fr: {
      tagline:
        'Copiez les composants de nothing ui dans votre projet, en code source qui vous appartient, et mettez-les à jour sans perdre vos modifications.',
      seo: {
        title: 'nothing cli — les composants nothing ui en code source',
        description:
          'Une ligne de commande qui copie les composants de nothing ui et leurs dépendances dans votre projet, puis les met à jour sans perdre vos modifications.',
      },
      nav: translate(nav, [{ label: 'Documentation' }, { label: 'Commandes' }]),
      home: {
        actions: translate(actions, [{ label: 'Bien démarrer' }, { label: 'Commandes' }]),
        features: translate(features, [
          {
            title: 'Commandes',
            description:
              'init, add, diff, list et theme apply, plus search. Choisissez-en une : le terminal la rejoue avec ses vrais arguments.',
          },
          {
            title: 'Vos modifications sont conservées',
            description:
              'nothing.json enregistre le SHA-256 de chaque fichier écrit. Modifiez button.css : add refuse de l’écraser et diff --patch montre le changement. --force, c’est vous qui décidez.',
          },
          {
            title: 'Sortie rejouée',
            description:
              'Les lignes que la CLI a affichées dans un projet Vite d’exemple, rejouées une à une. Les chemins et la stack détectée viennent de votre propre projet.',
          },
          {
            title: 'Codes de sortie',
            description:
              '0 quand tout a fonctionné, 1 quand elle a refusé ou qu’une commande a été mal utilisée, 2 pour une option invalide ou un échec inattendu. Les scripts et la CI peuvent s’y fier.',
          },
          {
            title: 'Aucune dépendance à l’exécution',
            description:
              'Uniquement les modules intégrés de Node : node:util, fetch, node:crypto et node:readline. Node 26 ou plus récent.',
          },
          {
            title: 'Fonctionne hors ligne',
            description:
              '--registry accepte une URL ou un dossier local, comme le registre généré depuis un clone de nothing ui.',
          },
        ]),
        specs: translate(specs, [
          { label: 'Commandes' },
          { label: 'Options' },
          { label: 'Codes de sortie' },
          { label: 'Dépendances à l’exécution' },
          { label: 'Node' },
          { label: 'Licence' },
        ]),
      },
    },
    es: {
      tagline:
        'Copia los componentes de nothing ui en tu proyecto como código fuente que es tuyo, y actualízalos sin perder tus cambios.',
      seo: {
        title: 'nothing cli — componentes de nothing ui como código tuyo',
        description:
          'Una línea de comandos que copia los componentes de nothing ui y sus dependencias en tu proyecto, y luego muestra y fusiona los cambios sin perder los tuyos.',
      },
      nav: translate(nav, [{ label: 'Documentación' }, { label: 'Comandos' }]),
      home: {
        actions: translate(actions, [{ label: 'Empezar' }, { label: 'Comandos' }]),
        features: translate(features, [
          {
            title: 'Comandos',
            description:
              'init, add, diff, list y theme apply, además de search. Elige uno: la terminal lo reproduce con sus argumentos reales.',
          },
          {
            title: 'Tus cambios se conservan',
            description:
              'nothing.json guarda el SHA-256 de cada archivo escrito. Edita button.css: add se niega a sobrescribirlo y diff --patch muestra el cambio. Usar --force es decisión tuya.',
          },
          {
            title: 'Salida reproducida',
            description:
              'Las líneas que la CLI imprimió en un proyecto Vite de ejemplo, reproducidas una a una. Las rutas y el stack detectado salen de tu propio proyecto.',
          },
          {
            title: 'Códigos de salida',
            description:
              '0 si todo fue bien, 1 si se negó o un comando se usó mal, 2 para una opción no válida o un fallo inesperado. Los scripts y la CI pueden confiar en ellos.',
          },
          {
            title: 'Cero dependencias en tiempo de ejecución',
            description:
              'Solo módulos integrados de Node: node:util, fetch, node:crypto y node:readline. Node 26 o posterior.',
          },
          {
            title: 'Funciona sin conexión',
            description:
              '--registry acepta una URL o una carpeta local, como el registro generado desde una copia de nothing ui.',
          },
        ]),
        specs: translate(specs, [
          { label: 'Comandos' },
          { label: 'Opciones' },
          { label: 'Códigos de salida' },
          { label: 'Dependencias en tiempo de ejecución' },
          { label: 'Node' },
          { label: 'Licencia' },
        ]),
      },
    },
  },
  // The JSON schema that `nothing.json` points at: https://cli.getnothing.dev/schema.json
  static: [{ from: 'docs/static', to: '.' }],
} satisfies DocsConfig;
