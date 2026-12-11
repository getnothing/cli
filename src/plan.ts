export type WriteAction = 'create' | 'update' | 'unchanged' | 'conflict';

/**
 * What `add` does with one file. Arguments are content hashes.
 * @param local hash of the file on disk, or null when it does not exist
 * @param recorded the hash recorded in `nothing.json`, if any
 * @param registry hash of the registry content
 */
export function planFile(local: string | null, recorded: string | undefined, registry: string): WriteAction {
  if (local === null) return 'create';
  if (local === registry) return 'unchanged';
  // The file differs from the registry: it is safe to overwrite only if it still is what the CLI wrote.
  return recorded !== undefined && recorded === local ? 'update' : 'conflict';
}

export type FileState = 'up-to-date' | 'modified' | 'upstream' | 'conflict' | 'missing';

/**
 * Compares the three versions of a file: the local one, the one recorded at install time and the registry one.
 * Arguments are content hashes (`local` is null when the file is gone).
 */
export function classifyFile(local: string | null, recorded: string | undefined, registry: string): FileState {
  if (local === null) return 'missing';
  if (local === registry) return 'up-to-date';
  const locallyChanged = recorded === undefined || local !== recorded;
  const upstreamChanged = recorded !== undefined && registry !== recorded;
  if (locallyChanged && upstreamChanged) return 'conflict';
  if (upstreamChanged) return 'upstream';
  return 'modified';
}
