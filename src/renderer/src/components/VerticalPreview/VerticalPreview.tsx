import { useEffect, useLayoutEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';

import { OUTPUT_ASPECT, OUTPUT_HEIGHT, OUTPUT_WIDTH } from '@shared/constants';
import { segmentRegionRect } from '@shared/cuts/segment-rects';
import { activeSegment, type Segment } from '@shared/cuts/segments';
import { containRect, overlayWindow } from '@shared/export/outro';
import { getOutputRegions, toPixelRect } from '@shared/geometry/layout';
import { toMediaUrl } from '@shared/media-url';
import type { ProjectSettings, VideoInfo } from '@shared/types';
import { watermarkTopAt } from '@shared/watermark/placement';

import { useFitAspect } from '../../hooks/useFitAspect';
import { useOverlaySync } from '../../hooks/useOverlaySync';
import { useActiveSegment } from '../../hooks/useSegments';
import { useWatermark, type Watermark } from '../../hooks/useWatermark';
import { useAppStore } from '../../store/app';
import { useOutroPreviewStore, selectOutroPreviewPath } from '../../store/outroPreview';
import { usePlayerStore } from '../../store/player';
import { useProjectStore } from '../../store/project';

import { CoveredAreas } from './CoveredAreas';
import { SubtitleOverlay } from './SubtitleOverlay';
import { WatermarkHandle } from './WatermarkHandle';

interface VerticalPreviewProps {
  source: VideoInfo;
}

/** Draw the current video frame through the crop regions into the 9:16 canvas. */
function drawFrame(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  settings: ProjectSettings,
  source: VideoInfo,
  segments: readonly Segment[],
  watermark: Watermark | null,
  /** Source time of the first exported frame. */
  exportStart: number,
  overlay: { video: HTMLVideoElement; start: number } | null,
): void {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, OUTPUT_WIDTH, OUTPUT_HEIGHT);
  const frame = { width: source.width, height: source.height };
  // The layout can change inside the clip, so it follows the playhead like the export does.
  const segment = activeSegment(segments, video.currentTime);
  const layout = segment.layout;
  for (const region of getOutputRegions(layout, settings.splitRatio)) {
    const rect = segmentRegionRect(settings, segment, region.kind);
    const crop = toPixelRect(rect, frame);
    ctx.drawImage(
      video,
      crop.x,
      crop.y,
      crop.width,
      crop.height,
      0,
      region.y,
      OUTPUT_WIDTH,
      region.height,
    );
  }
  if (watermark) {
    const top = watermarkTopAt(watermark.placement, video.currentTime - exportStart);
    ctx.drawImage(watermark.image, watermark.placement.x, top);
  }
  // The outro is composited on top, letterboxed exactly like ffmpeg's decrease + pad does.
  if (overlay && video.currentTime >= overlay.start && overlay.video.readyState >= 2) {
    const box = containRect({
      width: overlay.video.videoWidth,
      height: overlay.video.videoHeight,
    });
    ctx.drawImage(overlay.video, box.x, box.y, box.width, box.height);
  }
}

