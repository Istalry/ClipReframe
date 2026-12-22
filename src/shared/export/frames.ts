import { CLEAR_AREA, COVERED_AREAS } from '../watermark/placement';

import {
  buildFilterComplex,
  inputArgs,
  pickOutputFps,
  totalOutputDuration,
  type ExportArgsInput,
} from './filtergraph';

/** Same shading as the app's "Show areas covered by TikTok and Shorts". */
const guides = (): string =>
  [
    ...COVERED_AREAS.map(
      (a) => `drawbox=x=${a.x}:y=${a.y}:w=${a.width}:h=${a.height}:color=red@0.4:t=fill`,
    ),
    `drawbox=x=${CLEAR_AREA.x}:y=${CLEAR_AREA.y}:w=${CLEAR_AREA.width}:h=${CLEAR_AREA.height}:color=lime:t=4`,
  ].join(',');

/** Length of the exported video, outro included. */
export const outputDuration = (input: ExportArgsInput): number =>
  totalOutputDuration(input.source, input.outro, input.trim, input.settings.outro?.mode);

/** Index of the exported frame shown at `time`; the end of the video gives its last frame. */
export function frameIndexAt(time: number, input: ExportArgsInput): number {
  const fps = pickOutputFps(input.source.fps);
  const last = Math.max(0, Math.floor(outputDuration(input) * fps + 1e-6) - 1);
  return Math.min(last, Math.max(0, Math.round(time * fps)));
}

/**
 * ffmpeg argv that saves single frames of the export as `<pattern>` PNG files, in one pass and
 * through the same filtergraph, so each picture is what `render` would encode. `indexes` must be
 * sorted and unique.
 */
export function buildFrameArgs(
  input: ExportArgsInput,
  indexes: readonly number[],
  options: { pattern: string; guides: boolean },
): string[] {
  const picked = indexes.map((n) => `eq(n,${n})`).join('+');
  const chain = [`select='${picked}'`, ...(options.guides ? [guides()] : [])].join(',');
  return [
    ...inputArgs(input),
    '-filter_complex',
    `${buildFilterComplex(input)};[v]${chain}[frames];[a]anullsink`,
    '-map',
    '[frames]',
    '-fps_mode',
    'passthrough',
    '-frames:v',
    String(indexes.length),
    options.pattern,
  ];
}
