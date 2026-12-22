import { mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

const PREFIX = 'clipreframe-cli-';
/** Far longer than any command runs, so a folder in use is never touched. */
const STALE_MS = 24 * 60 * 60 * 1000;

function tryRemove(path: string): void {
  try {
    rmSync(path, { recursive: true, force: true });
  } catch {
    /* the browser may hold a file until the process ends; a later run removes the folder */
  }
}

/**
 * A folder for the browser files of one run, so that commands can run side by side and while the
 * app is open. Also removes what earlier runs could not.
 */
export function createSessionFolder(tempDir: string): { path: string; remove: () => void } {
  for (const name of readdirSync(tempDir)) {
    const path = join(tempDir, name);
    // Another run may remove the folder between the listing and this line.
    const modified = name.startsWith(PREFIX)
      ? statSync(path, { throwIfNoEntry: false })?.mtimeMs
      : undefined;
    if (modified !== undefined && Date.now() - modified > STALE_MS) {
      tryRemove(path);
    }
  }
  const path = mkdtempSync(join(tempDir, PREFIX));
  return {
    path,
    remove: () => {
      tryRemove(path);
    },
  };
}
