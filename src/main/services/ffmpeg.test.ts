import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { AppError } from '@shared/errors';
import { createDefaultSettings } from '@shared/presets/schema';
import type { ExportRequest, VideoInfo } from '@shared/types';

import { runExport } from './ffmpeg';
import type { RunOptions } from './process';

const run = vi.fn<(command: string, args: string[], options: RunOptions) => Promise<unknown>>();
let tempRoot = '';

vi.mock('electron', () => ({ app: { isPackaged: false, getAppPath: () => 'C:\\app' } }));
vi.mock('./process', () => ({ run: (...args: Parameters<typeof run>) => run(...args) }));
vi.mock('./temp', () => ({
  createTempDir: () => Promise.resolve({ path: tempRoot, dispose: () => Promise.resolve() }),
}));

const source: VideoInfo = {
  path: 'C:\\clips\\in.mp4',
  fileName: 'in.mp4',
  width: 1920,
  height: 1080,
  duration: 10,
  fps: 30,
  videoCodec: 'h264',
  audioTracks: [{ index: 0, codec: 'aac', channels: 2, sampleRate: 48000, label: null }],
};

const request = (overrides: Partial<ExportRequest> = {}): ExportRequest => ({
  source,
  settings: createDefaultSettings(),
  cues: [],
  outro: null,
  audio: { transcribeTracks: [0], exportTracks: [0] },
  outputPath: join(tempRoot, 'out.mp4'),
  encoder: 'libx264',
  trim: null,
  segments: [],
  watermark: null,
  ...overrides,
});

beforeEach(async () => {
  tempRoot = await mkdtemp(join(tmpdir(), 'clipreframe-ffmpeg-'));
  run.mockReset();
});

afterEach(async () => {
  await rm(tempRoot, { recursive: true, force: true });
});

