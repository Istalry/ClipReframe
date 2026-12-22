import { existsSync } from 'node:fs';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';

import { defaultAudioSelection } from '@shared/audio';
import { checkJob, describeCrops, watermarkBoxes, type CheckIssue } from '@shared/cli/check';
import { AppError } from '@shared/errors';
import { resolveEncoder } from '@shared/export/encoders';
import { outputDuration } from '@shared/export/frames';
import { MOVE_INTERVAL } from '@shared/watermark/placement';
import { readPngSize } from '@shared/watermark/png';

import { detectHardwareEncoders } from '../services/encoders';
import { runExport } from '../services/ffmpeg';
import { grabFrames, runFrames, type FrameTarget } from '../services/frames';
import type { PresetsStore } from '../services/presets-store';
import { runTranscription } from '../services/whisper';

import type { CliCommand } from './args';
import { loadConfiguration, probeFile, resolveJob, type Job } from './job';
import { drawWatermarkPng } from './watermark';

export interface CliContext {
  presets: PresetsStore;
  signal: AbortSignal;
  /** Tell a person or a script that waits how far a long command is. */
  progress: (label: string, fraction: number) => void;
}

/** What a command prints, next to `ok` and `command`. */
export type CliOutput = Record<string, unknown>;

type Command<N extends CliCommand['name']> = Extract<CliCommand, { name: N }>;
type Watermark = Uint8Array<ArrayBuffer> | null;

function refuseExisting(paths: readonly string[], overwrite: boolean): void {
  const existing = overwrite ? undefined : paths.find((path) => existsSync(path));
  if (existing) {
    throw new AppError(
      'INVALID_INPUT',
      `${existing} already exists`,
      'Choose another name, or add --overwrite.',
    );
  }
}

function refuseSource(path: string, job: Job): void {
  const inputs = [job.request.source.path, job.request.outro?.path];
  if (inputs.some((input) => input?.toLowerCase() === path.toLowerCase())) {
    throw new AppError('INVALID_INPUT', '--out would replace a video this job reads');
  }
}

const issuesOf = (job: Job, watermark: Watermark): CheckIssue[] =>
  checkJob({
    ...job.request,
    exportTracks: job.request.audio.exportTracks,
    adjusted: job.adjusted,
    watermark: watermark ? readPngSize(watermark) : null,
  });

/** Stop on an error that would produce the wrong video; hand the warnings back for the result. */
function requireValid(job: Job, watermark: Watermark): CheckIssue[] {
  const issues = issuesOf(job, watermark);
  const error = issues.find((issue) => issue.level === 'error');
  if (error) {
    throw new AppError('INVALID_INPUT', error.message, error.code);
  }
  return issues;
}

async function check({ job: options }: Command<'check'>, ctx: CliContext): Promise<CliOutput> {
  const job = await resolveJob(ctx.presets, options);
  const { settings, cues, trim, outro } = job.request;
  const watermark = await drawWatermarkPng(settings.watermark);
  const boxes = watermarkBoxes(settings, watermark ? readPngSize(watermark) : null);
  return {
    configuration: job.configuration,
    source: job.request.source,
    duration: outputDuration({ ...inputOf(job) }),
    trim,
    crops: describeCrops(job.request),
    watermark:
      boxes.length > 0 ? { boxes, secondsPerBox: boxes.length > 1 ? MOVE_INTERVAL : null } : null,
    subtitles: settings.subtitles.enabled ? { cues: cues.length } : null,
    outro: settings.outro ? { ...settings.outro, found: outro !== null } : null,
    issues: issuesOf(job, watermark),
  };
}

/** The parts of a job that decide how long the exported video is. */
const inputOf = (job: Job): Parameters<typeof outputDuration>[0] => ({
  ...job.request,
  subtitlesFile: null,
  fontsDir: '',
  outputPath: '',
});

/** One time and a `.png` name give that file; anything else is a folder of `frame-<time>s.png`. */
export function frameTargets(at: readonly number[], out: string): FrameTarget[] {
  const path = resolve(out);
  const times = [...new Set(at)];
  const [first] = times;
  if (extname(path).toLowerCase() === '.png') {
    if (first === undefined || times.length > 1) {
      throw new AppError('INVALID_INPUT', 'With several times, --out must be a folder');
    }
    return [{ time: first, path }];
  }
  return times.map((time) => ({ time, path: join(path, `frame-${time}s.png`) }));
}

function refuseBeyond(at: readonly number[], duration: number): void {
  const late = at.find((time) => time > duration + 0.05);
  if (late !== undefined) {
    throw new AppError(
      'INVALID_INPUT',
      `--at ${late} is after the end of the video (${duration} s)`,
    );
  }
}

