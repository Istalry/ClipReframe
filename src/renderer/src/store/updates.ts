import { create } from 'zustand';

import { AppError } from '@shared/errors';
import type { UpdateInfo, UpdateState } from '@shared/update/state';

import { invoke, subscribe } from '../api';

import { useJobStore } from './jobs';
import { useProjectStore } from './project';
import { toastError, useToastStore } from './toasts';

const AUTO_CHECK_KEY = 'clipreframe.autoCheckUpdates';

function readAutoCheck(): boolean {
  try {
    return localStorage.getItem(AUTO_CHECK_KEY) !== 'off';
  } catch {
    return true;
  }
}

function writeAutoCheck(value: boolean): void {
  try {
    localStorage.setItem(AUTO_CHECK_KEY, value ? 'on' : 'off');
  } catch {
    /* storage unavailable — the preference just does not stick */
  }
}

/** Nothing about the open clip is stored on disk, so a restart loses it. */
function hasUnsavedWork(): boolean {
  const { source, loadingSource, dirty } = useProjectStore.getState();
  const { exportJob, transcribeJob } = useJobStore.getState();
  return source !== null || loadingSource || dirty || exportJob !== null || transcribeJob !== null;
}

export interface UpdatesState {
  /** Null until the main process answered. */
  info: Omit<UpdateInfo, 'state'> | null;
  update: UpdateState;
  checking: boolean;
  autoCheck: boolean;
  /** "Later" was clicked: the banner stays hidden until the next start or a manual check. */
  dismissed: boolean;
  /** The user asked for a restart when there was nothing to lose. */
  restartWhenReady: boolean;

  /** Read the current state and follow it. Returns the unsubscribe function. */
  connect: () => () => void;
  check: (options: { manual: boolean }) => Promise<void>;
  download: () => Promise<void>;
  cancelDownload: () => Promise<void>;
  restart: () => Promise<void>;
  openReleasePage: () => Promise<void>;
  dismiss: () => void;
  reveal: () => void;
  setAutoCheck: (value: boolean) => void;
}

export const useUpdateStore = create<UpdatesState>((set, get) => {
  const onState = (update: UpdateState): void => {
    set({ update });
    // Work may have started during the download; then the banner asks instead.
    if (update.status === 'ready' && get().restartWhenReady && !hasUnsavedWork()) {
      void get().restart();
    }
  };

  return {
    info: null,
    update: { status: 'idle' },
    checking: false,
    autoCheck: readAutoCheck(),
    dismissed: false,
    restartWhenReady: false,

    connect: () => {
      const unsubscribe = subscribe('update:state', onState);
      invoke('update:info', undefined)
        .then(({ state, ...info }) => {
          const firstAnswer = get().info === null;
          set({ info, update: state });
          if (info.justUpdated && firstAnswer) {
            useToastStore
              .getState()
              .push('success', `ClipReframe was updated to ${info.currentVersion}`);
          }
        })
        .catch((err: unknown) => {
          toastError(err, 'Could not read the update status');
        });
      return unsubscribe;
    },

    check: async ({ manual }) => {
      if (get().checking) {
        return;
      }
      set({ checking: true });
      try {
        const update = await invoke('update:check', undefined);
        set({ update });
        if (manual) {
          set({ dismissed: false });
          if (update.status === 'idle') {
            const version = get().info?.currentVersion ?? '';
            useToastStore.getState().push('success', `ClipReframe ${version} is up to date`);
          }
        }
      } catch (err) {
        // Nobody asked for the automatic check, and main has logged why it failed.
        if (manual) {
          const reason = err instanceof AppError ? err.message : String(err);
          useToastStore.getState().push('error', 'Could not check for updates', reason);
        }
      } finally {
        set({ checking: false });
      }
    },

    download: async () => {
      set({ restartWhenReady: !hasUnsavedWork(), dismissed: false });
      try {
        await invoke('update:download', undefined);
      } catch (err) {
        toastError(err);
      }
    },

    cancelDownload: () => invoke('update:cancelDownload', undefined),

    restart: async () => {
      set({ restartWhenReady: false });
      try {
        await invoke('update:restart', undefined);
      } catch (err) {
        toastError(err);
      }
    },

    openReleasePage: async () => {
      try {
        await invoke('update:openReleasePage', undefined);
      } catch (err) {
        toastError(err, 'Could not open the release page');
      }
    },

    dismiss: () => {
      set({ dismissed: true });
    },

    reveal: () => {
      set({ dismissed: false });
    },

    setAutoCheck: (autoCheck) => {
      writeAutoCheck(autoCheck);
      set({ autoCheck });
    },
  };
});

/** Reactive counterpart of the check made when a download ends. */
export function useHasUnsavedWork(): boolean {
  const project = useProjectStore((s) => s.source !== null || s.loadingSource || s.dirty);
  const job = useJobStore((s) => s.exportJob !== null || s.transcribeJob !== null);
  return project || job;
}
