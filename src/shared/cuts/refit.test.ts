import { createDefaultSettings } from '../presets/schema';

import { rectAspect, refitRects, refitSegments } from './refit';

const HD = { width: 1920, height: 1080 };
const square = { x: 0.1, y: 0.1, width: 0.4, height: 0.4 };

describe('refit', () => {
  it('gives every rectangle the shape of the area it fills', () => {
    const settings = { ...createDefaultSettings(), webcamRect: square, fillRect: square };
    const fitted = refitRects(settings, HD);
    for (const [kind, rect] of [
      ['webcam', fitted.webcamRect],
      ['gameplay', fitted.gameplayRect],
      ['fill', fitted.fillRect],
    ] as const) {
      expect(rect.width / rect.height).toBeCloseTo(rectAspect(kind, settings.splitRatio, HD));
    }
  });

  it('reshapes the overrides of a segment and leaves the others alone', () => {
    const [first, second] = refitSegments(
      [
        { start: 0, layout: 'split' },
        { start: 4, layout: 'fill', rects: { fill: square } },
      ],
      0.35,
      HD,
    );
    expect(first).toEqual({ start: 0, layout: 'split' });
    const fill = second?.rects?.fill;
    expect((fill?.width ?? 0) / (fill?.height ?? 1)).toBeCloseTo(rectAspect('fill', 0.35, HD));
  });
});
