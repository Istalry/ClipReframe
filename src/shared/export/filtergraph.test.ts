import { toPixelRect } from '../geometry/layout';
import { createDefaultSettings } from '../presets/schema';
import type { VideoInfo } from '../types';

import {
  buildExportArgs,
  buildFilterComplex,
  escapeFilterPath,
  parseProgressBlock,
  pickOutputFps,
  totalOutputDuration,
  type ExportArgsInput,
} from './filtergraph';

const source: VideoInfo = {
  path: 'C:\\clips\\my clip.mp4',
  fileName: 'my clip.mp4',
  width: 1920,
  height: 1080,
  duration: 42,
  fps: 60,
  videoCodec: 'h264',
  audioTracks: [
    { index: 0, codec: 'aac', channels: 2, sampleRate: 48000, label: null },
    { index: 1, codec: 'aac', channels: 2, sampleRate: 48000, label: 'Mic' },
    { index: 2, codec: 'aac', channels: 2, sampleRate: 48000, label: 'Game' },
  ],
};

const outro: VideoInfo = {
  path: 'C:\\clips\\cta.mp4',
  fileName: 'cta.mp4',
  width: 1080,
  height: 1920,
  duration: 3,
  fps: 30,
  videoCodec: 'h264',
  audioTracks: [],
};

const base = (): ExportArgsInput => ({
  source,
  settings: createDefaultSettings(),
  outro: null,
  audio: { transcribeTracks: [0], exportTracks: [0] },
  subtitlesFile: null,
  fontsDir: 'C:\\Windows\\Fonts',
  outputPath: 'D:\\out\\my clip_vertical.mp4',
});

describe('escapeFilterPath', () => {
  it('uses forward slashes and escapes colons', () => {
    expect(escapeFilterPath('C:\\Windows\\Fonts')).toBe('C\\:/Windows/Fonts');
  });

  it('handles accents and spaces untouched', () => {
    expect(escapeFilterPath('C:\\Users\\Zoé Ünal\\x')).toBe('C\\:/Users/Zoé Ünal/x');
  });
});

describe('pickOutputFps', () => {
  it('caps at 60 and falls back to 30', () => {
    expect(pickOutputFps(120)).toBe(60);
    expect(pickOutputFps(29.97)).toBe(29.97);
    expect(pickOutputFps(0)).toBe(30);
    expect(pickOutputFps(Number.NaN)).toBe(30);
  });
});

