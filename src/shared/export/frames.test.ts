import { createDefaultSettings } from '../presets/schema';
import type { VideoInfo } from '../types';

import { buildExportArgs, buildFilterComplex, type ExportArgsInput } from './filtergraph';
import { buildFrameArgs, frameIndexAt, outputDuration } from './frames';

const video = (path: string, duration: number): VideoInfo => ({
  path,
  fileName: path,
  width: 1920,
  height: 1080,
  duration,
  fps: 30,
  videoCodec: 'h264',
  audioTracks: [],
});

const input = (patch: Partial<ExportArgsInput> = {}): ExportArgsInput => ({
  source: video('in.mp4', 10),
  settings: createDefaultSettings(),
  outro: null,
  audio: { transcribeTracks: [], exportTracks: [] },
  subtitlesFile: null,
  fontsDir: 'C:\\Windows\\Fonts',
  outputPath: 'out.mp4',
  ...patch,
});

const appended = (): Partial<ExportArgsInput> => ({
  outro: video('cta.mp4', 3),
  settings: { ...createDefaultSettings(), outro: { path: 'cta.mp4', mode: 'after' } },
});

describe('outputDuration', () => {
  it('counts the trim and an appended outro', () => {
    expect(outputDuration(input())).toBe(10);
    expect(outputDuration(input({ trim: { start: 2, end: 6 } }))).toBe(4);
    expect(outputDuration(input(appended()))).toBe(13);
  });
});

describe('frameIndexAt', () => {
  it('rounds to a frame and stops at the last one', () => {
    expect([0, 1, 9.99, 10, 50].map((t) => frameIndexAt(t, input()))).toEqual([
      0, 30, 299, 299, 299,
    ]);
    expect(frameIndexAt(12, input(appended()))).toBe(360);
    expect(frameIndexAt(1, input({ source: video('in.mp4', 0) }))).toBe(0);
  });
});

describe('buildFrameArgs', () => {
  const graph = (args: string[]): string => args[args.indexOf('-filter_complex') + 1] ?? '';

  it('picks frames out of the exact filtergraph of the export', () => {
    const job = input({ ...appended(), trim: { start: 1, end: 5 } });
    const args = buildFrameArgs(job, [0, 45], { pattern: 'f-%d.png', guides: false });
    expect(graph(args)).toBe(
      `${buildFilterComplex(job)};[v]select='eq(n,0)+eq(n,45)'[frames];[a]anullsink`,
    );
    const inputs = (all: string[]): string[] => all.slice(0, all.indexOf('-filter_complex'));
    expect(inputs(args)).toEqual(inputs(buildExportArgs(job)));
    expect(args.slice(-3)).toEqual(['-frames:v', '2', 'f-%d.png']);
  });

  it('shades the covered areas only when asked', () => {
    const plain = buildFrameArgs(input(), [0], { pattern: 'f.png', guides: false });
    const guided = buildFrameArgs(input(), [0], { pattern: 'f.png', guides: true });
    expect(graph(plain)).not.toContain('drawbox');
    expect(graph(guided).match(/drawbox/g)).toHaveLength(4);
  });
});
