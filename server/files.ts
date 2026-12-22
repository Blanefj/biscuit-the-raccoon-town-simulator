import { closeSync, fsyncSync, openSync, readFileSync, renameSync, writeSync } from 'node:fs';

/** Replace a file so that a crash at any moment leaves either the old one or the new one, never half of each. */
export function writeSafely(path: string, data: string): void {
  const next = `${path}.next`;
  const fd = openSync(next, 'w', 0o600);
  try { writeSync(fd, data); fsyncSync(fd); } finally { closeSync(fd); }
  renameSync(next, path);
}
/** null when there is no such file. Anything else that goes wrong is the caller's to hear about. */
export function readIfThere(path: string): string | null {
  try { return readFileSync(path, 'utf8'); } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw e;
  }
}
/** Is this folder on a disk of its own? In a container, a plain folder is lost on every restart, and the day's spending with it. */
export function onItsOwnDisk(dir: string): boolean {
  try {
    return readFileSync('/proc/self/mounts', 'utf8').split('\n').some((l) => {
      const at = l.split(' ')[1];
      return at !== undefined && at !== '/' && (dir === at || dir.startsWith(`${at}/`));
    });
  } catch { return false; }
}
