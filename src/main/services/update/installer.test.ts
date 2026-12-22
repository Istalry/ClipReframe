import { existsSync } from 'node:fs';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';

import type { run as runType } from '../process';

import {
  folderNeedsElevation,
  hasOtherInstance,
  isInstalledCopy,
  startInstallerAfterExit,
} from './installer';

const electronApp = vi.hoisted(() => ({ isPackaged: true }));
const run = vi.fn<typeof runType>();
const spawnDetachedShell = vi.fn<(line: string) => void>();
vi.mock('electron', () => ({ app: electronApp }));
vi.mock('../process', () => ({
  run: (...args: Parameters<typeof runType>) => run(...args),
  spawnDetachedShell: (line: string) => {
    spawnDetachedShell(line);
  },
}));

const realExecPath = process.execPath;
let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'clipreframe-installer-é '));
  process.execPath = join(dir, 'ClipReframe.exe');
  run.mockReset();
  spawnDetachedShell.mockReset();
  electronApp.isPackaged = true;
});

afterEach(async () => {
  process.execPath = realExecPath;
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

describe('isInstalledCopy', () => {
  it('needs the uninstaller, a packaged build and no portable launcher', async () => {
    expect(isInstalledCopy()).toBe(false);
    await writeFile(join(dir, 'Uninstall ClipReframe.exe'), '');
    expect(isInstalledCopy()).toBe(true);
    vi.stubEnv('PORTABLE_EXECUTABLE_FILE', 'D:\\ClipReframe-0.2.0-portable.exe');
    expect(isInstalledCopy()).toBe(false);
    vi.unstubAllEnvs();
    electronApp.isPackaged = false;
    expect(isInstalledCopy()).toBe(false);
  });
});

describe('folderNeedsElevation', () => {
  it('writes to find out, and leaves nothing behind', async () => {
    expect(folderNeedsElevation(dir)).toBe(false);
    expect(await readdir(dir)).toEqual([]);
    expect(folderNeedsElevation(join(dir, 'missing'))).toBe(true);
  });
});

describe('hasOtherInstance', () => {
  it.each([
    ['0', false],
    ['2\r\n', true],
  ])('reads a count of %j', async (stdout, expected) => {
    run.mockResolvedValue({ stdout, stderr: '' });
    expect(await hasOtherInstance()).toBe(expected);
  });

  it('does not block the update when PowerShell is not usable', async () => {
    run.mockRejectedValue(new Error('blocked by policy'));
    expect(await hasOtherInstance()).toBe(false);
  });
});

describe('startInstallerAfterExit', () => {
  it('writes a script with a BOM and starts it through a console', async () => {
    startInstallerAfterExit(join(dir, 'setup.exe'), '0.3.0');
    const scriptPath = join(dir, 'install-update.ps1');
    const script = await readFile(scriptPath, 'utf8');
    expect(script.startsWith('\uFEFFStart-Transcript')).toBe(true);
    expect(script).toContain(`Wait-Process -Id ${process.pid}`);
    expect(script).not.toContain('RunAs');
    const line = spawnDetachedShell.mock.calls[0]?.[0] ?? '';
    expect(line).toMatch(/^start "" \/min powershell\.exe /);
    expect(line).toContain(`-File "${scriptPath}"`);
    expect(existsSync(join(dirname(scriptPath), basename(scriptPath)))).toBe(true);
  });
});
