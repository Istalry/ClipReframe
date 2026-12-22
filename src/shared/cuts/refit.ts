import {
  fitRectToAspect,
  gameplayAspectFor,
  getRegionAspect,
  toNormalizedAspect,
  type FrameSize,
  type RectKind,
} from '../geometry/layout';
import type { ProjectSettings, Rect } from '../types';

import { mapSegmentRects, type Segment } from './segments';

/** Normalised aspect the output region of each rect kind demands. */
export function rectAspect(kind: RectKind, splitRatio: number, frame: FrameSize): number {
  if (kind === 'webcam') {
    return toNormalizedAspect(getRegionAspect('split', splitRatio, 'webcam'), frame);
  }
  return gameplayAspectFor(kind === 'fill' ? 'fill' : 'split', splitRatio, frame);
}

/** Re-fit every rect to the aspect its output region demands (both layouts, always). */
export function refitRects(settings: ProjectSettings, frame: FrameSize): ProjectSettings {
  const fit = (kind: RectKind, rect: Rect): Rect =>
    fitRectToAspect(rect, rectAspect(kind, settings.splitRatio, frame));
  return {
    ...settings,
    webcamRect: fit('webcam', settings.webcamRect),
    gameplayRect: fit('gameplay', settings.gameplayRect),
    fillRect: fit('fill', settings.fillRect),
  };
}

/** The same re-fit for the segments that carry their own framing. */
export const refitSegments = (
  segments: readonly Segment[],
  splitRatio: number,
  frame: FrameSize,
): Segment[] =>
  mapSegmentRects(segments, (rect, kind) =>
    fitRectToAspect(rect, rectAspect(kind, splitRatio, frame)),
  );
