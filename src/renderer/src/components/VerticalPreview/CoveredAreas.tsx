import type { ReactNode } from 'react';

import type { PixelRect } from '@shared/types';
import { CLEAR_AREA, COVERED_AREAS } from '@shared/watermark/placement';

const place = (rect: PixelRect, scale: number): Record<string, number> => ({
  left: rect.x * scale,
  top: rect.y * scale,
  width: rect.width * scale,
  height: rect.height * scale,
});

/** Shades what TikTok and Shorts draw over the video. Never part of the export. */
export function CoveredAreas({ scale }: { scale: number }): ReactNode {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {COVERED_AREAS.map((area) => (
        <div key={area.y} className="bg-danger/40 absolute" style={place(area, scale)} />
      ))}
      <div
        className="border-success absolute border-2 border-dashed"
        style={place(CLEAR_AREA, scale)}
      />
    </div>
  );
}
