import { describe, expect, it } from 'vitest';

import { createDefaultSettings } from '../presets/schema';
import type { Rect } from '../types';

import { RECT_FIELD, segmentRect, segmentRegionRect } from './segment-rects';
import type { Segment } from './segments';

const settings = createDefaultSettings();
const own: Rect = { x: 0.1, y: 0.2, width: 0.3, height: 0.4 };

describe('segmentRect', () => {
  it('falls back to the clip rect for a segment nobody reframed', () => {
    const segment: Segment = { start: 0, layout: 'split' };
    expect(segmentRect(settings, segment, 'webcam')).toBe(settings.webcamRect);
    expect(segmentRect(settings, segment, 'gameplay')).toBe(settings.gameplayRect);
    expect(segmentRect(settings, segment, 'fill')).toBe(settings.fillRect);
  });

  it('returns the segment copy once that kind is overridden', () => {
    const segment: Segment = { start: 5, layout: 'split', rects: { gameplay: own } };
    expect(segmentRect(settings, segment, 'gameplay')).toBe(own);
    // The kinds left alone still follow the clip.
    expect(segmentRect(settings, segment, 'webcam')).toBe(settings.webcamRect);
  });

  it('treats a missing segment as the clip itself', () => {
    expect(segmentRect(settings, undefined, 'webcam')).toBe(settings.webcamRect);
  });
});

describe('segmentRegionRect', () => {
  it('reads the gameplay region from the rect its layout crops', () => {
    const split: Segment = { start: 0, layout: 'split' };
    const fill: Segment = { start: 0, layout: 'fill' };
    expect(segmentRegionRect(settings, split, 'gameplay')).toBe(settings.gameplayRect);
    expect(segmentRegionRect(settings, fill, 'gameplay')).toBe(settings.fillRect);
    expect(segmentRegionRect(settings, fill, 'webcam')).toBe(settings.webcamRect);
  });

  it('honours the segment override for the layout in use', () => {
    const fill: Segment = { start: 5, layout: 'fill', rects: { fill: own, gameplay: own } };
    expect(segmentRegionRect(settings, fill, 'gameplay')).toBe(own);
  });
});

describe('RECT_FIELD', () => {
  it('names the configuration field of every rect kind', () => {
    expect(RECT_FIELD).toEqual({
      webcam: 'webcamRect',
      gameplay: 'gameplayRect',
      fill: 'fillRect',
    });
  });
});
