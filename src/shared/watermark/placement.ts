import { OUTPUT_HEIGHT, OUTPUT_WIDTH } from '../constants';
import type { PixelRect, WatermarkPlatform, WatermarkSettings } from '../types';

import { WATERMARK_PLATFORMS } from './schema';

/** Part of the output that neither TikTok nor Shorts draws over, in output pixels. */
export const CLEAR_AREA: PixelRect = { x: 48, y: 186, width: 818, height: 1296 };

/** Where both apps draw their own interface: top bar, buttons, then caption and account. */
export const COVERED_AREAS: readonly PixelRect[] = [
  { x: 0, y: 0, width: OUTPUT_WIDTH, height: 134 },
  { x: 894, y: 884, width: 186, height: 652 },
  { x: 0, y: 1536, width: OUTPUT_WIDTH, height: 384 },
];

/** Seconds a moving watermark stays at one height. */
export const MOVE_INTERVAL = 5;
const MOVE_STOPS = 3;

export interface WatermarkPlacement {
  /** Left edge of the image, which includes the shadow margin. */
  x: number;
  /** Top edge of the image at each stop; a fixed watermark has one. May be negative. */
  tops: number[];
}

export interface WatermarkEntry {
  platform: WatermarkPlatform;
  text: string;
}

const even = (value: number): number => Math.round(value / 2) * 2;
const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

/** The names to draw: switched on, and not blank. */
export const watermarkEntries = (settings: WatermarkSettings): WatermarkEntry[] =>
  WATERMARK_PLATFORMS.filter((p) => settings[p].enabled && settings[p].text.trim() !== '').map(
    (platform) => ({ platform, text: settings[platform].text.trim() }),
  );

/** Transparent margin around the drawing, so that shadows are not cut off. */
export const watermarkMargin = (size: number): number => even(size * 0.4);

/**
 * Where an image of `imageHeight` goes. Offsets are even because the export is yuv420p. The first
 * stop is always the chosen height; the others are spread over the clear area.
 */
export function watermarkPlacement(
  settings: Pick<WatermarkSettings, 'positionY' | 'size' | 'move'>,
  imageHeight: number,
): WatermarkPlacement {
  const margin = watermarkMargin(settings.size);
  const height = imageHeight - 2 * margin;
  const top = clamp(settings.positionY * OUTPUT_HEIGHT - height / 2, 0, OUTPUT_HEIGHT - height);
  const tops = [top];
  const span = CLEAR_AREA.height - height;
  if (settings.move && span > 0) {
    const offset = clamp(top - CLEAR_AREA.y, 0, span);
    for (let stop = 1; stop < MOVE_STOPS; stop++) {
      tops.push(CLEAR_AREA.y + ((offset + (stop * span) / MOVE_STOPS) % span));
    }
  }
  return { x: CLEAR_AREA.x - margin, tops: tops.map((t) => even(t) - margin) };
}

/** Top edge at `time` seconds into the exported video. */
export function watermarkTopAt(placement: WatermarkPlacement, time: number): number {
  const stop = Math.floor(Math.max(0, time) / MOVE_INTERVAL) % placement.tops.length;
  return placement.tops[stop] ?? 0;
}

export type WatermarkIssue = 'cut' | 'covered';

const overlaps = (a: PixelRect, b: PixelRect): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** What would hide part of the watermark once the video is posted, if anything. */
export function watermarkIssue(
  settings: Pick<WatermarkSettings, 'positionY' | 'size' | 'move'>,
  image: { width: number; height: number },
): WatermarkIssue | null {
  const margin = watermarkMargin(settings.size);
  const { x, tops } = watermarkPlacement(settings, image.height);
  const width = image.width - 2 * margin;
  if (x + margin + width > OUTPUT_WIDTH) {
    return 'cut';
  }
  const covered = tops.some((top) =>
    COVERED_AREAS.some((area) =>
      overlaps({ x: x + margin, y: top + margin, width, height: image.height - 2 * margin }, area),
    ),
  );
  return covered ? 'covered' : null;
}
