import { z } from 'zod';

import { subtitleCueSchema } from '../ipc-contract';
import { projectSettingsSchema, rectSchema } from '../presets/schema';
import type { ProjectSettings } from '../types';

/** The per-clip half of a job, next to the settings a configuration stores. Everything is optional. */
export const projectFileSchema = z.strictObject({
  /** Any subset of the settings; merged over the chosen configuration. */
  settings: z.record(z.string(), z.unknown()).optional(),
  trim: z.strictObject({ start: z.number(), end: z.number() }).optional(),
  segments: z
    .array(
      z.strictObject({
        start: z.number().nonnegative(),
        layout: z.enum(['split', 'fill']),
        rects: z
          .strictObject({
            webcam: rectSchema.optional(),
            gameplay: rectSchema.optional(),
            fill: rectSchema.optional(),
          })
          .optional(),
      }),
    )
    .min(1)
    .optional(),
  audio: z.strictObject({ exportTracks: z.array(z.number().int().nonnegative()) }).optional(),
  cues: z.array(subtitleCueSchema.extend({ id: z.string().optional() })).optional(),
});

export type ProjectFile = z.infer<typeof projectFileSchema>;

/** A cues file: what `transcribe` prints, or a bare list. */
export const cuesFileSchema = z.union([
  projectFileSchema.shape.cues.unwrap(),
  z.looseObject({ cues: projectFileSchema.shape.cues.unwrap() }).transform((file) => file.cues),
]);

type Plain = Record<string, unknown>;

const isPlain = (value: unknown): value is Plain =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Shape of settings that are null until set, so that their fields can be checked too. */
const NULLABLE_SHAPES: Plain = { outro: { path: '', mode: 'after' } };

/**
 * Merge `patch` over `base`. An unknown field is an error: ignoring it would hide a typo and
 * render something the caller did not ask for.
 */
function merge(base: Plain, patch: Plain, path: string, problems: string[]): Plain {
  const merged: Plain = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    const field = path ? `${path}.${key}` : key;
    if (!(key in base)) {
      problems.push(`${field}: unknown field (known: ${Object.keys(base).join(', ')})`);
      continue;
    }
    const current = base[key] ?? NULLABLE_SHAPES[field];
    merged[key] =
      isPlain(value) && isPlain(current) ? merge(current, value, field, problems) : value;
  }
  return merged;
}

export type MergeResult =
  { ok: true; settings: ProjectSettings } | { ok: false; problems: string[] };

export const describeIssues = (error: z.ZodError): string[] =>
  error.issues.map((i) => `${i.path.length > 0 ? i.path.join('.') : 'file'}: ${i.message}`);

/** Settings of a configuration with the project file's own values on top, validated. */
export function mergeSettings(base: ProjectSettings, patch: Plain): MergeResult {
  const problems: string[] = [];
  const merged = merge({ ...base }, patch, '', problems);
  if (problems.length > 0) {
    return { ok: false, problems };
  }
  const parsed = projectSettingsSchema.safeParse(merged);
  return parsed.success
    ? { ok: true, settings: parsed.data }
    : { ok: false, problems: describeIssues(parsed.error) };
}
