import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { VideoInfo } from '@shared/types';

import type { RunOptions } from '../services/process';

import { frameTargets } from './commands';

import { execute } from './index';

let folder = '';

vi.mock('electron', () => ({
  app: {
    isPackaged: false,
    getAppPath: () => 'C:\\app',
    getVersion: () => '9.9.9',
    getPath: () => folder,
  },
  BrowserWindow: vi.fn(),
}));
vi.mock('../services/ffprobe', () => ({
  probeVideo: (path: string): Promise<VideoInfo> =>
    Promise.resolve({
      path,
      fileName: 'clip.mp4',
      width: 1920,
      height: 1080,
      duration: 10,
      fps: 30,
      videoCodec: 'h264',
      audioTracks: [{ index: 0, codec: 'aac', channels: 2, sampleRate: 48000, label: null }],
    }),
}));
const run = vi.fn<(command: string, args: string[], options: RunOptions) => Promise<unknown>>();
vi.mock('../services/process', () => ({ run: (...args: Parameters<typeof run>) => run(...args) }));

const cli = async (
  ...args: string[]
): Promise<{ exitCode: number; result: Record<string, unknown> }> => {
  const { text, exitCode } = await execute(args, new AbortController().signal);
  return { exitCode, result: JSON.parse(text) as Record<string, unknown> };
};

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'clipreframe-cli-test-'));
  await writeFile(join(folder, 'clip.mp4'), '');
  run.mockReset();
  run.mockImplementation(async (_command, args, options) => {
    const target = args.at(-1) ?? '';
    const path = target.replace('%d', '1');
    if (/\.(png|mp4)$/.test(path)) {
      await writeFile(options.cwd && target.includes('%d') ? join(options.cwd, path) : path, 'x');
    }
    return { stdout: '', stderr: '' };
  });
});

afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

describe('execute', () => {
  it('prints the help as text', async () => {
    const { text, exitCode } = await execute(['--help'], new AbortController().signal);
    expect(text).toContain('ClipReframe 9.9.9 command line');
    expect(exitCode).toBe(0);
  });

  it('answers wrong input with a code and exit 2', async () => {
    expect(await cli('probe', join(folder, 'gone.mp4'))).toMatchObject({
      exitCode: 2,
      result: { ok: false, error: { code: 'FILE_NOT_FOUND' } },
    });
  });

  it('renders, and reads the finished file back', async () => {
    const out = join(folder, 'new folder', 'v.mp4');
    const args = ['render', join(folder, 'clip.mp4'), '--encoder', 'cpu', '--out', out];
    expect(await cli(...args)).toMatchObject({
      exitCode: 0,
      result: { ok: true, encoder: 'libx264', output: { path: out, bytes: 1 }, issues: [] },
    });
    expect(await cli(...args)).toMatchObject({ exitCode: 2, result: { ok: false } });
    expect((await cli(...args, '--overwrite')).exitCode).toBe(0);
  });

  it('never replaces the video it reads', async () => {
    const clip = join(folder, 'clip.mp4');
    expect(await cli('render', clip, '--out', clip.toUpperCase(), '--overwrite')).toMatchObject({
      exitCode: 2,
      result: { error: { message: '--out would replace a video this job reads' } },
    });
    expect(run).not.toHaveBeenCalled();
  });

  it('saves a frame, and refuses a time after the end', async () => {
    const clip = join(folder, 'clip.mp4');
    const out = join(folder, 'f.png');
    expect((await cli('frame', clip, '--at', '1', '--out', out)).exitCode).toBe(0);
    expect(existsSync(out)).toBe(true);
    expect((await cli('frame', clip, '--at', '11', '--out', join(folder, 'g'))).exitCode).toBe(2);
  });

  it('fails check with 3 on an error, and does not render it', async () => {
    const clip = join(folder, 'clip.mp4');
    const project = join(folder, 'p.json');
    await writeFile(project, JSON.stringify({ settings: { outro: { path: 'gone.mp4' } } }));
    expect(await cli('check', clip, '--project', project)).toMatchObject({
      exitCode: 3,
      result: { ok: false, issues: [{ level: 'error', code: 'OUTRO_MISSING' }] },
    });
    expect(
      await cli('render', clip, '--project', project, '--out', join(folder, 'v.mp4')),
    ).toMatchObject({ exitCode: 2, result: { error: { details: 'OUTRO_MISSING' } } });
  });

  it('reports a tool that fails with exit 1', async () => {
    const { AppError } = await import('@shared/errors');
    run.mockRejectedValue(new AppError('EXPORT_FAILED', 'boom'));
    const args = [
      'render',
      join(folder, 'clip.mp4'),
      '--encoder',
      'cpu',
      '--out',
      join(folder, 'v.mp4'),
    ];
    expect(await cli(...args)).toMatchObject({
      exitCode: 1,
      result: { error: { code: 'EXPORT_FAILED' } },
    });
  });
});

describe('frameTargets', () => {
  it('names one file, or one per time in a folder', () => {
    expect(frameTargets([2], 'C:\\x\\a.png')).toEqual([{ time: 2, path: 'C:\\x\\a.png' }]);
    expect(frameTargets([1, 1, 2.5], 'C:\\x').map((t) => t.path)).toEqual([
      'C:\\x\\frame-1s.png',
      'C:\\x\\frame-2.5s.png',
    ]);
    expect(() => frameTargets([1, 2], 'a.png')).toThrow(/must be a folder/);
  });
});
