import { copyFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

import { AppError } from '@shared/errors';
import { buildFrameArgs, frameIndexAt } from '@shared/export/frames';
import type { ExportRequest } from '@shared/types';

import { getBinaryPath } from '../binaries';

import { prepareExport } from './export-inputs';
import { run } from './process';
import { createTempDir } from './temp';

export interface FrameTarget {
  /** Seconds into the exported video. */
  time: number;
  path: string;
}

const FAILURE = { failureCode: 'EXPORT_FAILED', cancelCode: 'EXPORT_CANCELLED' } as const;

/** Save pictures of the vertical video at the given times, without encoding it. */
export async function runFrames(options: {
  request: ExportRequest;
  targets: readonly FrameTarget[];
  guides: boolean;
  signal: AbortSignal;
}): Promise<void> {
  const { request, targets, guides, signal } = options;
  const temp = await createTempDir('frames');
  try {
    const input = await prepareExport(request, temp.path);
    const indexOf = (target: FrameTarget): number => frameIndexAt(target.time, input);
    const indexes = [...new Set(targets.map(indexOf))].sort((a, b) => a - b);
    const args = buildFrameArgs(input, indexes, { pattern: 'frame-%d.png', guides });
    await run(getBinaryPath('ffmpeg'), args, { cwd: temp.path, signal, ...FAILURE });

    const made = new Set(await readdir(temp.path));
    for (const target of targets) {
      const file = `frame-${indexes.indexOf(indexOf(target)) + 1}.png`;
      if (!made.has(file)) {
        throw new AppError('EXPORT_FAILED', `The video has no picture at ${target.time} s`);
      }
      await copyFile(join(temp.path, file), target.path);
    }
  } finally {
    await temp.dispose().catch(() => undefined);
  }
}

/** Save pictures of a video as it is, for example one that was just rendered. */
export async function grabFrames(
  videoPath: string,
  targets: readonly FrameTarget[],
  signal: AbortSignal,
): Promise<void> {
  for (const { time, path } of targets) {
    const args = ['-hide_banner', '-loglevel', 'error', '-y', '-ss', String(time), '-i', videoPath];
    await run(getBinaryPath('ffmpeg'), [...args, '-frames:v', '1', '-update', '1', path], {
      signal,
      ...FAILURE,
    });
  }
}
