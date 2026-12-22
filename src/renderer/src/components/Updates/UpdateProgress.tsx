import type { ReactNode } from 'react';

import type { UpdateState } from '@shared/update/state';

/** The two steps behind "Update and restart". Renders nothing in the other states. */
export function UpdateProgress({ update }: { update: UpdateState }): ReactNode {
  if (update.status !== 'downloading' && update.status !== 'installing') {
    return null;
  }
  const downloading = update.status === 'downloading';
  const step = downloading ? 'Step 1 of 2' : 'Step 2 of 2';
  const text = downloading
    ? `Downloading · ${update.percent}%`
    : 'Installing · ClipReframe closes for about a minute, then opens again';

  return (
    <div className="mt-1 flex items-center gap-3">
      <div
        role="progressbar"
        aria-label="Update progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={downloading ? update.percent : undefined}
        aria-valuetext={
          downloading ? `${step}: downloading, ${update.percent}%` : `${step}: ${text}`
        }
        className="bg-border h-1.5 max-w-md flex-1 overflow-hidden rounded"
      >
        <div
          className={`bg-accent h-full ${downloading ? 'transition-all' : 'animate-pulse motion-reduce:animate-none'}`}
          style={{ width: downloading ? `${update.percent}%` : '100%' }}
        />
      </div>
      <span className="text-text/80 tabular-nums">
        {step} · {text}
      </span>
    </div>
  );
}
