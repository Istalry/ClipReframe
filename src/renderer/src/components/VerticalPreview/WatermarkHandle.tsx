import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';

import { OUTPUT_HEIGHT } from '@shared/constants';

import { useProjectStore } from '../../store/project';

interface WatermarkHandleProps {
  image: { width: number; height: number };
  /** Top-left corner of the image, in output pixels. */
  x: number;
  top: number;
  /** Preview pixels per output pixel. */
  scale: number;
}

/** Transparent area over the drawn watermark that drags it up and down. */
export function WatermarkHandle({ image, x, top, scale }: WatermarkHandleProps): ReactNode {
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>): void => {
    e.preventDefault();
    const { updateWatermark, settings } = useProjectStore.getState();
    const startY = e.clientY;
    const startPosition = settings.watermark.positionY;
    const onMove = (ev: PointerEvent): void => {
      const moved = (ev.clientY - startY) / (scale * OUTPUT_HEIGHT);
      updateWatermark({ positionY: Math.min(1, Math.max(0, startPosition + moved)) });
    };
    const onUp = (): void => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  return (
    // Pointer shortcut only: the "Vertical position" slider does the same from the keyboard.
    <div
      aria-hidden
      title="Drag to move the watermark"
      className="hover:outline-accent absolute cursor-ns-resize touch-none rounded outline-1 outline-transparent"
      style={{
        left: x * scale,
        top: top * scale,
        width: image.width * scale,
        height: image.height * scale,
      }}
      onPointerDown={onPointerDown}
    />
  );
}
