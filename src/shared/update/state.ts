import { z } from 'zod';

const version = z.string();

/** Where an update stands. Main owns it and pushes every change to the renderer. */
export const updateStateSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('idle') }),
  z.object({
    status: z.literal('available'),
    version,
    /** Size of the full installer, the most an update downloads. Null when the release does not say. */
    downloadBytes: z.number().nonnegative().nullable(),
  }),
  z.object({
    status: z.literal('downloading'),
    version,
    percent: z.number().int().min(0).max(100),
  }),
  /** Downloaded and checked; waits for the restart. */
  z.object({ status: z.literal('ready'), version }),
  z.object({ status: z.literal('installing'), version }),
  z.object({ status: z.literal('failed'), version, reason: z.string() }),
]);

export type UpdateState = z.infer<typeof updateStateSchema>;

export const updateInfoSchema = z.object({
  currentVersion: version,
  /** False for the portable exe and development builds, which cannot replace themselves. */
  canInstall: z.boolean(),
  /** True on the first start after a successful update. */
  justUpdated: z.boolean(),
  state: updateStateSchema,
});

export type UpdateInfo = z.infer<typeof updateInfoSchema>;
