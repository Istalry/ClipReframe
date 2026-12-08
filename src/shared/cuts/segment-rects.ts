import { gameplayRectKind, type RectKind } from '../geometry/layout';
import type { ProjectSettings, Rect } from '../types';

import type { Segment } from './segments';

/** The configuration field holding the clip-wide rectangle of each kind. */
export const RECT_FIELD = {
  webcam: 'webcamRect',
  gameplay: 'gameplayRect',
  fill: 'fillRect',
} as const satisfies Record<RectKind, keyof ProjectSettings>;

/** The rectangle a segment renders with: its own override, or the clip's. */
export function segmentRect(
  settings: ProjectSettings,
  segment: Segment | undefined,
  kind: RectKind,
): Rect {
  return segment?.rects?.[kind] ?? settings[RECT_FIELD[kind]];
}

/** Same, addressed by the output region a layout draws: Fill crops with its own rectangle. */
export function segmentRegionRect(
  settings: ProjectSettings,
  segment: Segment | undefined,
  region: 'webcam' | 'gameplay',
): Rect {
  const kind = region === 'webcam' ? 'webcam' : gameplayRectKind(segment?.layout ?? settings.layout);
  return segmentRect(settings, segment, kind);
}
