import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export type PackageManager = 'pnpm' | 'npm' | 'yarn' | 'bun';
export type Framework = 'next' | 'vite' | 'unknown';

export interface ProjectInfo {
  hasPackageJson: boolean;
  typescript: boolean;
  /** Declared React range, or null. */
  react: string | null;
  /** True when the declared React range allows 19 or newer. */
  react19: boolean;
  framework: Framework;
  tailwind: boolean;
  srcDir: boolean;
  /** Path alias from tsconfig `paths`, e.g. `{ prefix: '@/', dir: 'src' }`. */
  alias: { prefix: string; dir: string } | null;
  packageManager: PackageManager;
  dependencies: string[];
}

interface PackageJson {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  packageManager?: string;
}

/** Strips comments and trailing commas so a `tsconfig.json` can go through `JSON.parse`. */
export function parseJsonc(text: string): unknown {
  let out = '';
  let i = 0;
  while (i < text.length) {
    const char = text.charAt(i);
    if (char === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
      out += text.slice(i, j + 1);
      i = j + 1;
    } else if (char === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++;
    } else if (char === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      i = end === -1 ? text.length : end + 2;
    } else {
      out += char;
      i++;
    }
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, '$1'));
}

export function detectAlias(tsconfig: unknown): ProjectInfo['alias'] {
  const options = (tsconfig as { compilerOptions?: { baseUrl?: string; paths?: Record<string, string[]> } } | null)
    ?.compilerOptions;
  const paths = options?.paths;
  if (!paths) return null;
  const candidates = Object.entries(paths).filter(([key, value]) => key.endsWith('/*') && value[0]?.endsWith('/*'));
  const picked = candidates.find(([key]) => key === '@/*') ?? candidates[0];
  if (!picked) return null;
  const base = (options?.baseUrl ?? '.').replace(/^\.\/?/, '').replace(/\/$/, '');
  const target = (picked[1][0] ?? '').slice(0, -2).replace(/^\.\//, '').replace(/^\.$/, '');
  const dir = [base, target].filter(Boolean).join('/');
  return { prefix: picked[0].slice(0, -1), dir };
}

export function detectPackageManager(cwd: string, packageManagerField?: string): PackageManager {
  if (existsSync(join(cwd, 'pnpm-lock.yaml'))) return 'pnpm';
  if (existsSync(join(cwd, 'bun.lock')) || existsSync(join(cwd, 'bun.lockb'))) return 'bun';
  if (existsSync(join(cwd, 'yarn.lock'))) return 'yarn';
  if (existsSync(join(cwd, 'package-lock.json'))) return 'npm';
  const declared = packageManagerField?.split('@')[0];
  if (declared === 'pnpm' || declared === 'yarn' || declared === 'bun' || declared === 'npm') return declared;
  return 'npm';
}

/** Does a semver range allow a major version of at least `major`? Loose on purpose: it reads each comparator's major. */
export function rangeAllows(range: string, major: number): boolean {
  if (/^(\*|x|latest|next|canary|rc|beta)$/i.test(range.trim())) return true;
  return range.split('||').some((part) => {
    const match = /(\d+)/.exec(part);
    if (!match) return true;
    return Number(match[1]) >= major || /^\s*>/.test(part);
  });
}

function detectFramework(dependencies: Record<string, string>): Framework {
  if ('next' in dependencies) return 'next';
  if ('vite' in dependencies) return 'vite';
  return 'unknown';
}

export async function detectProject(cwd: string): Promise<ProjectInfo> {
  const packagePath = join(cwd, 'package.json');
  const hasPackageJson = existsSync(packagePath);
  const pkg: PackageJson = hasPackageJson ? (JSON.parse(await readFile(packagePath, 'utf8')) as PackageJson) : {};
  const all = { ...pkg.devDependencies, ...pkg.dependencies };

  const tsconfigPath = join(cwd, 'tsconfig.json');
  let alias: ProjectInfo['alias'] = null;
  const hasTsconfig = existsSync(tsconfigPath);
  if (hasTsconfig) {
    try {
      alias = detectAlias(parseJsonc(await readFile(tsconfigPath, 'utf8')));
    } catch {
      alias = null;
    }
  }
  if (!alias && existsSync(join(cwd, 'jsconfig.json'))) {
    try {
      alias = detectAlias(parseJsonc(await readFile(join(cwd, 'jsconfig.json'), 'utf8')));
    } catch {
      alias = null;
    }
  }

  const react = all['react'] ?? null;
  const tailwindRange = all['tailwindcss'];
  return {
    hasPackageJson,
    typescript: hasTsconfig || 'typescript' in all,
    react,
    react19: react !== null && rangeAllows(react, 19),
    framework: detectFramework(all),
    tailwind: tailwindRange !== undefined && rangeAllows(tailwindRange, 4),
    srcDir: existsSync(join(cwd, 'src')),
    alias,
    packageManager: detectPackageManager(cwd, pkg.packageManager),
    dependencies: Object.keys(all),
  };
}