async function makeFolders(paths: readonly string[]): Promise<void> {
  for (const folder of new Set(paths.map(dirname))) {
    await mkdir(folder, { recursive: true });
  }
}

async function frame(command: Command<'frame'>, ctx: CliContext): Promise<CliOutput> {
  const targets = frameTargets(command.at, command.out);
  const paths = targets.map((t) => t.path);
  refuseExisting(paths, command.overwrite);
  if (command.asIs) {
    const source = await probeFile(command.job.video);
    refuseBeyond(command.at, source.duration);
    await makeFolders(paths);
    await grabFrames(source.path, targets, ctx.signal);
    const missing = paths.find((path) => !existsSync(path));
    if (missing) {
      throw new AppError('EXPORT_FAILED', `The video has no picture for ${missing}`);
    }
    return { frames: targets, width: source.width, height: source.height };
  }
  const job = await resolveJob(ctx.presets, command.job);
  refuseBeyond(command.at, outputDuration(inputOf(job)));
  const watermark = await drawWatermarkPng(job.request.settings.watermark);
  const issues = requireValid(job, watermark);
  await makeFolders(paths);
  await runFrames({
    request: { ...job.request, watermark, outputPath: '', encoder: 'libx264' },
    targets,
    guides: command.guides,
    signal: ctx.signal,
  });
  return { configuration: job.configuration, frames: targets, issues };
}

async function render(command: Command<'render'>, ctx: CliContext): Promise<CliOutput> {
  const outputPath = resolve(command.out);
  if (extname(outputPath).toLowerCase() !== '.mp4') {
    throw new AppError('INVALID_INPUT', '--out must end with .mp4');
  }
  refuseExisting([outputPath], command.overwrite);
  const job = await resolveJob(ctx.presets, command.job);
  refuseSource(outputPath, job);
  const watermark = await drawWatermarkPng(job.request.settings.watermark);
  const issues = requireValid(job, watermark);
  await makeFolders([outputPath]);
  const available = command.encoder === 'auto' ? await detectHardwareEncoders() : [];
  const result = await runExport({
    jobId: 'cli',
    request: {
      ...job.request,
      watermark,
      outputPath,
      encoder: resolveEncoder(command.encoder, available),
    },
    signal: ctx.signal,
    onProgress: ({ fraction }) => {
      ctx.progress('render', fraction);
    },
  });
  return {
    configuration: job.configuration,
    encoder: result.encoder,
    // Read back from the file, so the result says what was made rather than what was asked.
    output: { ...(await probeFile(outputPath)), bytes: (await stat(outputPath)).size },
    issues,
  };
}

async function transcribe(command: Command<'transcribe'>, ctx: CliContext): Promise<CliOutput> {
  const out = command.out ? resolve(command.out) : null;
  refuseExisting(out ? [out] : [], command.overwrite);
  const source = await probeFile(command.video);
  const audioTracks = command.tracks ?? defaultAudioSelection(source).transcribeTracks;
  const unknown = audioTracks.find((t) => t >= source.audioTracks.length);
  if (audioTracks.length === 0 || unknown !== undefined) {
    throw new AppError(
      'INVALID_INPUT',
      unknown === undefined ? 'The clip has no sound' : `The clip has no audio track ${unknown}`,
    );
  }
  const result = await runTranscription({
    jobId: 'cli',
    sourcePath: source.path,
    language: command.language,
    audioTracks,
    signal: ctx.signal,
    onProgress: ({ phase, fraction }) => {
      ctx.progress(phase, fraction);
    },
  });
  if (out) {
    await makeFolders([out]);
    await writeFile(out, `${JSON.stringify({ cues: result.cues }, null, 2)}\n`, 'utf8');
  }
  return { ...result, ...(out ? { file: out } : {}) };
}

export async function runCommand(
  command: Exclude<CliCommand, { name: 'help' }>,
  ctx: CliContext,
): Promise<CliOutput> {
  switch (command.name) {
    case 'probe':
      return { video: await probeFile(command.video) };
    case 'configs': {
      const { presets, defaultPresetId } = await ctx.presets.peek();
      return {
        configurations: presets.map(({ id, name, layout, updatedAt }) => ({
          id,
          name,
          layout,
          isDefault: id === defaultPresetId,
          updatedAt,
        })),
      };
    }
    case 'settings': {
      const { name, settings } = await loadConfiguration(ctx.presets, command);
      return { configuration: name, settings };
    }
    case 'check':
      return check(command, ctx);
    case 'frame':
      return frame(command, ctx);
    case 'render':
      return render(command, ctx);
    case 'transcribe':
      return transcribe(command, ctx);
  }
}