describe('buildFilterComplex', () => {
  it('split layout crops twice, stacks, and ends in [v]/[a]', () => {
    const fc = buildFilterComplex(base());
    expect(fc).toMatch(/\[0:v\]crop=\d+:\d+:\d+:\d+,scale=1080:\d+:flags=lanczos,setsar=1\[top\]/);
    expect(fc).toContain('[bot]');
    expect(fc).toContain('[top][bot]vstack=inputs=2[stacked]');
    expect(fc).toContain('[stacked]fps=60,format=yuv420p[vmain]');
    expect(fc).toContain('[0:a:0]aformat=');
    expect(fc).not.toContain('amix');
    expect(fc).toContain('[vmain]null[v]');
    expect(fc).toContain('[amain]anull[a]');
    expect(fc).not.toContain('subtitles=');
  });

  it('crop dimensions are even', () => {
    const fc = buildFilterComplex(base());
    for (const m of fc.matchAll(/crop=(\d+):(\d+):(\d+):(\d+)/g)) {
      for (const v of m.slice(1, 5)) {
        expect(Number(v) % 2).toBe(0);
      }
    }
  });

  it('fill layout produces a single 1080x1920 scale', () => {
    const input = base();
    input.settings = { ...input.settings, layout: 'fill' };
    const fc = buildFilterComplex(input);
    expect(fc).not.toContain('vstack');
    expect(fc).toContain('scale=1080:1920:flags=lanczos');
  });

  it('adds the subtitles filter after scaling with an escaped fontsdir', () => {
    const fc = buildFilterComplex({ ...base(), subtitlesFile: 'subs.ass' });
    expect(fc).toContain("format=yuv420p,subtitles=subs.ass:fontsdir='C\\:/Windows/Fonts'[vmain]");
  });

  it('with an outro, normalises it and concatenates; silent outro gets anullsrc', () => {
    const fc = buildFilterComplex({ ...base(), outro });
    expect(fc).toContain('[1:v]scale=1080:1920:force_original_aspect_ratio=decrease');
    expect(fc).toContain('pad=1080:1920:(ow-iw)/2:(oh-ih)/2');
    expect(fc).toContain('anullsrc=r=48000:cl=stereo:d=3[aout]');
    expect(fc).toContain('[vmain][amain][vout][aout]concat=n=2:v=1:a=1[v][a]');
  });

  it('silent source gets a generated audio track', () => {
    const fc = buildFilterComplex({ ...base(), source: { ...source, audioTracks: [] } });
    expect(fc).toContain('anullsrc=r=48000:cl=stereo:d=42[amain]');
  });

  it('mixes the selected export tracks and ignores the transcription choice', () => {
    const fc = buildFilterComplex({
      ...base(),
      audio: { transcribeTracks: [1], exportTracks: [0, 2] },
    });
    expect(fc).toContain('[0:a:0]aformat=');
    expect(fc).toContain('[0:a:2]aformat=');
    expect(fc).not.toContain('[0:a:1]');
    expect(fc).toContain('[amain_0][amain_1]amix=inputs=2:normalize=0,alimiter=limit=0.95[amain]');
  });

  it('deselecting every track makes the export silent', () => {
    const fc = buildFilterComplex({
      ...base(),
      audio: { transcribeTracks: [0], exportTracks: [] },
    });
    expect(fc).toContain('anullsrc=r=48000:cl=stereo:d=42[amain]');
  });

  it('drops selected tracks that the clip does not have', () => {
    const fc = buildFilterComplex({
      ...base(),
      audio: { transcribeTracks: [], exportTracks: [0, 7] },
    });
    expect(fc).toContain('[0:a:0]aformat=');
    expect(fc).not.toContain('amix');
  });

  it('an outro with several tracks is mixed entirely', () => {
    const fc = buildFilterComplex({
      ...base(),
      outro: { ...outro, audioTracks: source.audioTracks },
    });
    expect(fc).toContain('[1:a:0]aformat=');
    expect(fc).toContain('[1:a:2]aformat=');
    expect(fc).toContain('amix=inputs=3:normalize=0,alimiter=limit=0.95[aout]');
  });
});

describe('buildExportArgs', () => {
  it('produces a compliant encode command', () => {
    const args = buildExportArgs({ ...base(), outro });
    expect(args.slice(0, 2)).toEqual(['-hide_banner', '-loglevel']);
    expect(args).toContain('-progress');
    expect(args.filter((a) => a === '-i')).toHaveLength(2);
    expect(args[args.indexOf('-i') + 1]).toBe(source.path);
    expect(args).toEqual(
      expect.arrayContaining(['libx264', '-crf', '17', 'high', 'yuv420p', 'aac', '+faststart']),
    );
    expect(args[args.length - 1]).toBe('D:\\out\\my clip_vertical.mp4');
    expect(args).not.toContain('-ss');
  });

  it('seeks the source on the input side when trimmed and sizes the silence to match', () => {
    const args = buildExportArgs({
      ...base(),
      trim: { start: 3.5, end: 10 },
      audio: { transcribeTracks: [], exportTracks: [] },
    });
    const i = args.indexOf('-i');
    expect(args.slice(i - 4, i + 2)).toEqual(['-ss', '3.500', '-to', '10', '-i', source.path]);
    expect(args[args.indexOf('-filter_complex') + 1]).toContain(
      'anullsrc=r=48000:cl=stereo:d=6.500',
    );
  });
});

describe('totalOutputDuration', () => {
  it('sums source and outro, honouring the trim', () => {
    expect(totalOutputDuration(source, null)).toBe(42);
    expect(totalOutputDuration(source, outro)).toBe(45);
    expect(totalOutputDuration(source, outro, { start: 10, end: 20 })).toBe(13);
  });
});

