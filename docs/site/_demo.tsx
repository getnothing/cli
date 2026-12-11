// The home's live demo: pick a command and the terminal replays what the CLI printed when it ran in an example project.
// Every output line below was captured from `nothing` 0.1.0 run against the published registry, in an example Vite
// project (React 19, TypeScript, pnpm, a `@/*` path alias). The UI labels it as a replay of that example.
// The surrounding UI speaks the page's language; commands and CLI output stay as the CLI prints them, in English.
import { useI18n } from '@getnothing/docs';
import { ArrowCounterClockwiseIcon } from '@getnothing/icons';
import { Badge, IconButton, Switch, Tabs, TabsContent, TabsList, TabsTrigger } from '@getnothing/ui';
import { useEffect, useRef, useState } from 'react';

import './_demo.css';

const en = {
  command: 'Command',
  edit: 'Edit button.css',
  replay: 'Replay',
  project: 'example Vite project, pnpm',
  runAgain: 'Run again',
  filesWritten: 'Files written',
  exitCode: 'Exit code',
  /** What each run wrote to disk, for the readout. */
  written: {
    none: '0',
    init: '1 · nothing.json',
    add: '7 · 6 files, nothing.json',
    theme: '2 · theme css, nothing.json',
  },
};
type Copy = typeof en;
const fr: Copy = {
  command: 'Commande',
  edit: 'Modifier button.css',
  replay: 'Enregistrement',
  project: 'projet Vite d’exemple, pnpm',
  runAgain: 'Relancer',
  filesWritten: 'Fichiers écrits',
  exitCode: 'Code de sortie',
  written: {
    none: '0',
    init: '1 · nothing.json',
    add: '7 · 6 fichiers, nothing.json',
    theme: '2 · CSS du thème, nothing.json',
  },
};
const es: Copy = {
  command: 'Comando',
  edit: 'Editar button.css',
  replay: 'Grabación',
  project: 'proyecto Vite de ejemplo, pnpm',
  runAgain: 'Volver a ejecutar',
  filesWritten: 'Archivos escritos',
  exitCode: 'Código de salida',
  written: {
    none: '0',
    init: '1 · nothing.json',
    add: '7 · 6 archivos, nothing.json',
    theme: '2 · CSS del tema, nothing.json',
  },
};
const COPY = { en, fr, es };

/** ANSI styles the CLI paints with on a TTY: bold, dim, green, yellow, red. */
type Tone = 'b' | 'd' | 'g' | 'y' | 'r';
type Segment = string | readonly [Tone, string];
type Line = readonly Segment[];

interface Run {
  command: string;
  lines: readonly Line[];
  /** What the run wrote to disk, for the readout: a key of `Copy['written']`. */
  written: keyof Copy['written'];
  exit: number;
}

const COMMANDS = ['init', 'add', 'diff', 'list', 'theme'] as const;
type Command = (typeof COMMANDS)[number];

const DIR = 'src/components/ui';
const BUTTON_FILES = [
  'utils/compose-refs.ts',
  'utils/cx.ts',
  'primitives/slot/slot.tsx',
  'components/button/button.css',
  'components/button/button.tsx',
  'components/button/index.ts',
];
const BUTTON_FILES_SORTED = [...BUTTON_FILES].sort();
const STYLES_NOTE: Line = [
  `Component styles are in ${DIR}; `,
  ['d', '`@getnothing/ui/styles.css` already covers them if you import it.'],
];

const INIT: Run = {
  command: 'nothing init --yes',
  lines: [
    [['b', 'nothing'], ' initialised: wrote nothing.json'],
    [],
    ['Detected'],
    ['  yes  TypeScript'],
    ['  yes  React 19 (declared ^19.2.0)'],
    ['  vite  framework'],
    ['  no   Tailwind CSS v4'],
    ['  @/* -> src  path alias'],
    ['  pnpm  package manager'],
    [],
    [['b', 'Next steps']],
    ['1. Import the styles once, at the root of your app (your source files are not edited):'],
    [['d', "     import '@getnothing/ui/styles.css';"]],
    ['   Install the package for them: pnpm add @getnothing/ui'],
    ['2. Apply a theme:  nothing theme apply neutral'],
    ['3. Add components: nothing add button'],
  ],
  written: 'init',
  exit: 0,
};

const ADD: Run = {
  command: 'nothing add button',
  lines: [
    ...BUTTON_FILES.map((path): Line => [['g', 'created'], `    ${DIR}/${path}`]),
    [],
    [['b', 'Done'], ': 6 created, 0 updated, 0 overwritten, 0 unchanged.'],
    STYLES_NOTE,
  ],
  written: 'add',
  exit: 0,
};

