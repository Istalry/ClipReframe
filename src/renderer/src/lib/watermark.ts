import type { WatermarkSettings, WatermarkStyle } from '@shared/types';
import { layoutWatermark, ROW_METRICS, type WatermarkRow } from '@shared/watermark/layout';
import { watermarkEntries } from '@shared/watermark/placement';

import { BRAND_LOGOS } from './brandLogos';

const FONT_FAMILY = "'Segoe UI', system-ui, sans-serif";
const WHITE = '#ffffff';
const EDGE = 'rgba(0, 0, 0, 0.85)';

type Context = CanvasRenderingContext2D;

const fontOf = (style: WatermarkStyle, size: number): string =>
  `${ROW_METRICS[style].fontWeight} ${size}px ${FONT_FAMILY}`;

function setShadow(ctx: Context, blur: number, offsetY = 0): void {
  ctx.shadowColor = blur > 0 ? 'rgba(0, 0, 0, 0.75)' : 'transparent';
  ctx.shadowBlur = blur;
  ctx.shadowOffsetY = offsetY;
}

function fillBox(
  ctx: Context,
  box: { x: number; y: number; width: number; height: number },
  radius: number | number[],
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(box.x, box.y, box.width, box.height, radius);
  ctx.fill();
}

/** What sits behind the logo and the text. Classic and Mono have nothing. */
function drawBackground(
  ctx: Context,
  row: WatermarkRow,
  style: WatermarkStyle,
  size: number,
): void {
  const brand = BRAND_LOGOS[row.platform].background;
  if (style === 'pill') {
    fillBox(ctx, row, row.height / 2, 'rgba(11, 11, 16, 0.72)');
  } else if (style === 'badge') {
    fillBox(ctx, row, size * 0.28, brand);
  } else if (style === 'card') {
    const radius = size * 0.22;
    const tile = ROW_METRICS.card.logoColumn * size;
    fillBox(
      ctx,
      { ...row, x: row.x + tile, width: row.width - tile },
      [0, radius, radius, 0],
      WHITE,
    );
    // One pixel wider than its column, so that no seam shows between the two halves.
    fillBox(ctx, { ...row, width: tile + 1 }, [radius, 0, 0, radius], brand);
  }
}

function drawLogo(ctx: Context, row: WatermarkRow, style: WatermarkStyle, size: number): void {
  const logo = BRAND_LOGOS[row.platform];
  const colored = style === 'classic' || style === 'pill';
  const scale = (ROW_METRICS[style].logoHeight * size) / logo.box.height;
  const shape = new Path2D(logo.path);
  ctx.save();
  ctx.translate(row.logoX, row.centerY);
  ctx.scale(scale, scale);
  ctx.translate(-(logo.box.x + logo.box.width / 2), -(logo.box.y + logo.box.height / 2));
  if (style === 'classic' || style === 'mono') {
    // The same dark edge as the text, so the logo also holds on a bright clip.
    setShadow(ctx, size * 0.12, style === 'classic' ? size * 0.04 : 0);
    ctx.strokeStyle = style === 'classic' ? EDGE : 'rgba(0, 0, 0, 0.45)';
    ctx.lineWidth = (size * 0.07) / scale;
    ctx.lineJoin = 'round';
    ctx.stroke(shape);
    setShadow(ctx, 0);
  }
  ctx.fillStyle = colored ? logo.color : WHITE;
  ctx.fill(shape);
  if (colored && logo.cutout) {
    ctx.fillStyle = WHITE;
    ctx.fill(new Path2D(logo.cutout));
  }
  ctx.restore();
}

function drawText(ctx: Context, row: WatermarkRow, style: WatermarkStyle, size: number): void {
  ctx.save();
  ctx.font = fontOf(style, size);
  ctx.textBaseline = 'alphabetic';
  // Centre the capitals rather than the font's box, which sits too low next to a logo.
  const baseline = row.centerY + size * 0.35;
  if (style === 'classic' || style === 'mono') {
    setShadow(ctx, size * 0.12, style === 'classic' ? size * 0.04 : 0);
    ctx.strokeStyle = style === 'classic' ? EDGE : 'rgba(0, 0, 0, 0.45)';
    ctx.lineWidth = size * (style === 'classic' ? 0.1 : 0.06);
    ctx.lineJoin = 'round';
    ctx.strokeText(row.text, row.textX, baseline);
    setShadow(ctx, 0);
  }
  ctx.fillStyle = style === 'card' ? '#14141a' : WHITE;
  ctx.fillText(row.text, row.textX, baseline);
  ctx.restore();
}

function createCanvas(width: number, height: number): { canvas: HTMLCanvasElement; ctx: Context } {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not draw the watermark');
  }
  return { canvas, ctx };
}

/**
 * Draw the watermark at output size, or return null when there is nothing to show. The preview
 * and the export both use this image, so they cannot differ.
 */
export function drawWatermark(settings: WatermarkSettings): HTMLCanvasElement | null {
  const entries = watermarkEntries(settings);
  if (entries.length === 0) {
    return null;
  }
  const { style, size, opacity } = settings;
  const measuring = createCanvas(1, 1).ctx;
  measuring.font = fontOf(style, size);
  const layout = layoutWatermark(entries, style, size, (text) => measuring.measureText(text).width);

  const drawing = createCanvas(layout.width, layout.height);
  for (const row of layout.rows) {
    drawBackground(drawing.ctx, row, style, size);
    drawLogo(drawing.ctx, row, style, size);
    drawText(drawing.ctx, row, style, size);
  }
  if (opacity >= 1) {
    return drawing.canvas;
  }
  // Fade the finished drawing as a whole: fading each shape would show the overlaps.
  const faded = createCanvas(layout.width, layout.height);
  faded.ctx.globalAlpha = opacity;
  faded.ctx.drawImage(drawing.canvas, 0, 0);
  return faded.canvas;
}

/** The same image as PNG bytes, for ffmpeg. */
export async function renderWatermarkPng(
  settings: WatermarkSettings,
): Promise<Uint8Array<ArrayBuffer> | null> {
  const canvas = drawWatermark(settings);
  if (!canvas) {
    return null;
  }
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/png');
  });
  if (!blob) {
    throw new Error('Could not draw the watermark');
  }
  return new Uint8Array(await blob.arrayBuffer());
}