describe('parseProgressBlock', () => {
  it('reads out_time_us and speed', () => {
    const block =
      'frame=100\nfps=50\nout_time_us=12500000\nout_time=00:00:12.5\nspeed=1.5x\nprogress=continue';
    expect(parseProgressBlock(block)).toEqual({ outTime: 12.5, speed: '1.5x' });
  });

  it('returns null when no time is present', () => {
    expect(parseProgressBlock('frame=1\nprogress=continue')).toBeNull();
  });

  it('clamps negative sentinel values', () => {
    expect(parseProgressBlock('out_time_us=-9223372036854775808')?.outTime).toBe(0);
  });
});

describe('segments', () => {
  /** Only the chains producing `[stacked]`, i.e. the clip's own video. */
  const chains = (input: ExportArgsInput): string[] => {
    const all = buildFilterComplex(input).split(';');
    return all.slice(
      0,
      all.findIndex((c) => c.startsWith('[stacked]')),
    );
  };

  it('renders a single segment exactly like a clip without cuts', () => {
    const plain = chains(base());
    expect(chains({ ...base(), segments: [] })).toEqual(plain);
    expect(chains({ ...base(), segments: [{ start: 0, layout: 'split' }] })).toEqual(plain);
    expect(chains({ ...base(), segments: [{ start: 0, layout: 'fill' }] })).toEqual(
      chains({ ...base(), settings: { ...createDefaultSettings(), layout: 'fill' } }),
    );
  });

  it('trims each segment, gives it its own layout and concatenates them', () => {
    const settings = createDefaultSettings();
    const graph = chains({
      ...base(),
      segments: [
        { start: 0, layout: 'split' },
        { start: 10, layout: 'fill' },
      ],
    });
    // Two crops for the split part, one for the fill part, then the concat.
    expect(graph).toHaveLength(5);
    expect(graph[0]).toContain('[0:v]trim=start=0:end=10,setpts=PTS-STARTPTS,crop=');
    expect(graph[0]).toMatch(/\[top0\]$/);
    expect(graph[2]).toBe('[top0][bot0]vstack=inputs=2[v0]');
    expect(graph[3]).toContain('[0:v]trim=start=10,setpts=PTS-STARTPTS,crop=');
    expect(graph[3]).toMatch(/scale=1080:1920:flags=lanczos,setsar=1\[v1\]$/);
    expect(graph[4]).toBe('[v0][v1]concat=n=2:v=1:a=0[stacked]');
    // The fill segment crops `fillRect`, the split one `gameplayRect`.
    expect(graph[3]).not.toContain(`crop=${settings.gameplayRect.width}`);
  });

  it('crops a reframed segment with its own rectangle', () => {
    const settings = createDefaultSettings();
    const own = { x: 0, y: 0, width: 0.4, height: 1 };
    const graph = chains({
      ...base(),
      segments: [
        { start: 0, layout: 'split' },
        { start: 10, layout: 'split', rects: { gameplay: own } },
      ],
    });
    const clipCrop = toPixelRect(settings.gameplayRect, { width: 1920, height: 1080 });
    const ownCrop = toPixelRect(own, { width: 1920, height: 1080 });
    expect(graph[1]).toContain(`crop=${clipCrop.width}:${clipCrop.height}:${clipCrop.x}:`);
    expect(graph[4]).toContain(`crop=${ownCrop.width}:${ownCrop.height}:${ownCrop.x}:`);
    // The kind it did not override still follows the clip.
    expect(graph[3]).toContain(`crop=${toPixelRect(settings.webcamRect, { width: 1920, height: 1080 }).width}:`);
  });

  it('clips segments to the trim and shifts them to the output timeline', () => {
    const graph = chains({
      ...base(),
      trim: { start: 5, end: 30 },
      segments: [
        { start: 0, layout: 'split' },
        { start: 10, layout: 'fill' },
        { start: 40, layout: 'split' },
      ],
    });
    expect(graph[0]).toContain('trim=start=0:end=5,setpts=PTS-STARTPTS');
    expect(graph[3]).toContain('trim=start=5,setpts=PTS-STARTPTS');
    expect(graph[4]).toBe('[v0][v1]concat=n=2:v=1:a=0[stacked]');
  });

  it('keeps three segments in order', () => {
    const graph = chains({
      ...base(),
      segments: [
        { start: 0, layout: 'fill' },
        { start: 10, layout: 'fill' },
        { start: 20, layout: 'fill' },
      ],
    });
    expect(graph).toEqual([
      expect.stringContaining('trim=start=0:end=10'),
      expect.stringContaining('trim=start=10:end=20'),
      expect.stringContaining('trim=start=20,'),
      '[v0][v1][v2]concat=n=3:v=1:a=0[stacked]',
    ]);
  });
});

