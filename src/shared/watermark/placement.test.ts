import {
  CLEAR_AREA,
  COVERED_AREAS,
  MOVE_INTERVAL,
  watermarkEntries,
  watermarkIssue,
  watermarkMargin,
  watermarkPlacement,
  watermarkTopAt,
} from './placement';
import { createDefaultWatermark } from './schema';

const MARGIN = watermarkMargin(60);
/** Image of a 100 px tall drawing at the default size. */
const HEIGHT = 100 + 2 * MARGIN;

const settings = (patch: Partial<ReturnType<typeof createDefaultWatermark>> = {}) => ({
  ...createDefaultWatermark(),
  ...patch,
});

describe('watermarkEntries', () => {
  it('keeps the names that are on and not blank, YouTube first, trimmed', () => {
    const on = settings({
      twitch: { enabled: true, text: ' jane ' },
      youtube: { enabled: true, text: '@jane' },
    });
    expect(watermarkEntries(on)).toEqual([
      { platform: 'youtube', text: '@jane' },
      { platform: 'twitch', text: 'jane' },
    ]);
    expect(watermarkEntries({ ...on, youtube: { enabled: false, text: '@jane' } })).toHaveLength(1);
    expect(watermarkEntries({ ...on, twitch: { enabled: true, text: '  ' } })).toHaveLength(1);
    expect(watermarkEntries(createDefaultWatermark())).toEqual([]);
  });
});

describe('watermarkPlacement', () => {
  it('lines the drawing up with the left edge of the clear area', () => {
    expect(watermarkPlacement(settings(), HEIGHT).x + MARGIN).toBe(CLEAR_AREA.x);
  });

  it('centres on the chosen height and keeps every offset even', () => {
    const { x, tops } = watermarkPlacement(settings({ positionY: 0.5 }), HEIGHT);
    expect(tops).toEqual([960 - 50 - MARGIN]);
    for (const size of [33, 47, 60, 109]) {
      const odd = watermarkPlacement(settings({ size, positionY: 0.333, move: true }), 177);
      expect([odd.x, ...odd.tops].every((v) => v % 2 === 0)).toBe(true);
    }
    expect(x % 2).toBe(0);
  });

  it('never leaves the frame', () => {
    expect(watermarkPlacement(settings({ positionY: 0 }), HEIGHT).tops).toEqual([-MARGIN]);
    expect(watermarkPlacement(settings({ positionY: 1 }), HEIGHT).tops).toEqual([
      1920 - 100 - MARGIN,
    ]);
  });

  it('moves between three heights, starting at the chosen one, inside the clear area', () => {
    for (const positionY of [0, 0.2, 0.62, 1]) {
      const { tops } = watermarkPlacement(settings({ positionY, move: true }), HEIGHT);
      expect(tops).toHaveLength(3);
      expect(new Set(tops).size).toBe(3);
      expect(tops[0]).toBe(watermarkPlacement(settings({ positionY }), HEIGHT).tops[0]);
      for (const top of tops.slice(1)) {
        expect(top + MARGIN).toBeGreaterThanOrEqual(CLEAR_AREA.y);
        expect(top + MARGIN + 100).toBeLessThanOrEqual(CLEAR_AREA.y + CLEAR_AREA.height);
      }
    }
  });

  it('stays put when it is taller than the clear area', () => {
    expect(watermarkPlacement(settings({ move: true }), 1500).tops).toHaveLength(1);
  });
});

describe('watermarkTopAt', () => {
  it('steps through the stops and starts again', () => {
    const placement = { x: 0, tops: [10, 20, 30] };
    const at = (time: number) => watermarkTopAt(placement, time);
    expect([0, MOVE_INTERVAL - 0.01, MOVE_INTERVAL, 2 * MOVE_INTERVAL].map(at)).toEqual([
      10, 10, 20, 30,
    ]);
    expect(at(3 * MOVE_INTERVAL)).toBe(10);
    expect(at(-2)).toBe(10);
    expect(watermarkTopAt({ x: 0, tops: [10] }, 99)).toBe(10);
    expect(watermarkTopAt({ x: 0, tops: [] }, 0)).toBe(0);
  });
});

describe('watermarkIssue', () => {
  const image = (width: number) => ({ width: width + 2 * MARGIN, height: HEIGHT });

  it('is null anywhere in the clear area', () => {
    expect(watermarkIssue(settings(), image(CLEAR_AREA.width))).toBeNull();
    expect(watermarkIssue(settings({ move: true }), image(CLEAR_AREA.width))).toBeNull();
  });

  it('reports the top bar, the caption and the buttons', () => {
    expect(watermarkIssue(settings({ positionY: 0.03 }), image(300))).toBe('covered');
    expect(watermarkIssue(settings({ positionY: 0.9 }), image(300))).toBe('covered');
    expect(watermarkIssue(settings(), image(900))).toBe('covered');
  });

  it('accepts a wide one above the buttons, unless it moves down to them', () => {
    const high = settings({ positionY: 0.2 });
    expect(watermarkIssue(high, image(900))).toBeNull();
    expect(watermarkIssue({ ...high, move: true }, image(900))).toBe('covered');
  });

  it('reports one that runs out of the frame first', () => {
    expect(watermarkIssue(settings({ positionY: 0.9 }), image(1100))).toBe('cut');
  });

  it('keeps the clear area out of the covered ones', () => {
    for (const area of COVERED_AREAS) {
      const apart =
        area.x >= CLEAR_AREA.x + CLEAR_AREA.width ||
        area.y >= CLEAR_AREA.y + CLEAR_AREA.height ||
        area.y + area.height <= CLEAR_AREA.y;
      expect(apart).toBe(true);
    }
  });
});
