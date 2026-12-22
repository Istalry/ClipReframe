import { app } from 'electron';

import { AppError, type ErrorCode } from '@shared/errors';

import { logOnlyProblems } from '../logger';
import { PresetsStore } from '../services/presets-store';

import { parseCommand } from './args';
import { runCommand, type CliOutput } from './commands';
import { helpText } from './help';
import { createSessionFolder } from './session-folder';

const EXIT = { done: 0, failed: 1, wrongInput: 2, checkFailed: 3 } as const;

const WRONG_INPUT: readonly ErrorCode[] = [
  'INVALID_INPUT',
  'FILE_NOT_FOUND',
  'PRESET_NOT_FOUND',
  'UNSUPPORTED_MEDIA',
];

interface Outcome {
  text: string;
  exitCode: number;
}

const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

const hasError = (output: CliOutput): boolean =>
  Array.isArray(output.issues) &&
  (output.issues as { level?: string }[]).some((issue) => issue.level === 'error');

/** One line per whole percent, so that a log stays readable. */
function progressPrinter(): (label: string, fraction: number) => void {
  let last = '';
  return (label, fraction) => {
    const line = `${label} ${Math.floor(fraction * 100)}%`;
    if (line !== last) {
      last = line;
      process.stderr.write(`${line}\n`);
    }
  };
}

/** Run one command and describe the result; never throws. */
export async function execute(args: readonly string[], signal: AbortSignal): Promise<Outcome> {
  try {
    const command = parseCommand(args);
    if (command.name === 'help') {
      return { text: helpText(app.getVersion()), exitCode: EXIT.done };
    }
    const output = await runCommand(command, {
      presets: PresetsStore.forUserData(app.getPath('userData')),
      signal,
      progress: progressPrinter(),
    });
    const failed = hasError(output);
    return {
      text: json({ ok: !failed, command: command.name, ...output }),
      exitCode: failed ? EXIT.checkFailed : EXIT.done,
    };
  } catch (err) {
    const error =
      err instanceof AppError
        ? err
        : new AppError('UNKNOWN', err instanceof Error ? err.message : String(err));
    return {
      text: json({ ok: false, error: error.toJSON() }),
      exitCode: WRONG_INPUT.includes(error.code) ? EXIT.wrongInput : EXIT.failed,
    };
  }
}

/** Entry point for `--cli`: no window, no update check, and nothing written to the app's data. */
export function runCli(args: readonly string[]): void {
  logOnlyProblems();
  // The app may be open with the same data folder, whose browser files only one process can use.
  const session = createSessionFolder(app.getPath('temp'));
  app.setPath('sessionData', session.path);
  app.disableHardwareAcceleration();
  // The page that draws the watermark closes before the job ends; that must not end the app.
  app.on('window-all-closed', () => undefined);

  const controller = new AbortController();
  for (const event of ['SIGINT', 'SIGTERM'] as const) {
    process.on(event, () => {
      controller.abort();
    });
  }
  // A reader that stops early (`| head`) closes the pipe; the job itself must still finish.
  process.stdout.on('error', () => undefined);
  process.stderr.on('error', () => undefined);

  void app.whenReady().then(async () => {
    const { text, exitCode } = await execute(args, controller.signal);
    // Exiting before the callback would cut a long result short.
    process.stdout.write(text, () => {
      session.remove();
      app.exit(exitCode);
    });
  });
}
