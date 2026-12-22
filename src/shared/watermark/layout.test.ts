import { layoutWatermark, ROW_METRICS } from './layout';
import { watermarkMargin, type WatermarkEntry } from './placement';
import { WATERMARK_STYLES } from './schema';

const both: WatermarkEntry[] = [
  { platform: 'youtube', text: '@janerivers' },
  { platform: 'twitch', text: 'jane' },
];
const measure = (text: string): number => text.length * 30;

describe('layoutWatermark', () => {
  it.each(WATERMARK_STYLES)('%s: stacks left-aligned rows that fit in the image', (style) => {
    const { width, height, rows } = layoutWatermark(both, style, 60, measure);
    const margin = watermarkMargin(60);
    expect(rows.map((r) => r.x)).toEqual([margin, margin]);
    // Both names start at the same place although the logos have different widths.
    expect(rows[0]?.textX).toBe(rows[1]?.textX);
    expect(rows[1]!.y).toBeGreaterThan(rows[0]!.y + rows[0]!.height);
    for (const row of rows) {
      expect(row.x + row.width).toBeLessThanOrEqual(width - margin);
      expect(row.y + row.height).toBeLessThanOrEqual(height - margin);
      expect(row.textX + measure(row.text)).toBeLessThanOrEqual(row.x + row.width);
      expect(row.logoX).toBeLessThan(row.textX);
      expect(row.centerY).toBe(row.y + row.height / 2);
    }
    expect([width, height].every(Number.isInteger)).toBe(true);
  });

  it('scales with the text size', () => {
    const [row] = layoutWatermark(both, 'pill', 100, measure).rows;
    expect(row?.height).toBeCloseTo(ROW_METRICS.pill.height * 100);
  });

  it('is only a margin without names', () => {
    const margin = watermarkMargin(60);
    expect(layoutWatermark([], 'classic', 60, measure)).toEqual({
      width: 2 * margin,
      height: 2 * margin,
      rows: [],
    });
  });
});
