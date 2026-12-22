import { createDefaultSettings } from '../presets/schema';
import type { VideoInfo } from '../types';

import { buildExportArgs, buildFilterComplex, type ExportArgsInput } from './filtergraph';
import { watermarkTopExpression } from './watermark-chain';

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

const input = (overrides: Partial<ExportArgsInput> = {}): ExportArgsInput => ({
  source: video('in.mp4', 20),
  settings: createDefaultSettings(),
  outro: null,
  audio: { transcribeTracks: [], exportTracks: [] },
  subtitlesFile: 'subs.ass',
  fontsDir: 'C:\\Windows\\Fonts',
  outputPath: 'out.mp4',
  watermark: { file: 'watermark.png', placement: { x: 24, tops: [1000] } },
  ...overrides,
});

const overlayOutro = (): Partial<ExportArgsInput> => ({
  outro: video('cta.mov', 3),
  settings: { ...createDefaultSettings(), outro: { path: 'cta.mov', mode: 'overlay' } },
});

describe('watermarkTopExpression', () => {
  it('is a constant for a fixed watermark', () => {
    expect(watermarkTopExpression({ x: 0, tops: [-24] })).toBe('-24');
    expect(watermarkTopExpression({ x: 0, tops: [] })).toBe('0');
  });

  it('steps through the stops every five seconds', () => {
    expect(watermarkTopExpression({ x: 0, tops: [10, 20, 30] })).toBe(
      'if(lt(mod(t,15),5),10,if(lt(mod(t,15),10),20,30))',
    );
  });
});

describe('watermark in the export', () => {
  it('goes over the clip and under the subtitles', () => {
    const fc = buildFilterComplex(input());
    expect(fc).toContain('[stacked]fps=30,format=yuv420p[clip]');
    expect(fc).toContain("[clip][1:v]overlay=x=24:y='1000':eof_action=repeat[base]");
    expect(fc).toContain('[base]subtitles=subs.ass');
  });

  it('is the last input, after the outro', () => {
    const args = buildExportArgs(input(overlayOutro()));
    const inputs = args.filter((_, i) => args[i - 1] === '-i');
    expect(inputs).toEqual(['in.mp4', 'cta.mov', 'watermark.png']);
    expect(buildFilterComplex(input(overlayOutro()))).toContain('[clip][2:v]overlay');
  });

  it('stays under an outro placed on top of the clip', () => {
    const fc = buildFilterComplex(input(overlayOutro()));
    expect(fc.indexOf('[base];')).toBeLessThan(fc.indexOf('[base][vout]overlay'));
    expect(fc).toContain('[ov]subtitles=subs.ass');
  });

  it('is not drawn on an outro appended after the clip', () => {
    const fc = buildFilterComplex(input({ outro: video('cta.mp4', 3), subtitlesFile: null }));
    expect(fc).toContain('[base]null[vmain]');
    expect(fc).toContain('[vmain][amain][vout][aout]concat=n=2');
    expect(fc.match(/\[2:v\]/g)).toHaveLength(1);
  });

  it('leaves the export untouched when there is none', () => {
    const args = buildExportArgs(input({ watermark: null }));
    expect(args).not.toContain('watermark.png');
    expect(args.join(' ')).not.toContain('overlay');
  });
});