describe('outro placement', () => {
  const overlaySettings = (mode: 'after' | 'overlay') => ({
    ...createDefaultSettings(),
    outro: { path: outro.path, mode },
  });
  const withOutro = (mode: 'after' | 'overlay', over: Partial<ExportArgsInput> = {}) =>
    buildFilterComplex({ ...base(), outro, settings: overlaySettings(mode), ...over });

  it('appends the outro by default, exactly as before', () => {
    expect(withOutro('after')).toBe(buildFilterComplex({ ...base(), outro }));
  });

  it('composites a transparent appended outro over black', () => {
    const graph = withOutro('after', { outro: { ...outro, pixelFormat: 'yuva444p12le' } });
    expect(graph).toContain('format=yuva420p,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=black@0');
    expect(graph).toContain('premultiply=inplace=1,format=yuv420p[vout]');
  });

  it('leaves an opaque appended outro alone', () => {
    expect(withOutro('after', { outro: { ...outro, pixelFormat: 'yuv420p' } })).not.toContain(
      'premultiply',
    );
  });

  it('composites a silent outro over the end of the clip without touching the audio', () => {
    const graph = withOutro('overlay');
    expect(graph).toContain('[stacked]fps=60,format=yuv420p[base]');
    expect(graph).toContain('format=yuva420p,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=black@0');
    expect(graph).toContain('setpts=PTS-STARTPTS+39/TB[vout]');
    expect(graph).toContain('[base][vout]overlay=eof_action=pass[ov]');
    expect(graph).toContain('[ov]null[vmain]');
    expect(graph).toContain('[amain]anull[a]');
    expect(graph).not.toContain('concat=n=2');
    expect(graph).not.toContain('[aout]');
  });

  it('starts the overlay at the trim start when the outro is longer than the clip', () => {
    expect(withOutro('overlay', { trim: { start: 10, end: 12 } })).toContain(
      'setpts=PTS-STARTPTS+0/TB[vout]',
    );
    expect(withOutro('overlay', { trim: { start: 3.5, end: 10 } })).toContain(
      'setpts=PTS-STARTPTS+3.500/TB[vout]',
    );
  });

  it('draws the subtitles over the outro', () => {
    const graph = withOutro('overlay', { subtitlesFile: 'subs.ass' });
    expect(graph).toContain("[ov]subtitles=subs.ass:fontsdir='C\\:/Windows/Fonts'[vmain]");
  });

  it('mixes the outro audio in at its start time', () => {
    const graph = buildFilterComplex({
      ...base(),
      outro: {
        ...outro,
        audioTracks: [{ index: 0, codec: 'aac', channels: 2, sampleRate: 48000, label: null }],
      },
      settings: overlaySettings('overlay'),
    });
    expect(graph).toContain('[aout]adelay=delays=39000:all=1[aoutd]');
    expect(graph).toContain('[amain][aoutd]amix=inputs=2:duration=first:normalize=0');
  });

  it('does not extend the progress denominator for an overlay outro', () => {
    expect(totalOutputDuration(source, outro, null, 'after')).toBe(45);
    expect(totalOutputDuration(source, outro, null, 'overlay')).toBe(42);
    expect(totalOutputDuration(source, outro, { start: 10, end: 20 }, 'overlay')).toBe(10);
  });
});
