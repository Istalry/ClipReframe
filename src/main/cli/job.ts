import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, extname, resolve } from 'node:path';

import type { z } from 'zod';

import { defaultAudioSelection } from '@shared/audio';
import {
  cuesFileSchema,
  describeIssues,
  mergeSettings,
  projectFileSchema,
  type ProjectFile,
} from '@shared/cli/project';
import { SUPPORTED_VIDEO_EXTENSIONS } from '@shared/constants';
import { refitRects, refitSegments } from '@shared/cuts/refit';
import { RECT_FIELD } from '@shared/cuts/segment-rects';
import type { Segment } from '@shared/cuts/segments';
import { AppError } from '@shared/errors';
import { isWholeClip, TRIM_MIN_DURATION } from '@shared/export/trim';
import { RECT_KINDS } from '@shared/geometry/layout';
import { createDefaultSettings, projectSettingsSchema } from '@shared/presets/schema';
import type {
  ExportRequest,
  ProjectSettings,
  Rect,
  SubtitleCue,
  TrimRange,
  VideoInfo,
} from '@shared/types';

import { probeVideo } from '../services/ffprobe';
import type { PresetsStore } from '../services/presets-store';

import type { JobOptions } from './args';

/** A job ready to check or render; only the watermark image and the output are missing. */
export interface Job {
  configuration: string | null;
  /** Outro is null here when its file is missing; `settings.outro` still names it. */
  request: Omit<ExportRequest, 'watermark' | 'outputPath' | 'encoder'>;
  adjusted: string[];
}

/** Rounding differences are normal; more than this and the crop is visibly not the one asked for. */
const ADJUSTED_TOLERANCE = 0.005;

const invalid = (message: string, details?: string): AppError =>
  new AppError('INVALID_INPUT', message, details);

export async function probeFile(path: string): Promise<VideoInfo> {
  const full = resolve(path);
  if (!existsSync(full)) {
    throw new AppError('FILE_NOT_FOUND', `File not found: ${full}`);
  }
  const ext = extname(full).toLowerCase();
  if (!(SUPPORTED_VIDEO_EXTENSIONS as readonly string[]).includes(ext)) {
    throw new AppError(
      'UNSUPPORTED_MEDIA',
      `Unsupported file type "${ext || 'none'}". Use ${SUPPORTED_VIDEO_EXTENSIONS.join(', ')}.`,
    );
  }
  return probeVideo(full);
}

async function readJson<T>(path: string, schema: z.ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    // PowerShell writes a byte order mark, which JSON.parse refuses.
    raw = JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new AppError('FILE_NOT_FOUND', `File not found: ${path}`);
    }
    throw invalid(`${path} is not valid JSON`, err instanceof Error ? err.message : String(err));
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw invalid(`${path} has invalid values`, describeIssues(parsed.error).join('\n'));
  }
  return parsed.data;
}

/** The named configuration, else the default one, else the built-in settings. */
export async function loadConfiguration(
  presets: PresetsStore,
  options: { config: string | null; useDefaultConfig: boolean },
): Promise<{ name: string | null; settings: ProjectSettings }> {
  const builtIn = { name: null, settings: createDefaultSettings() };
  if (options.config === null && !options.useDefaultConfig) {
    return builtIn;
  }
  const file = await presets.peek();
  const wanted = options.config;
  if (wanted === null) {
    const preset = file.presets.find((p) => p.id === file.defaultPresetId);
    return preset ? { name: preset.name, settings: projectSettingsSchema.parse(preset) } : builtIn;
  }
  const byId = file.presets.find((p) => p.id === wanted);
  const matches = byId
    ? [byId]
    : file.presets.filter((p) => p.name.toLowerCase() === wanted.toLowerCase());
  const [preset, second] = matches;
  if (!preset) {
    const names = file.presets.map((p) => `"${p.name}"`).join(', ') || 'none';
    throw new AppError('PRESET_NOT_FOUND', `No configuration "${wanted}". Available: ${names}`);
  }
  if (second) {
    throw invalid(`Several configurations are named "${wanted}". Use an id from "configs".`);
  }
  return { name: preset.name, settings: projectSettingsSchema.parse(preset) };
}

