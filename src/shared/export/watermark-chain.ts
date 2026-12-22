import { MOVE_INTERVAL, type WatermarkPlacement } from '../watermark/placement';

export interface WatermarkInput {
  /** PNG file name relative to ffmpeg's cwd, like the subtitles file. */
  file: string;
  placement: WatermarkPlacement;
}

/** `overlay`'s `y`: a constant, or nested `if`s that step through the stops. */
export function watermarkTopExpression({ tops }: WatermarkPlacement): string {
  const [first = 0, ...others] = tops;
  if (others.length === 0) {
    return String(first);
  }
  const stops = [first, ...others];
  const cycle = `mod(t,${stops.length * MOVE_INTERVAL})`;
  const last = String(stops.at(-1));
  return stops
    .slice(0, -1)
    .reduceRight(
      (rest, top, i) => `if(lt(${cycle},${(i + 1) * MOVE_INTERVAL}),${top},${rest})`,
      last,
    );
}

/** Composite the still image over `[clip]` for its whole length, into `[base]`. */
export const watermarkChain = (inputIndex: number, placement: WatermarkPlacement): string =>
  `[clip][${inputIndex}:v]overlay=x=${placement.x}:y='${watermarkTopExpression(placement)}':eof_action=repeat[base]`;
