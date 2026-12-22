import { OUTPUT_ASPECT, OUTPUT_HEIGHT, OUTPUT_WIDTH } from '../constants';
import { segmentRegionRect } from '../cuts/segment-rects';
import { segmentRanges, type Segment } from '../cuts/segments';
import { getOutputRegions, toPixelRect } from '../geometry/layout';
import { effectiveMarginV } from '../subtitles/ass-format';
import type { PixelRect, ProjectSettings, SubtitleCue, SubtitleStyle, VideoInfo } from '../types';
import {
  CLEAR_AREA,
  watermarkIssue,
  watermarkMargin,
  watermarkPlacement,
} from '../watermark/placement';
import { WATERMARK_PLATFORMS } from '../watermark/schema';

export interface CheckIssue {
  /** An error makes `render` fail or produce the wrong video; a warning is worth a look. */
  level: 'error' | 'warning';
  code: string;
  message: string;
}

export interface CheckInput {
  source: VideoInfo;
  settings: ProjectSettings;
  segments: readonly Segment[];
  cues: readonly SubtitleCue[];
  exportTracks: readonly number[];
  outro: VideoInfo | null;
  /** Rectangles whose shape had to change to fill their part of the video. */
  adjusted: readonly string[];
  /** Size of the drawn watermark image, null when there is none. */
  watermark: { width: number; height: number } | null;
}

interface Band {
  top: number;
  bottom: number;
}

/** Where a one-line subtitle sits. */
export function subtitleBand(style: SubtitleStyle): Band {
  const margin = effectiveMarginV(style);
  switch (style.alignment) {
    case 'top':
      return { top: margin, bottom: margin + style.fontSize };
    case 'center': {
      const middle = OUTPUT_HEIGHT / 2 + style.offsetY;
      return { top: middle - style.fontSize / 2, bottom: middle + style.fontSize / 2 };
    }
    case 'bottom':
      return { top: OUTPUT_HEIGHT - margin - style.fontSize, bottom: OUTPUT_HEIGHT - margin };
  }
}

/** The visible drawing, without its shadow margin, at each height it takes. */
export function watermarkBoxes(
  settings: ProjectSettings,
  image: { width: number; height: number } | null,
): PixelRect[] {
  if (!image) {
    return [];
  }
  const margin = watermarkMargin(settings.watermark.size);
  const { x, tops } = watermarkPlacement(settings.watermark, image.height);
  return tops.map((top) => ({
    x: x + margin,
    y: top + margin,
    width: image.width - 2 * margin,
    height: image.height - 2 * margin,
  }));
}

export interface CropReport {
  /** Seconds in the source clip. */
  from: number;
  to: number;
  region: 'webcam' | 'gameplay';
  /** Pixels taken from the source, and where they land in the 1080×1920 video. */
  source: PixelRect;
  output: PixelRect;
  /** Enlargement; above 2 the picture starts to look soft. */
  scale: number;
}

/** What each part of the vertical video shows, segment by segment. */
export function describeCrops(
  input: Pick<CheckInput, 'source' | 'settings' | 'segments'>,
): CropReport[] {
  const { source, settings, segments } = input;
  return segmentRanges(segments, source.duration).flatMap((segment) =>
    getOutputRegions(segment.layout, settings.splitRatio).map((region) => {
      const crop = toPixelRect(segmentRegionRect(settings, segment, region.kind), source);
      return {
        from: segment.start,
        to: segment.end,
        region: region.kind,
        source: crop,
        output: { x: 0, y: region.y, width: OUTPUT_WIDTH, height: region.height },
        scale: Math.round((OUTPUT_WIDTH / crop.width) * 100) / 100,
      };
    }),
  );
}

const warning = (code: string, message: string): CheckIssue => ({
  level: 'warning',
  code,
  message,
});

function subtitleIssues({ settings, cues, watermark }: CheckInput): CheckIssue[] {
  if (!settings.subtitles.enabled) {
    return cues.length > 0
      ? [warning('SUBTITLES_OFF', 'Cues were given, but settings.subtitles.enabled is false.')]
      : [];
  }
  if (cues.length === 0) {
    return [
      warning('SUBTITLES_EMPTY', 'Subtitles are on but there are no cues. Run transcribe first.'),
    ];
  }
  const issues: CheckIssue[] = [];
  const band = subtitleBand(settings.subtitles.style);
  if (band.top < CLEAR_AREA.y || band.bottom > CLEAR_AREA.y + CLEAR_AREA.height) {
    issues.push(
      warning('SUBTITLES_COVERED', 'TikTok and Shorts may cover the subtitles at this height.'),
    );
  }
  const boxes = watermarkBoxes(settings, watermark);
  if (boxes.some((b) => b.y < band.bottom && band.top < b.y + b.height)) {
    issues.push(
      warning(
        'SUBTITLES_OVER_WATERMARK',
        'Subtitles and watermark are at the same height; subtitles go on top.',
      ),
    );
  }
  return issues;
}

function watermarkIssues({ settings, watermark }: CheckInput): CheckIssue[] {
  const issues = WATERMARK_PLATFORMS.filter(
    (p) => settings.watermark[p].enabled && settings.watermark[p].text.trim() === '',
  ).map((p) => warning('WATERMARK_EMPTY', `The ${p} watermark is on but has no text.`));
  const found = watermark ? watermarkIssue(settings.watermark, watermark) : null;
  if (found === 'cut') {
    issues.push(warning('WATERMARK_CUT', 'The watermark is wider than the video.'));
  } else if (found === 'covered') {
    issues.push(warning('WATERMARK_COVERED', 'TikTok and Shorts may cover the watermark.'));
  }
  return issues;
}

/** Everything about a job that a person looking at the preview would notice. */
export function checkJob(input: CheckInput): CheckIssue[] {
  const { source, settings, outro, adjusted, exportTracks } = input;
  const issues: CheckIssue[] = [];
  if (settings.outro && !outro) {
    issues.push({
      level: 'error',
      code: 'OUTRO_MISSING',
      message: `Outro video not found: ${settings.outro.path}`,
    });
  }
  if (outro && Math.abs(outro.width / outro.height - OUTPUT_ASPECT) > 0.02) {
    issues.push(warning('OUTRO_NOT_VERTICAL', 'The outro is not 9:16, so it gets black bars.'));
  }
  if (Math.abs(source.width / source.height - 16 / 9) > 0.02) {
    issues.push(warning('SOURCE_NOT_16_9', 'The clip is not 16:9. Check the crops.'));
  }
  if (adjusted.length > 0) {
    issues.push(
      warning('RECT_ADJUSTED', `Reshaped to fill their part of the video: ${adjusted.join(', ')}.`),
    );
  }
  if (exportTracks.length === 0) {
    issues.push(warning('SILENT', 'The clip will have no sound.'));
  }
  return [...issues, ...watermarkIssues(input), ...subtitleIssues(input)];
}
