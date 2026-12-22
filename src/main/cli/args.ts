import { parseArgs, type ParseArgsConfig } from 'node:util';

import { SUBTITLE_LANGUAGE_CODES, type SubtitleLanguage } from '@shared/constants';
import { AppError } from '@shared/errors';

/** Everything after this switch belongs to the command line; without it the app opens normally. */
export const CLI_SWITCH = '--cli';

export function cliArguments(argv: readonly string[]): string[] | null {
  const index = argv.indexOf(CLI_SWITCH);
  return index < 0 ? null : argv.slice(index + 1);
}

/** Options that describe a job, shared by `check`, `frame` and `render`. */
export interface JobOptions {
  video: string;
  config: string | null;
  /** False with `--no-config`: start from the built-in settings. */
  useDefaultConfig: boolean;
  project: string | null;
  cues: string | null;
  start: number | null;
  end: number | null;
}

export type CliCommand =
  | { name: 'help' }
  | { name: 'configs' }
  | { name: 'settings'; config: string | null; useDefaultConfig: boolean }
  | { name: 'probe'; video: string }
  | { name: 'check'; job: JobOptions }
  | {
      name: 'frame';
      job: JobOptions;
      at: number[];
      out: string;
      guides: boolean;
      asIs: boolean;
      overwrite: boolean;
    }
  | {
      name: 'render';
      job: JobOptions;
      out: string;
      encoder: 'auto' | 'cpu';
      overwrite: boolean;
    }
  | {
      name: 'transcribe';
      video: string;
      language: SubtitleLanguage;
      tracks: number[] | null;
      out: string | null;
      overwrite: boolean;
    };

const text = { type: 'string' } as const;
const flag = { type: 'boolean' } as const;

const CONFIG_OPTIONS = { config: text, 'no-config': flag } as const;
const JOB_OPTIONS = {
  ...CONFIG_OPTIONS,
  project: text,
  cues: text,
  start: text,
  end: text,
} as const;

const invalid = (message: string): AppError =>
  new AppError('INVALID_INPUT', message, 'Run with --help to see the commands and their options.');

type Options = NonNullable<ParseArgsConfig['options']>;

const parseStrict = <T extends Options>(args: string[], options: T) =>
  parseArgs({ args, options, allowPositionals: true, strict: true });

function parse<T extends Options>(
  args: string[],
  options: T,
  paths: 0 | 1,
): { values: ReturnType<typeof parseStrict<T>>['values']; video: string } {
  let parsed: ReturnType<typeof parseStrict<T>>;
  try {
    parsed = parseStrict(args, options);
  } catch (err) {
    throw invalid(err instanceof Error ? err.message : String(err));
  }
  const words: string[] = parsed.positionals;
  if (words.length < paths) {
    throw invalid('Give the path of a video');
  }
  const unexpected = words[paths];
  if (unexpected !== undefined) {
    throw invalid(`Unexpected argument "${unexpected}". Put paths with spaces in quotes.`);
  }
  return { values: parsed.values, video: words[0] ?? '' };
}

function seconds(value: string, option: string): number {
  const n = Number(value);
  if (value.trim() === '' || !Number.isFinite(n) || n < 0) {
    throw invalid(`${option} must be a number of seconds, not "${value}"`);
  }
  return n;
}

const optionalSeconds = (value: string | undefined, option: string): number | null =>
  value === undefined ? null : seconds(value, option);

function required(value: string | undefined, option: string): string {
  if (!value) {
    throw invalid(`${option} is required`);
  }
  return value;
}

function oneOf<T extends string>(value: string, allowed: readonly T[], option: string): T {
  const found = allowed.find((a) => a === value);
  if (!found) {
    throw invalid(`${option} must be one of ${allowed.join(', ')}, not "${value}"`);
  }
  return found;
}

interface JobValues {
  config?: string | undefined;
  'no-config'?: boolean | undefined;
  project?: string | undefined;
  cues?: string | undefined;
  start?: string | undefined;
  end?: string | undefined;
}

function configOf(values: JobValues): { config: string | null; useDefaultConfig: boolean } {
  if (values.config !== undefined && values['no-config']) {
    throw invalid('Use either --config or --no-config');
  }
  return { config: values.config ?? null, useDefaultConfig: values['no-config'] !== true };
}

const jobOf = (video: string, values: JobValues): JobOptions => ({
  video,
  ...configOf(values),
  project: values.project ?? null,
  cues: values.cues ?? null,
  start: optionalSeconds(values.start, '--start'),
  end: optionalSeconds(values.end, '--end'),
});

/** Turn the words typed after `--cli` into a command, or throw INVALID_INPUT. */
export function parseCommand(args: readonly string[]): CliCommand {
  const [name, ...rest] = args;
  if (name === undefined || name === 'help' || args.includes('--help') || args.includes('-h')) {
    return { name: 'help' };
  }
  switch (name) {
    case 'configs':
      parse(rest, {}, 0);
      return { name };
    case 'settings':
      return { name, ...configOf(parse(rest, CONFIG_OPTIONS, 0).values) };
    case 'probe':
      return { name, video: parse(rest, {}, 1).video };
    case 'check': {
      const { values, video } = parse(rest, JOB_OPTIONS, 1);
      return { name, job: jobOf(video, values) };
    }
    case 'frame': {
      const options = {
        ...JOB_OPTIONS,
        at: text,
        out: text,
        guides: flag,
        'as-is': flag,
        overwrite: flag,
      };
      const { values, video } = parse(rest, options, 1);
      return {
        name,
        job: jobOf(video, values),
        at: required(values.at, '--at')
          .split(',')
          .map((t) => seconds(t, '--at')),
        out: required(values.out, '--out'),
        guides: values.guides === true,
        asIs: values['as-is'] === true,
        overwrite: values.overwrite === true,
      };
    }
    case 'render': {
      const options = { ...JOB_OPTIONS, out: text, encoder: text, overwrite: flag };
      const { values, video } = parse(rest, options, 1);
      return {
        name,
        job: jobOf(video, values),
        out: required(values.out, '--out'),
        encoder: oneOf(values.encoder ?? 'auto', ['auto', 'cpu'], '--encoder'),
        overwrite: values.overwrite === true,
      };
    }
    case 'transcribe': {
      const options = { language: text, tracks: text, out: text, overwrite: flag };
      const { values, video } = parse(rest, options, 1);
      return {
        name,
        video,
        language: oneOf(values.language ?? 'auto', SUBTITLE_LANGUAGE_CODES, '--language'),
        tracks:
          values.tracks === undefined
            ? null
            : values.tracks.split(',').map((t) => {
                if (!/^\d+$/.test(t.trim())) {
                  throw invalid(
                    `--tracks must be track numbers such as 0,2, not "${values.tracks ?? ''}"`,
                  );
                }
                return Number(t);
              }),
        out: values.out ?? null,
        overwrite: values.overwrite === true,
      };
    }
    default:
      throw invalid(`Unknown command "${name}"`);
  }
}
