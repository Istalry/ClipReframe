import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createDefaultSettings } from '@shared/presets/schema';
import type { VideoInfo } from '@shared/types';

import { PresetsStore } from '../services/presets-store';

import type { JobOptions } from './args';
import { loadConfiguration, resolveJob } from './job';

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
      audioTracks: [0, 1].map((index) => ({
        index,
        codec: 'aac',
        channels: 2,
        sampleRate: 48000,
        label: null,
      })),
    }),
}));

let folder = '';
let presets: PresetsStore;

const options = (patch: Partial<JobOptions> = {}): JobOptions => ({
  video: join(folder, 'clip.mp4'),
  config: null,
  useDefaultConfig: true,
  project: null,
  cues: null,
  start: null,
  end: null,
  ...patch,
});

const write = async (name: string, value: unknown): Promise<string> => {
  const path = join(folder, name);
  await writeFile(path, typeof value === 'string' ? value : JSON.stringify(value));
  return path;
};

const withProject = async (project: unknown, patch: Partial<JobOptions> = {}) =>
  resolveJob(presets, options({ project: await write('project.json', project), ...patch }));

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'clipreframe-job-'));
  await write('clip.mp4', '');
  presets = new PresetsStore(join(folder, 'presets.json'));
});

afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

describe('loadConfiguration', () => {
  const save = (name: string, splitRatio: number) =>
    presets.save({ name, settings: { ...createDefaultSettings(), splitRatio } });
  const load = (config: string | null, useDefaultConfig = true) =>
    loadConfiguration(presets, { config, useDefaultConfig });

  it('uses the built-in settings when nothing is saved', async () => {
    expect(await load(null)).toEqual({ name: null, settings: createDefaultSettings() });
  });

  it('finds a configuration by name or id, and falls back to the default one', async () => {
    const shorts = await save('Shorts', 0.5);
    await save('Other', 0.4);
    expect((await load('shorts')).settings.splitRatio).toBe(0.5);
    expect((await load(shorts.id)).name).toBe('Shorts');
    expect((await load(null)).name).toBeNull();
    await presets.setDefault(shorts.id);
    expect((await load(null)).name).toBe('Shorts');
    expect((await load(null, false)).name).toBeNull();
  });

  it('says which names exist, and refuses to guess between two', async () => {
    await save('Shorts', 0.5);
    await expect(load('Reels')).rejects.toMatchObject({
      code: 'PRESET_NOT_FOUND',
      message: 'No configuration "Reels". Available: "Shorts"',
    });
    await save('shorts', 0.4);
    await expect(load('Shorts')).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  });
});

describe('resolveJob', () => {
  it('uses the whole clip with every audio track by default', async () => {
    const { request, adjusted, configuration } = await resolveJob(presets, options());
    expect(request.trim).toBeNull();
    expect(request.segments).toEqual([{ start: 0, layout: 'split' }]);
    expect(request.audio.exportTracks).toEqual([0, 1]);
    expect([adjusted, configuration]).toEqual([[], null]);
  });

  it('applies the project over the configuration, and the options over the project', async () => {
    const { request, adjusted } = await withProject(
      {
        settings: { webcamRect: { x: 0, y: 0, width: 0.4, height: 0.9 }, splitRatio: 0.4 },
        trim: { start: 1, end: 9 },
        segments: [
          { start: 5, layout: 'split' },
          { start: 0, layout: 'fill' },
        ],
        audio: { exportTracks: [1] },
        cues: [{ start: 0, end: 1, text: 'Hi' }],
      },
      { end: 6 },
    );
    expect(request.trim).toEqual({ start: 1, end: 6 });
    expect(request.settings.layout).toBe('fill');
    expect(request.segments.map((s) => s.start)).toEqual([0, 5]);
    expect(request.audio.exportTracks).toEqual([1]);
    expect(request.cues[0]?.id).toBe('cue-1');
    expect(adjusted).toEqual(['webcamRect']);
  });

  it('finds the outro next to the project file, and reports one that is missing', async () => {
    await write('cta.mp4', '');
    const found = await withProject({ settings: { outro: { path: 'cta.mp4' } } });
    expect(found.request.outro?.path).toBe(join(folder, 'cta.mp4'));
    const missing = await withProject({ settings: { outro: { path: 'gone.mp4' } } });
    expect(missing.request.outro).toBeNull();
    expect(missing.request.settings.outro?.path).toBe(join(folder, 'gone.mp4'));
  });

  it('reads JSON saved by PowerShell, with its byte order mark', async () => {
    const { request } = await withProject('\uFEFF{"settings":{"splitRatio":0.5}}');
    expect(request.settings.splitRatio).toBe(0.5);
  });

  it.each([
    ['{', /not valid JSON/],
    [{ settings: { zoom: 2 } }, /invalid settings/],
    [{ trimm: {} }, /invalid values/],
    [{ trim: { start: 2, end: 40 } }, /within the clip/],
    [{ trim: { start: 2, end: 2.1 } }, /at least/],
    [{ segments: [{ start: 3, layout: 'fill' }] }, /start at 0/],
    [
      {
        segments: [
          { start: 0, layout: 'fill' },
          { start: 0, layout: 'split' },
        ],
      },
      /same time/,
    ],
    [
      {
        segments: [
          { start: 0, layout: 'fill' },
          { start: 10, layout: 'split' },
        ],
      },
      /before the end/,
    ],
    [{ audio: { exportTracks: [2] } }, /no audio track 2/],
  ])('refuses %j', async (project, message) => {
    await expect(withProject(project)).rejects.toMatchObject({
      code: 'INVALID_INPUT',
      message: expect.stringMatching(message) as string,
    });
  });

  it('reports a missing or unsupported file', async () => {
    await expect(
      resolveJob(presets, options({ video: join(folder, 'no.mp4') })),
    ).rejects.toMatchObject({ code: 'FILE_NOT_FOUND' });
    await expect(
      resolveJob(presets, options({ video: await write('clip.txt', '') })),
    ).rejects.toMatchObject({ code: 'UNSUPPORTED_MEDIA' });
    await expect(
      resolveJob(presets, options({ project: join(folder, 'no.json') })),
    ).rejects.toMatchObject({ code: 'FILE_NOT_FOUND' });
  });
});
