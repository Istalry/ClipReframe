import type { WatermarkPlatform, WatermarkStyle } from '../types';

import { watermarkMargin, type WatermarkEntry } from './placement';

/** Sizes of one row, in multiples of the text size. */
interface RowMetrics {
  fontWeight: 600 | 700;
  /** Column the logo is centred in, so that both names start at the same place. */
  logoColumn: number;
  logoHeight: number;
  /** Between the logo column and the text. */
  gap: number;
  height: number;
  padLeft: number;
  padRight: number;
}

const PLAIN: RowMetrics = {
  fontWeight: 700,
  logoColumn: 1.36,
  logoHeight: 1,
  gap: 0.32,
  height: 1.2,
  padLeft: 0,
  padRight: 0,
};

export const ROW_METRICS: Record<WatermarkStyle, RowMetrics> = {
  classic: PLAIN,
  mono: { ...PLAIN, fontWeight: 600 },
  pill: { ...PLAIN, height: 1.8, padLeft: 0.5, padRight: 0.65 },
  badge: { ...PLAIN, height: 1.68, padLeft: 0.42, padRight: 0.55 },
  card: { ...PLAIN, logoColumn: 1.9, logoHeight: 0.92, gap: 0.4, height: 1.62, padRight: 0.5 },
};

/** Between two rows, in multiples of the text size. */
const ROW_GAP = 0.28;

export interface WatermarkRow {
  platform: WatermarkPlatform;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Centre of the logo. */
  logoX: number;
  textX: number;
  /** Vertical centre shared by the logo and the text. */
  centerY: number;
}

export interface WatermarkLayout {
  width: number;
  height: number;
  rows: WatermarkRow[];
}

/**
 * Stack the names, left-aligned, inside an image with a margin for the shadows. `measure` returns
 * a text's width in pixels; it is passed in because only the renderer has fonts.
 */
export function layoutWatermark(
  entries: readonly WatermarkEntry[],
  style: WatermarkStyle,
  size: number,
  measure: (text: string) => number,
): WatermarkLayout {
  const m = ROW_METRICS[style];
  const margin = watermarkMargin(size);
  const height = m.height * size;
  const rows = entries.map(({ platform, text }, i): WatermarkRow => {
    const y = margin + i * (height + ROW_GAP * size);
    const textX = margin + (m.padLeft + m.logoColumn + m.gap) * size;
    return {
      platform,
      text,
      x: margin,
      y,
      width: textX - margin + measure(text) + m.padRight * size,
      height,
      logoX: margin + (m.padLeft + m.logoColumn / 2) * size,
      textX,
      centerY: y + height / 2,
    };
  });
  const last = rows.at(-1);
  return {
    width: Math.ceil(Math.max(0, ...rows.map((r) => r.width))) + 2 * margin,
    height: Math.ceil((last ? last.y + last.height : margin) + margin),
    rows,
  };
}