const ADD_REFUSED: Run = {
  command: 'nothing add button',
  lines: [
    ['error: Refusing to overwrite files with local changes (nothing was written):'],
    [`  ${DIR}/components/button/button.css`],
    ['Run `nothing diff --patch` to review them, or pass --force to overwrite.'],
  ],
  written: 'none',
  exit: 1,
};

const DIFF: Run = {
  command: 'nothing diff --patch',
  lines: [
    ...BUTTON_FILES_SORTED.map((path): Line => [['d', 'up to date       '], ` ${DIR}/${path}`]),
    [],
    [['b', '6'], ' file(s) checked, all up to date.'],
  ],
  written: 'none',
  exit: 0,
};

const CSS = `${DIR}/components/button/button.css`;
const DIFF_EDITED: Run = {
  command: 'nothing diff --patch',
  lines: [
    [['y', 'modified locally '], ` ${CSS}`],
    [],
    [`--- a/${CSS} (local)`],
    [`+++ b/${CSS} (registry)`],
    ['@@ -4,7 +4,7 @@'],
    ['     --nt-button-height: var(--nt-control-height-md);'],
    ['     --nt-button-padding-x: var(--nt-control-padding-md);'],
    ['     --nt-button-gap: var(--nt-space-2);'],
    [['r', '-    --nt-button-radius: var(--nt-radius-full);']],
    [['g', '+    --nt-button-radius: var(--nt-radius-control);']],
    ['     --nt-button-font-size: var(--nt-text-md);'],
    ['     --nt-button-font-weight: var(--nt-weight-medium);'],
    ['     --nt-button-border-width: var(--nt-border-width);'],
    [],
    ...BUTTON_FILES_SORTED.filter((path) => !CSS.endsWith(path)).map((path): Line => [
      ['d', 'up to date       '],
      ` ${DIR}/${path}`,
    ]),
    [],
    [['b', '6'], ' file(s) checked, 1 differ.'],
  ],
  written: 'none',
  exit: 0,
};

const COMPONENTS: ReadonlyArray<readonly [string, string, string]> = [
  [
    'badge',
    'data-display',
    'A small non-interactive pill for a status, a count or a category. Three variants, six tones, two sizes.',
  ],
  [
    'button',
    'foundations',
    'Triggers an action. Five variants, three tones, three sizes, loading and disabled states.',
  ],
  [
    'checkbox',
    'forms',
    'A tri-state checkbox (checked, unchecked, indeterminate) that works in native forms: name, value, required validation and reset.',
  ],
  [
    'dialog',
    'overlays',
    'A window over the page for a task or a decision. Modal by default: focus is trapped and restored, the page is inert and does not scroll; Escape and a click on the backdrop close it. Full screen on narrow viewports.',
  ],
  [
    'field',
    'forms',
    'Groups a label, a control, a description and an error message, and wires their ids and states into the control. Also ships the standalone `Label`.',
  ],
  [
    'icon-button',
    'foundations',
    'A square Button for a single icon. Same variants, tones, sizes and loading state as Button; the accessible name is required.',
  ],
  [
    'input',
    'forms',
    'Single-line text input with three sizes, an invalid state and start / end slots for icons, prefixes, units or buttons.',
  ],
  [
    'popover',
    'overlays',
    'Rich, interactive content in a floating panel anchored to a trigger. Non-modal by default, modal on demand; focus moves in and returns, Escape and outside clicks dismiss it.',
  ],
  ['separator', 'data-display', 'A horizontal or vertical line that divides content, optionally with a centred label.'],
  [
    'switch',
    'forms',
    'An on / off switch for settings that take effect at once. Two sizes, and native form support: name, value, required validation and reset.',
  ],
  [
    'tabs',
    'navigation',
    'Layered sections of content shown one at a time. Underline, pills and enclosed variants, two sizes, an animated active indicator, horizontal or vertical, automatic or manual activation.',
  ],
  [
    'tooltip',
    'overlays',
    'A short text description of a control, shown on hover after a delay and immediately on keyboard focus. Shared delays across tooltips, hoverable content with a grace area, animated from its side.',
  ],
];

const LIST: Run = {
  command: 'nothing list',
  lines: [
    ...COMPONENTS.map(([slug, category, description]): Line => [
      ['b', slug.padEnd(11)],
      '  ',
      ['d', category.padEnd(14)],
      ` ${description}`,
    ]),
    [],
    ['12 component(s) in @getnothing/ui 0.11.2.'],
  ],
  written: 'none',
  exit: 0,
};

