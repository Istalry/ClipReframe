import { existsSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { app } from 'electron';

import { buildRelaunchScript, psQuote, relaunchArgs } from '@shared/update/relaunch-script';

import { createLogger } from '../../logger';
import { run, spawnDetachedShell } from '../process';

const log = createLogger('update');

/**
 * Only a copy put in place by the installer can be replaced by it. The portable exe runs from a
 * temporary folder and an unpacked build has no uninstaller; both would leave the old copy behind.
 */
export function isInstalledCopy(): boolean {
  const uninstaller = `Uninstall ${basename(process.execPath)}`;
  return (
    app.isPackaged &&
    process.env.PORTABLE_EXECUTABLE_FILE === undefined &&
    existsSync(join(dirname(process.execPath), uninstaller))
  );
}

/**
 * Try to write: `fs.access` only reads the read-only attribute on Windows, never the folder's
 * permissions.
 */
export function folderNeedsElevation(folder: string): boolean {
  const probe = join(folder, `.update-write-probe-${process.pid}`);
  try {
    writeFileSync(probe, '');
  } catch {
    return true;
  }
  try {
    unlinkSync(probe);
  } catch {
    log.warn(`could not remove ${probe}`);
  }
  return false;
}

/**
 * Another ClipReframe window is a separate process running from the same folder. The installer
 * would kill it, and its export with it.
 */
export async function hasOtherInstance(): Promise<boolean> {
  const query =
    `@(Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -eq ${psQuote(process.execPath)} ` +
    `-and $_.ProcessId -ne ${process.pid} -and $_.CommandLine -notlike '*--type=*' }).Count`;
  try {
    const { stdout } = await run('powershell.exe', ['-NoProfile', '-Command', query], {
      failureCode: 'UPDATE_FAILED',
      cancelCode: 'UPDATE_CANCELLED',
    });
    return Number(stdout.trim()) > 0;
  } catch (err) {
    log.warn('could not look for other ClipReframe windows', err);
    return false;
  }
}

/** Hand over to the helper that installs the update once this process has exited. */
export function startInstallerAfterExit(installerPath: string, version: string): void {
  const folder = dirname(installerPath);
  const scriptPath = join(folder, 'install-update.ps1');
  const script = buildRelaunchScript({
    pid: process.pid,
    version,
    installerPath,
    appPath: process.execPath,
    appArgs: relaunchArgs(process.argv.slice(1)),
    elevate: folderNeedsElevation(dirname(process.execPath)),
    logPath: join(folder, 'install-update.log'),
  });
  // Windows PowerShell 5.1 reads a script without a BOM in the ANSI code page.
  writeFileSync(scriptPath, `\uFEFF${script}`, 'utf8');
  // `start` gives PowerShell a console: spawned detached without one, it exits at once.
  spawnDetachedShell(
    `start "" /min powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "${scriptPath}"`,
  );
}
