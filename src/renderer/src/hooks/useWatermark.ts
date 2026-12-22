import { useMemo } from 'react';

import {
  watermarkIssue,
  watermarkPlacement,
  type WatermarkIssue,
  type WatermarkPlacement,
} from '@shared/watermark/placement';

import { drawWatermark } from '../lib/watermark';
import { useProjectStore } from '../store/project';

export interface Watermark {
  image: HTMLCanvasElement;
  placement: WatermarkPlacement;
  issue: WatermarkIssue | null;
}

/** The current watermark, drawn once per settings change; null when there is nothing to show. */
export function useWatermark(): Watermark | null {
  const settings = useProjectStore((s) => s.settings.watermark);
  return useMemo(() => {
    const image = drawWatermark(settings);
    return image
      ? {
          image,
          placement: watermarkPlacement(settings, image.height),
          issue: watermarkIssue(settings, image),
        }
      : null;
  }, [settings]);
}
