import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { AppError } from '@shared/errors';
import type { ExportArgsInput } from '@shared/export/filtergraph';
import { applyTrimToCues } from '@shared/export/trim';
import type { WatermarkInput } from '@shared/export/watermark-chain';
import { buildAss } from '@shared/subtitles/ass';
import type { ExportRequest } from '@shared/types';
import { watermarkPlacement } from '@shared/watermark/placement';
import { readPngSize } from '@shared/watermark/png';

import { getSystemFontsDir } from '../binaries';

const SUBTITLES_FILE = 'subs.ass';
const WATERMARK_FILE = 'watermark.png';

/** Save the image the renderer drew next to the subtitles, for ffmpeg to read. */
async function writeWatermark(
  request: ExportRequest,
  folder: string,
): Promise<WatermarkInput | null> {
  if (!request.watermark) {
    return null;
  }
  const size = readPngSize(request.watermark);
  if (!size) {
    throw new AppError('EXPORT_FAILED', 'The watermark image is not a PNG');
  }
  await writeFile(join(folder, WATERMARK_FILE), request.watermark);
  return {
    file: WATERMARK_FILE,
    placement: watermarkPlacement(request.settings.watermark, size.height),
  };
}

/**
 * Write the subtitles and the watermark into `folder`, which must be ffmpeg's cwd, and describe
 * the whole job for the argv builders. Shared by exports and single frames.
 */
export async function prepareExport(
  request: ExportRequest,
  folder: string,
): Promise<ExportArgsInput> {
  const useSubtitles = request.settings.subtitles.enabled && request.cues.length > 0;
  if (useSubtitles) {
    const ass = buildAss(
      applyTrimToCues(request.cues, request.trim),
      request.settings.subtitles.style,
    );
    await writeFile(join(folder, SUBTITLES_FILE), ass, 'utf8');
  }
  return {
    source: request.source,
    settings: request.settings,
    outro: request.outro,
    audio: request.audio,
    subtitlesFile: useSubtitles ? SUBTITLES_FILE : null,
    fontsDir: getSystemFontsDir(),
    outputPath: request.outputPath,
    encoder: request.encoder,
    trim: request.trim,
    segments: request.segments,
    watermark: await writeWatermark(request, folder),
  };
}