export function VerticalPreview({ source }: VerticalPreviewProps): ReactNode {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const fitted = useFitAspect(containerRef, OUTPUT_ASPECT);
  // Preview pixels per output pixel, for the subtitle overlay.
  const scale = fitted.height / OUTPUT_HEIGHT;

  const settings = useProjectStore((s) => s.settings);
  const { segments, segment } = useActiveSegment();
  const setSplitRatio = useProjectStore((s) => s.setSplitRatio);
  const cues = useProjectStore((s) => s.cues);
  const video = usePlayerStore((s) => s.element);
  const overlayRef = useRef<HTMLVideoElement>(null);
  const outro = useProjectStore((s) => s.settings.outro);
  const outroInfo = useProjectStore((s) => s.outroInfo);
  const trim = useProjectStore((s) => s.trim);
  const outroPreviewPath = useOutroPreviewStore(selectOutroPreviewPath(outro?.path));
  const overlayActive =
    outro?.mode === 'overlay' && outroPreviewPath !== null && outroInfo !== null;
  const overlayStartTime = overlayActive
    ? overlayWindow(source.duration, outroInfo.duration, trim).start
    : 0;
  useOverlaySync({ current: video }, overlayRef, overlayStartTime, overlayActive && video !== null);
  const watermark = useWatermark();
  const exportStart = trim?.start ?? 0;
  const showCoveredAreas = useAppStore((s) => s.showCoveredAreas);
  const playing = usePlayerStore((s) => s.playing);
  const currentTime = usePlayerStore((s) => s.currentTime);

  // Keep the latest settings in a ref so the rAF loop never closes over stale state.
  const settingsRef = useRef(settings);
  const segmentsRef = useRef(segments);
  const watermarkRef = useRef(watermark);
  useLayoutEffect(() => {
    settingsRef.current = settings;
    segmentsRef.current = segments;
    watermarkRef.current = watermark;
  }, [settings, segments, watermark]);

  // Redraw continuously while playing; otherwise once per relevant change (seek, rect drag).
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !video) {
      return;
    }
    let raf = 0;
    const draw = (): void => {
      if (video.readyState >= 2) {
        drawFrame(
          ctx,
          video,
          settingsRef.current,
          source,
          segmentsRef.current,
          watermarkRef.current,
          exportStart,
          overlayRef.current && overlayActive
            ? { video: overlayRef.current, start: overlayStartTime }
            : null,
        );
      }
      if (playing) {
        raf = requestAnimationFrame(draw);
      }
    };
    if (playing) {
      raf = requestAnimationFrame(draw);
    } else {
      // A seek fires 'seeked' after currentTime changes; draw then so the frame is decoded.
      const onSeeked = (): void => {
        draw();
      };
      const overlayVideo = overlayRef.current;
      video.addEventListener('seeked', onSeeked);
      video.addEventListener('loadeddata', onSeeked);
      video.addEventListener('canplay', onSeeked);
      // The outro seeks on its own clock, so its frames need a redraw too.
      overlayVideo?.addEventListener('seeked', onSeeked);
      overlayVideo?.addEventListener('loadeddata', onSeeked);
      draw();
      return () => {
        video.removeEventListener('seeked', onSeeked);
        video.removeEventListener('loadeddata', onSeeked);
        video.removeEventListener('canplay', onSeeked);
        overlayVideo?.removeEventListener('seeked', onSeeked);
        overlayVideo?.removeEventListener('loadeddata', onSeeked);
      };
    }
    return () => {
      cancelAnimationFrame(raf);
    };
  }, [
    video,
    playing,
    settings,
    segments,
    watermark,
    exportStart,
    source,
    currentTime,
    overlayActive,
    overlayStartTime,
  ]);

  const regions = getOutputRegions(segment.layout, settings.splitRatio);
  const splitY = segment.layout === 'split' ? (regions[0]?.height ?? 0) / OUTPUT_HEIGHT : null;

  const onSplitterDown = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const wrapper = wrapperRef.current;
    if (!wrapper) {
      return;
    }
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const onMove = (ev: PointerEvent): void => {
      const top = wrapper.getBoundingClientRect().top;
      setSplitRatio((ev.clientY - top) / wrapper.clientHeight);
    };
    const onUp = (): void => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div ref={containerRef} className="flex h-full w-full items-center justify-center">
      <div
        ref={wrapperRef}
        className="relative overflow-hidden rounded-md bg-black shadow-lg"
        style={{ width: fitted.width, height: fitted.height }}
      >
        {outroPreviewPath && (
          // Hidden: its frames are composited into the canvas, never shown directly.
          <video
            ref={overlayRef}
            src={toMediaUrl(outroPreviewPath)}
            muted
            preload="auto"
            className="pointer-events-none absolute h-px w-px opacity-0"
          />
        )}
        <canvas
          ref={canvasRef}
          width={OUTPUT_WIDTH}
          height={OUTPUT_HEIGHT}
          className="block h-full w-full"
        />
        {showCoveredAreas && <CoveredAreas scale={scale} />}
        {settings.subtitles.enabled && (
          <SubtitleOverlay
            cues={cues}
            style={settings.subtitles.style}
            currentTime={currentTime}
            scale={scale}
          />
        )}
        {watermark && (
          <WatermarkHandle
            image={watermark.image}
            x={watermark.placement.x}
            top={watermarkTopAt(watermark.placement, currentTime - exportStart)}
            scale={scale}
          />
        )}
        {splitY !== null && (
          <div
            role="separator"
            aria-label="Split ratio"
            title="Drag to change the split"
            className="group absolute right-0 left-0 h-3 -translate-y-1/2 cursor-row-resize touch-none"
            style={{ top: `${splitY * 100}%` }}
            onPointerDown={onSplitterDown}
          >
            <div className="bg-accent/70 group-hover:bg-accent absolute top-1/2 right-0 left-0 h-0.5 -translate-y-1/2" />
          </div>
        )}
      </div>
    </div>
  );
}
