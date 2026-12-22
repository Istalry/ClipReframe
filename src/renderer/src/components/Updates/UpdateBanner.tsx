import { AlertTriangle, CircleArrowUp } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';

import type { UpdateState } from '@shared/update/state';

import { formatMegabytes } from '../../lib/format';
import { useJobStore } from '../../store/jobs';
import { useProjectStore } from '../../store/project';
import { useHasUnsavedWork, useUpdateStore } from '../../store/updates';
import { Button } from '../ui/Button';

import { UpdateProgress } from './UpdateProgress';

/** One line per state; also what screen readers hear, so it carries no percentage. */
function headline(update: UpdateState): string {
  switch (update.status) {
    case 'idle':
      return '';
    case 'available':
      return `ClipReframe ${update.version} is available`;
    case 'downloading':
      return `Updating to ${update.version}`;
    case 'ready':
      return `ClipReframe ${update.version} is ready to install`;
    case 'installing':
      return `Installing ClipReframe ${update.version}`;
    case 'failed':
      return `Could not update to ${update.version}`;
  }
}

/** What the current state means for the user's work; null when the headline says it all. */
function useDetail(update: UpdateState): string | null {
  const info = useUpdateStore((s) => s.info);
  const unsaved = useHasUnsavedWork();
  const clipOpen = useProjectStore((s) => s.source !== null);
  const jobRunning = useJobStore((s) => s.exportJob !== null || s.transcribeJob !== null);

  switch (update.status) {
    case 'available': {
      const current = `You have ${info?.currentVersion ?? 'an older version'}.`;
      if (!info?.canInstall) {
        return `${current} This copy cannot update itself: download the new version from its release page.`;
      }
      const size = update.downloadBytes
        ? ` The download is at most ${formatMegabytes(update.downloadBytes)}.`
        : '';
      return `${current}${size}${unsaved ? ' You can keep working while it downloads.' : ''}`;
    }
    case 'ready':
      if (jobRunning) {
        return 'You can restart once the export or transcription has finished.';
      }
      if (clipOpen) {
        return 'Restarting closes the open clip. Its subtitles and cuts, and any unsaved framing, will be lost.';
      }
      return unsaved
        ? 'Restarting discards the changes you have not saved in a configuration.'
        : 'ClipReframe closes for about a minute, then opens again.';
    case 'failed':
      return update.reason;
    case 'idle':
    case 'downloading':
    case 'installing':
      return null;
  }
}

function ReleasePageButton({ primary = false }: { primary?: boolean }): ReactNode {
  const openReleasePage = useUpdateStore((s) => s.openReleasePage);
  return (
    <Button
      size="sm"
      variant={primary ? 'primary' : 'secondary'}
      onClick={() => {
        void openReleasePage();
      }}
    >
      View release
    </Button>
  );
}

function LaterButton(): ReactNode {
  const dismiss = useUpdateStore((s) => s.dismiss);
  return (
    <Button size="sm" variant="ghost" onClick={dismiss}>
      Later
    </Button>
  );
}

function Actions({ update }: { update: UpdateState }): ReactNode {
  const canInstall = useUpdateStore((s) => s.info?.canInstall ?? false);
  const download = useUpdateStore((s) => s.download);
  const cancelDownload = useUpdateStore((s) => s.cancelDownload);
  const restart = useUpdateStore((s) => s.restart);
  const unsaved = useHasUnsavedWork();
  const jobRunning = useJobStore((s) => s.exportJob !== null || s.transcribeJob !== null);

  switch (update.status) {
    case 'available':
    case 'failed':
      if (!canInstall) {
        return (
          <>
            <LaterButton />
            <ReleasePageButton primary />
          </>
        );
      }
      return (
        <>
          <ReleasePageButton />
          <LaterButton />
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              void download();
            }}
          >
            {update.status === 'failed'
              ? 'Try again'
              : unsaved
                ? 'Download update'
                : 'Update and restart'}
          </Button>
        </>
      );
    case 'downloading':
      return (
        <Button
          size="sm"
          onClick={() => {
            void cancelDownload();
          }}
        >
          Cancel
        </Button>
      );
    case 'ready':
      return (
        <>
          <LaterButton />
          <Button
            size="sm"
            variant="primary"
            disabled={jobRunning}
            onClick={() => {
              void restart();
            }}
          >
            Restart and update
          </Button>
        </>
      );
    case 'idle':
    case 'installing':
      return null;
  }
}

/** Strip under the header that offers a new version and follows it until the app restarts. */
export function UpdateBanner(): ReactNode {
  const update = useUpdateStore((s) => s.update);
  const dismissed = useUpdateStore((s) => s.dismissed);
  const detail = useDetail(update);
  const visible = update.status !== 'idle' && !dismissed;
  const failed = update.status === 'failed';

  // Each state replaces the buttons. Keep a keyboard user in the banner when theirs disappears.
  const section = useRef<HTMLElement>(null);
  const hadFocus = useRef(false);
  useEffect(() => {
    if (hadFocus.current && document.activeElement === document.body) {
      section.current?.focus();
    }
  }, [update.status]);

  return (
    <>
      {/* Always mounted: a live region added together with its text is not announced. */}
      <p role="status" className="sr-only">
        {visible && `${headline(update)}. ${detail ?? ''}`}
      </p>
      {visible && (
        <section
          ref={section}
          tabIndex={-1}
          aria-label="Update"
          onFocus={() => {
            hadFocus.current = true;
          }}
          onBlur={() => {
            hadFocus.current = false;
          }}
          className={`border-border flex min-h-11 items-center gap-3 border-b px-4 py-2 text-xs outline-none ${failed ? 'bg-danger/10' : 'bg-accent/10'}`}
        >
          {failed ? (
            <AlertTriangle size={16} className="text-danger shrink-0" aria-hidden />
          ) : (
            <CircleArrowUp size={16} className="text-accent-hover shrink-0" aria-hidden />
          )}
          <div className="min-w-0 flex-1">
            <span className="text-sm font-medium">{headline(update)}</span>
            {detail && <span className="text-text/80 ml-2">{detail}</span>}
            <UpdateProgress update={update} />
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Actions update={update} />
          </div>
        </section>
      )}
    </>
  );
}
