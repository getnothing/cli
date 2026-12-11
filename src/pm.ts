import { spawnSync } from 'node:child_process';

import type { PackageManager } from './detect.ts';

export function installCommand(pm: PackageManager, packages: string[]): { command: string; args: string[] } {
  switch (pm) {
    case 'npm':
      return { command: 'npm', args: ['install', ...packages] };
    default:
      return { command: pm, args: ['add', ...packages] };
  }
}

/** Installs npm packages with the project's package manager. Returns the exit status. */
export function installPackages(pm: PackageManager, packages: string[], cwd: string): number {
  const { command, args } = installCommand(pm, packages);
  const result = spawnSync(command, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
  return result.status ?? 1;
}
