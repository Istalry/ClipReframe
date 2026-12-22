import { existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createSessionFolder } from './session-folder';

describe('createSessionFolder', () => {
  it('makes a new folder and removes only its own old ones', () => {
    const root = mkdtempSync(join(tmpdir(), 'clipreframe-session-'));
    const [old, recent, foreign] = ['clipreframe-cli-old', 'clipreframe-cli-new', 'other'].map(
      (name) => join(root, name),
    ) as [string, string, string];
    [old, recent, foreign].forEach((path) => {
      mkdirSync(path);
    });
    const twoDaysAgo = new Date(Date.now() - 48 * 3600 * 1000);
    utimesSync(old, twoDaysAgo, twoDaysAgo);
    utimesSync(foreign, twoDaysAgo, twoDaysAgo);

    const session = createSessionFolder(root);
    expect([old, recent, foreign, session.path].map((p) => existsSync(p))).toEqual([
      false,
      true,
      true,
      true,
    ]);
    session.remove();
    expect(existsSync(session.path)).toBe(false);
    rmSync(root, { recursive: true });
  });
});