const THEME: Run = {
  command: 'nothing theme apply editorial',
  lines: [
    [['b', 'Theme'], ' editorial written to src/styles/nothing-theme.css'],
    [],
    ['Import it once, after the nothing ui styles:'],
    [['d', "  import '@getnothing/ui/styles.css';"]],
    [['d', "  import './styles/nothing-theme.css';"]],
    [],
    ['Then select it on the root element: <html data-nt-theme="editorial">'],
  ],
  written: 'theme',
  exit: 0,
};

function runOf(command: Command, edited: boolean): Run {
  if (command === 'init') return INIT;
  if (command === 'add') return edited ? ADD_REFUSED : ADD;
  if (command === 'diff') return edited ? DIFF_EDITED : DIFF;
  if (command === 'list') return LIST;
  return THEME;
}

/** Ticks of a replay: one per typed character, then one per output line. */
const length = (run: Run) => run.command.length + run.lines.length;
const DONE = Number.POSITIVE_INFINITY;

function Output({ run, tick }: { run: Run; tick: number }) {
  const typed = Math.min(tick, run.command.length);
  const shown = Math.max(0, tick - run.command.length);
  return (
    <pre className="cli-demo-pre">
      <code>
        <span className="cli-demo-prompt">my-app $ </span>
        {run.command.slice(0, typed)}
        {typed < run.command.length && <span className="cli-demo-caret" />}
        {'\n'}
        {run.lines.slice(0, shown).map((line, index) => (
          <span key={index} className="cli-demo-line">
            {line.map((segment, at) =>
              typeof segment === 'string' ? (
                segment
              ) : (
                <span key={at} data-tone={segment[0]}>
                  {segment[1]}
                </span>
              ),
            )}
            {'\n'}
          </span>
        ))}
      </code>
    </pre>
  );
}

export default function Demo() {
  const copy = COPY[useI18n().locale];
  const [command, setCommand] = useState<Command>('add');
  const [edited, setEdited] = useState(false);
  // Prerendered and before any interaction, the run is finished: the screen is never empty.
  const [tick, setTick] = useState(DONE);
  const [screen, setScreen] = useState<HTMLDivElement | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const run = runOf(command, edited);
  const running = tick < length(run);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  // Follow the output while it prints, like a terminal does.
  useEffect(() => {
    if (running && screen) screen.scrollTop = screen.scrollHeight;
  }, [running, tick, screen]);

  const replay = (next: Run) => {
    window.clearTimeout(timer.current);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTick(DONE);
      return;
    }
    let at = 0;
    setTick(0);
    const step = () => {
      at += 1;
      setTick(at >= length(next) ? DONE : at);
      if (at < length(next)) timer.current = window.setTimeout(step, at < next.command.length ? 32 : 70);
    };
    timer.current = window.setTimeout(step, 260);
  };

  const choose = (value: string) => {
    const next = value as Command;
    setCommand(next);
    replay(runOf(next, edited));
  };

  const edit = (value: boolean) => {
    setEdited(value);
    if (command === 'add' || command === 'diff') replay(runOf(command, value));
  };

  return (
    <Tabs className="cli-demo" value={command} onValueChange={choose} variant="pills" size="sm">
      <div className="cli-demo-controls">
        <div data-nd-part="1">
          <TabsList aria-label={copy.command}>
            {COMMANDS.map((name) => (
              <TabsTrigger key={name} value={name}>
                {name}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <div data-nd-part="2" className="cli-demo-edit">
          <Switch id="cli-demo-edit" checked={edited} onCheckedChange={edit} size="sm" />
          <label htmlFor="cli-demo-edit">{copy.edit}</label>
        </div>
      </div>

      <div className="cli-demo-terminal" data-nd-part="3">
        <div className="cli-demo-bar">
          <Badge variant="soft" tone="neutral" size="sm">
            {copy.replay}
          </Badge>
          <span className="cli-demo-project">{copy.project}</span>
          <IconButton aria-label={copy.runAgain} variant="ghost" tone="neutral" size="sm" onClick={() => replay(run)}>
            <ArrowCounterClockwiseIcon />
          </IconButton>
        </div>
        {COMMANDS.map((name) => (
          <TabsContent
            key={name}
            value={name}
            ref={name === command ? setScreen : undefined}
            className="cli-demo-screen"
          >
            <Output run={runOf(name, edited)} tick={name === command ? tick : DONE} />
          </TabsContent>
        ))}
      </div>

      <dl className="nd-readout" data-nd-part="4" aria-live="polite">
        <div>
          <dt>{copy.command}</dt>
          <dd>{run.command}</dd>
        </div>
        <div>
          <dt>{copy.filesWritten}</dt>
          <dd>{running ? '…' : copy.written[run.written]}</dd>
        </div>
        <div>
          <dt>{copy.exitCode}</dt>
          <dd>{running ? '…' : run.exit}</dd>
        </div>
      </dl>
    </Tabs>
  );
}
