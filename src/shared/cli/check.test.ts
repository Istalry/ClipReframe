import { createDefaultSettings, DEFAULT_SUBTITLE_STYLE } from '../presets/schema';
import type { ProjectSettings, VideoInfo } from '../types';

import { checkJob, describeCrops, subtitleBand, watermarkBoxes, type CheckInput } from './check';

const video = (width: number, height: number): VideoInfo => ({
  path: 'in.mp4',
  fileName: 'in.mp4',
  width,
  height,
  duration: 10,
  fps: 30,
  videoCodec: 'h264',
  audioTracks: [],
});

const input = (patch: Partial<CheckInput> = {}): CheckInput => ({
  source: video(1920, 1080),
  settings: createDefaultSettings(),
  segments: [{ start: 0, layout: 'split' }],
  cues: [],
  exportTracks: [0],
  outro: null,
  adjusted: [],
  watermark: null,
  ...patch,
});

const codes = (patch: Partial<CheckInput>): string[] => checkJob(input(patch)).map((i) => i.code);

const withSubtitles = (style: Partial<typeof DEFAULT_SUBTITLE_STYLE> = {}): ProjectSettings => {
  const settings = createDefaultSettings();
  return {
    ...settings,
    subtitles: {
      ...settings.subtitles,
      enabled: true,
      style: { ...DEFAULT_SUBTITLE_STYLE, ...style },
    },
  };
};

const cues = [{ id: 'a', start: 0, end: 1, text: 'Hi' }];
/** A 600×200 drawing with its 24 px margin. */
const watermark = { width: 648, height: 248 };

describe('checkJob', () => {
  it('finds nothing wrong with the built-in settings', () => {
    expect(codes({})).toEqual([]);
  });

  it('makes a missing outro an error, and an odd shape a warning', () => {
    const settings: ProjectSettings = {
      ...createDefaultSettings(),
      outro: { path: 'gone.mp4', mode: 'after' },
    };
    expect(checkJob(input({ settings }))).toEqual([
      { level: 'error', code: 'OUTRO_MISSING', message: 'Outro video not found: gone.mp4' },
    ]);
    expect(codes({ settings, outro: video(1920, 1080) })).toEqual(['OUTRO_NOT_VERTICAL']);
    expect(codes({ settings, outro: video(1080, 1920) })).toEqual([]);
  });

  it('reports the clip shape, reshaped crops and silence', () => {
    expect(
      codes({ source: video(1080, 1080), adjusted: ['webcamRect'], exportTracks: [] }),
    ).toEqual(['SOURCE_NOT_16_9', 'RECT_ADJUSTED', 'SILENT']);
  });

  it('reports subtitles without cues, and cues without subtitles', () => {
    expect(codes({ settings: withSubtitles() })).toEqual(['SUBTITLES_EMPTY']);
    expect(codes({ cues })).toEqual(['SUBTITLES_OFF']);
  });

  it('reports subtitles that the apps cover or that meet the watermark', () => {
    expect(codes({ settings: withSubtitles(), cues })).toEqual(['SUBTITLES_COVERED']);
    expect(codes({ settings: withSubtitles({ marginV: 460 }), cues })).toEqual([]);
    // Subtitles end at 1220 px; the watermark is centred on 62 % of the height, 1190 px.
    expect(codes({ settings: withSubtitles({ marginV: 700 }), cues, watermark })).toEqual([
      'SUBTITLES_OVER_WATERMARK',
    ]);
  });

  it('reports a watermark that is blank, too wide or covered', () => {
    const settings = createDefaultSettings();
    settings.watermark.twitch.enabled = true;
    expect(codes({ settings })).toEqual(['WATERMARK_EMPTY']);
    settings.watermark.twitch.text = 'jane';
    expect(codes({ settings, watermark })).toEqual([]);
    expect(codes({ settings, watermark: { width: 1300, height: 248 } })).toEqual(['WATERMARK_CUT']);
    settings.watermark.positionY = 0.95;
    expect(codes({ settings, watermark })).toEqual(['WATERMARK_COVERED']);
  });
});

describe('subtitleBand', () => {
  it('follows the alignment and the offset', () => {
    const band = (patch: Partial<typeof DEFAULT_SUBTITLE_STYLE>) =>
      subtitleBand({ ...DEFAULT_SUBTITLE_STYLE, fontSize: 60, marginV: 200, ...patch });
    expect(band({})).toEqual({ top: 1660, bottom: 1720 });
    expect(band({ alignment: 'top', offsetY: 10 })).toEqual({ top: 210, bottom: 270 });
    expect(band({ alignment: 'center', offsetY: -60 })).toEqual({ top: 870, bottom: 930 });
  });
});

describe('describeCrops', () => {
  it('lists each part of the video with its source pixels', () => {
    const crops = describeCrops(
      input({
        segments: [
          { start: 0, layout: 'split' },
          { start: 4, layout: 'fill' },
        ],
      }),
    );
    expect(crops.map((c) => [c.from, c.to, c.region, c.output.y, c.output.height])).toEqual([
      [0, 4, 'webcam', 0, 672],
      [0, 4, 'gameplay', 672, 1248],
      [4, 10, 'gameplay', 0, 1920],
    ]);
    expect(crops[2]).toMatchObject({ source: { width: 608, height: 1080 }, scale: 1.78 });
  });
});

describe('watermarkBoxes', () => {
  it('gives the visible drawing at every height', () => {
    const settings = createDefaultSettings();
    expect(watermarkBoxes(settings, null)).toEqual([]);
    expect(watermarkBoxes(settings, watermark)).toEqual([
      { x: 48, y: 1090, width: 600, height: 200 },
    ]);
    settings.watermark.move = true;
    expect(watermarkBoxes(settings, watermark)).toHaveLength(3);
  });
});