function resolveTrim(
  options: JobOptions,
  project: ProjectFile,
  source: VideoInfo,
): TrimRange | null {
  const start = options.start ?? project.trim?.start ?? 0;
  const requestedEnd = options.end ?? project.trim?.end ?? source.duration;
  // Durations are often quoted rounded, so a hair past the end means the end.
  const end =
    requestedEnd <= source.duration + 0.05 ? Math.min(requestedEnd, source.duration) : NaN;
  if (Number.isNaN(end) || start < 0) {
    throw invalid(`The range must stay within the clip, which lasts ${source.duration} s`);
  }
  if (end - start < Math.min(TRIM_MIN_DURATION, source.duration)) {
    throw invalid(`The range must last at least ${TRIM_MIN_DURATION} s`);
  }
  const trim = { start, end };
  return isWholeClip(trim, source.duration) ? null : trim;
}

function resolveSegments(
  project: ProjectFile,
  settings: ProjectSettings,
  source: VideoInfo,
): Segment[] {
  const segments = [...(project.segments ?? [{ start: 0, layout: settings.layout }])].sort(
    (a, b) => a.start - b.start,
  );
  if (segments[0]?.start !== 0) {
    throw invalid('The first segment must start at 0');
  }
  if (segments.some((s, i) => i > 0 && s.start === segments[i - 1]?.start)) {
    throw invalid('Two segments start at the same time');
  }
  if (segments.some((s) => s.start >= source.duration)) {
    throw invalid(`Every segment must start before the end of the clip (${source.duration} s)`);
  }
  return segments;
}

const differs = (a: Rect | undefined, b: Rect | undefined): boolean =>
  a !== undefined &&
  b !== undefined &&
  (['x', 'y', 'width', 'height'] as const).some((k) => Math.abs(a[k] - b[k]) > ADJUSTED_TOLERANCE);

/** Combine the video, the configuration, the project file and the options into one job. */
export async function resolveJob(presets: PresetsStore, options: JobOptions): Promise<Job> {
  const source = await probeFile(options.video);
  const base = await loadConfiguration(presets, options);
  const projectPath = options.project ? resolve(options.project) : null;
  const project = projectPath ? await readJson(projectPath, projectFileSchema) : {};
  const cues = options.cues
    ? await readJson(resolve(options.cues), cuesFileSchema)
    : (project.cues ?? []);

  const merged = mergeSettings(base.settings, project.settings ?? {});
  if (!merged.ok) {
    throw invalid(
      `${projectPath ?? 'The project'} has invalid settings`,
      merged.problems.join('\n'),
    );
  }
  const segments = resolveSegments(project, merged.settings, source);
  const wanted = { ...merged.settings, layout: segments[0]?.layout ?? merged.settings.layout };
  if (wanted.outro && projectPath && project.settings?.outro) {
    wanted.outro = { ...wanted.outro, path: resolve(dirname(projectPath), wanted.outro.path) };
  }
  // The app does the same when a clip opens: a crop always has the shape of the area it fills.
  const settings = refitRects(wanted, source);
  const fitted = refitSegments(segments, settings.splitRatio, source);
  const exportTracks = project.audio?.exportTracks ?? defaultAudioSelection(source).exportTracks;
  const unknown = exportTracks.find((t) => t >= source.audioTracks.length);
  if (unknown !== undefined) {
    throw invalid(`The clip has no audio track ${unknown} (tracks are numbered from 0)`);
  }

  return {
    configuration: base.name,
    request: {
      source,
      settings,
      segments: fitted,
      cues: cues.map((cue, i): SubtitleCue => ({ ...cue, id: cue.id ?? `cue-${i + 1}` })),
      outro:
        settings.outro && existsSync(settings.outro.path)
          ? await probeVideo(settings.outro.path)
          : null,
      audio: { transcribeTracks: [], exportTracks },
      trim: resolveTrim(options, project, source),
    },
    adjusted: [
      // Only the values this job set itself: the app reshapes a configuration's without a word.
      ...RECT_KINDS.map((kind) => RECT_FIELD[kind]).filter(
        (field) => field in (project.settings ?? {}) && differs(wanted[field], settings[field]),
      ),
      ...segments.flatMap((segment, i) =>
        RECT_KINDS.filter((kind) => differs(segment.rects?.[kind], fitted[i]?.rects?.[kind])).map(
          (kind) => `segments[${i}].rects.${kind}`,
        ),
      ),
    ],
  };
}