describe('runExport', () => {
  it('spawns ffmpeg in the temp dir and reports progress from stdout blocks', async () => {
    run.mockImplementation((_cmd, _args, options) => {
      options.onStdoutLine?.('out_time_us=2500000');
      options.onStdoutLine?.('speed=2x');
      options.onStdoutLine?.('progress=continue');
      return Promise.resolve({ stdout: '', stderr: '' });
    });
    const progress: number[] = [];
    const out = await runExport({
      jobId: 'j1',
      request: request(),
      signal: new AbortController().signal,
      onProgress: (p) => progress.push(p.fraction),
    });
    expect(out).toEqual({ outputPath: join(tempRoot, 'out.mp4'), encoder: 'libx264' });
    const [cmd, args, options] = run.mock.calls[0]!;
    expect(cmd).toMatch(/ffmpeg\.exe$/);
    expect(options.cwd).toBe(tempRoot);
    expect(args).toContain('-filter_complex');
    expect(args[args.length - 1]).toBe(join(tempRoot, 'out.mp4'));
    // 2.5 s of 10 s, then the final 100 %.
    expect(progress).toEqual([0.25, 1]);
  });

  it('writes subs.ass and references it when subtitles are enabled', async () => {
    run.mockResolvedValue({ stdout: '', stderr: '' });
    const settings = createDefaultSettings();
    settings.subtitles.enabled = true;
    settings.subtitles.style.highlightMode = 'none';
    await runExport({
      jobId: 'j2',
      request: request({ settings, cues: [{ id: 'c', start: 1, end: 2, text: 'Salut' }] }),
      signal: new AbortController().signal,
      onProgress: () => undefined,
    });
    const ass = await readFile(join(tempRoot, 'subs.ass'), 'utf8');
    expect(ass).toContain('Dialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,Salut');
    const args = run.mock.calls[0]![1];
    expect(args.join(' ')).toContain('subtitles=subs.ass');
  });

  it('writes the watermark image and overlays it', async () => {
    run.mockResolvedValue({ stdout: '', stderr: '' });
    const png = new Uint8Array(24);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    png.set([0x49, 0x48, 0x44, 0x52], 12);
    png.set([0, 0, 2, 0, 0, 0, 0, 148], 16);
    await runExport({
      jobId: 'w1',
      request: request({ watermark: png }),
      signal: new AbortController().signal,
      onProgress: () => undefined,
    });
    expect(new Uint8Array(await readFile(join(tempRoot, 'watermark.png')))).toEqual(png);
    const args = run.mock.calls[0]![1];
    expect(args).toContain('watermark.png');
    // 148 px image, 24 px margin: a 100 px drawing centred on 62 % of 1920.
    expect(args.join(' ')).toContain("overlay=x=24:y='1116'");
  });

  it('refuses a watermark that is not a PNG', async () => {
    await expect(
      runExport({
        jobId: 'w2',
        request: request({ watermark: new Uint8Array([1, 2, 3]) }),
        signal: new AbortController().signal,
        onProgress: () => undefined,
      }),
    ).rejects.toMatchObject({ code: 'EXPORT_FAILED' });
    expect(run).not.toHaveBeenCalled();
  });

  it('skips subtitles when enabled but there are no cues', async () => {
    run.mockResolvedValue({ stdout: '', stderr: '' });
    const settings = createDefaultSettings();
    settings.subtitles.enabled = true;
    await runExport({
      jobId: 'j3',
      request: request({ settings, cues: [] }),
      signal: new AbortController().signal,
      onProgress: () => undefined,
    });
    expect(run.mock.calls[0]![1].join(' ')).not.toContain('subtitles=');
  });

  it('shifts subtitles to the trim start and seeks the input', async () => {
    run.mockResolvedValue({ stdout: '', stderr: '' });
    const settings = createDefaultSettings();
    settings.subtitles.enabled = true;
    settings.subtitles.style.highlightMode = 'none';
    await runExport({
      jobId: 'j7',
      request: request({
        settings,
        trim: { start: 4, end: 8 },
        cues: [
          { id: 'x', start: 1, end: 2, text: 'cut' },
          { id: 'y', start: 5, end: 6, text: 'kept' },
        ],
      }),
      signal: new AbortController().signal,
      onProgress: () => undefined,
    });
    const ass = await readFile(join(tempRoot, 'subs.ass'), 'utf8');
    expect(ass).toContain('Dialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,kept');
    expect(ass).not.toContain('cut');
    expect(run.mock.calls[0]![1]).toEqual(expect.arrayContaining(['-ss', '4', '-to', '8']));
  });

  it('falls back to x264 once when a GPU encoder fails, and reports it', async () => {
    run
      .mockRejectedValueOnce(new AppError('EXPORT_FAILED', 'h264_nvenc: driver error'))
      .mockResolvedValueOnce({ stdout: '', stderr: '' });
    const out = await runExport({
      jobId: 'j5',
      request: request({ encoder: 'h264_nvenc' }),
      signal: new AbortController().signal,
      onProgress: () => undefined,
    });
    expect(out.encoder).toBe('libx264');
    expect(run.mock.calls[0]![1]).toContain('h264_nvenc');
    expect(run.mock.calls[1]![1]).toContain('libx264');
  });

  it('does not retry an x264 failure', async () => {
    run.mockRejectedValue(new AppError('EXPORT_FAILED', 'boom'));
    await expect(
      runExport({
        jobId: 'j6',
        request: request(),
        signal: new AbortController().signal,
        onProgress: () => undefined,
      }),
    ).rejects.toMatchObject({ code: 'EXPORT_FAILED' });
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('removes the partial output and rethrows on failure or cancel', async () => {
    const outputPath = join(tempRoot, 'partial.mp4');
    run.mockImplementation(async () => {
      await writeFile(outputPath, 'partial');
      throw new AppError('EXPORT_CANCELLED', 'Cancelled');
    });
    await expect(
      runExport({
        jobId: 'j4',
        request: request({ outputPath }),
        signal: new AbortController().signal,
        onProgress: () => undefined,
      }),
    ).rejects.toMatchObject({ code: 'EXPORT_CANCELLED' });
    await expect(readFile(outputPath)).rejects.toThrow();
  });
});
