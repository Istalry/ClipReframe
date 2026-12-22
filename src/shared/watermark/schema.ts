import { z } from 'zod';

import type { WatermarkSettings } from '../types';

export const WATERMARK_STYLES = ['classic', 'pill', 'badge', 'card', 'mono'] as const;
export const WATERMARK_PLATFORMS = ['youtube', 'twitch'] as const;
export const WATERMARK_TEXT_MAX = 40;
/** Text height in output pixels. */
export const WATERMARK_SIZE = { min: 32, max: 110, default: 60 } as const;
export const WATERMARK_OPACITY_MIN = 0.2;

const channelSchema = z.object({
  enabled: z.boolean(),
  text: z.string().max(WATERMARK_TEXT_MAX),
});

export const watermarkSettingsSchema = z.object({
  youtube: channelSchema,
  twitch: channelSchema,
  style: z.enum(WATERMARK_STYLES),
  positionY: z.number().min(0).max(1),
  size: z.number().int().min(WATERMARK_SIZE.min).max(WATERMARK_SIZE.max),
  opacity: z.number().min(WATERMARK_OPACITY_MIN).max(1),
  move: z.boolean(),
}) satisfies z.ZodType<WatermarkSettings>;

export function createDefaultWatermark(): WatermarkSettings {
  return {
    youtube: { enabled: false, text: '' },
    twitch: { enabled: false, text: '' },
    style: 'classic',
    // Between the default subtitles and the middle of the frame, inside the clear area.
    positionY: 0.62,
    size: WATERMARK_SIZE.default,
    opacity: 1,
    move: false,
  };
}
