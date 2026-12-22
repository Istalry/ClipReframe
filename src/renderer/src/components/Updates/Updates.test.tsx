import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import { AppError } from '@shared/errors';
import type { VideoInfo } from '@shared/types';
import type { UpdateState } from '@shared/update/state';

import { useUpdateCheck } from '../../hooks/useUpdateCheck';
import { useJobStore } from '../../store/jobs';
import { useProjectStore } from '../../store/project';
import { useToastStore } from '../../store/toasts';
import { useUpdateStore } from '../../store/updates';

import { UpdateBanner } from './UpdateBanner';
import { UpdatePanel } from './UpdatePanel';

const invoke = vi.fn<(channel: string, request: unknown) => Promise<unknown>>();
let push: (state: UpdateState) => void = () => undefined;
vi.mock('../../api', () => ({
  invoke: (channel: string, request: unknown) => invoke(channel, request),
  subscribe: (_channel: string, listener: (state: UpdateState) => void) => {
    push = listener;
    return () => undefined;
  },
  getPathForFile: vi.fn(),
  newJobId: () => 'job',
}));

const available: UpdateState = {
  status: 'available',
  version: '0.3.0',
  downloadBytes: 575 * 1024 * 1024,
};
const info = { currentVersion: '0.2.0', canInstall: true, justUpdated: false };
const clip = { path: 'C:\\clip.mp4' } as VideoInfo;
const calls = (): string[] => invoke.mock.calls.map(([channel]) => channel);
/** The visible banner; the live region repeats its text for screen readers. */
const banner = () => within(screen.getByRole('region', { name: 'Update' }));
const button = (name: string): HTMLElement => screen.getByRole('button', { name });

beforeEach(() => {
  localStorage.clear();
  invoke.mockReset();
  invoke.mockResolvedValue(undefined);
  useToastStore.setState({ toasts: [] });
  useProjectStore.setState({ source: null, dirty: false, loadingSource: false });
  useJobStore.setState({ exportJob: null, transcribeJob: null });
  useUpdateStore.setState({
    info,
    update: { status: 'idle' },
    checking: false,
    autoCheck: true,
    dismissed: false,
    restartWhenReady: false,
  });
});

describe('UpdateBanner', () => {
  it('shows nothing while there is no update', () => {
    render(<UpdateBanner />);
    expect(screen.queryByRole('region', { name: 'Update' })).toBeNull();
  });

  it('downloads then restarts on one click when no work is open', async () => {
    useUpdateStore.setState({ update: available });
    useUpdateStore.getState().connect();
    render(<UpdateBanner />);
    expect(
      banner().getByText('You have 0.2.0. The download is at most 575 MB.'),
    ).toBeInTheDocument();
    fireEvent.click(button('Update and restart'));
    act(() => {
      push({ status: 'ready', version: '0.3.0' });
    });
    await waitFor(() => {
      expect(calls()).toContain('update:restart');
    });
  });

  it('never restarts by itself over a clip opened during the download', () => {
    useUpdateStore.setState({ update: available });
    useUpdateStore.getState().connect();
    render(<UpdateBanner />);
    fireEvent.click(button('Update and restart'));
    act(() => {
      useProjectStore.setState({ source: clip });
      push({ status: 'ready', version: '0.3.0' });
    });
    expect(calls()).not.toContain('update:restart');
    expect(banner().getByText(/Restarting closes the open clip/)).toBeInTheDocument();
    fireEvent.click(button('Restart and update'));
    expect(calls()).toContain('update:restart');
  });

  it('announces a download, not a restart, while a clip is open', () => {
    useProjectStore.setState({ source: clip });
    useUpdateStore.setState({ update: available });
    render(<UpdateBanner />);
    expect(button('Download update')).toBeInTheDocument();
  });

  it('blocks the restart while an export runs', () => {
    useJobStore.setState({
      exportJob: { jobId: 'e', outputPath: 'o.mp4', encoder: 'libx264', progress: null },
    });
    useUpdateStore.setState({ update: { status: 'ready', version: '0.3.0' } });
    render(<UpdateBanner />);
    expect(button('Restart and update')).toBeDisabled();
    expect(banner().getByText(/once the export or transcription has finished/)).toBeInTheDocument();
  });

  it('only offers the release page to a copy that cannot replace itself', () => {
    useUpdateStore.setState({ update: available, info: { ...info, canInstall: false } });
    render(<UpdateBanner />);
    expect(screen.queryByRole('button', { name: 'Update and restart' })).toBeNull();
    fireEvent.click(button('View release'));
    expect(calls()).toEqual(['update:openReleasePage']);
  });

  it('exposes the download as a real progress bar that can be cancelled', () => {
    useUpdateStore.setState({ update: { status: 'downloading', version: '0.3.0', percent: 42 } });
    render(<UpdateBanner />);
    const bar = screen.getByRole('progressbar', { name: 'Update progress' });
    expect(bar).toHaveAttribute('aria-valuenow', '42');
    expect(bar).toHaveAttribute('aria-valuetext', 'Step 1 of 2: downloading, 42%');
    fireEvent.click(button('Cancel'));
    expect(calls()).toEqual(['update:cancelDownload']);
  });

  it('keeps keyboard focus in the banner when a state replaces the buttons', () => {
    useUpdateStore.setState({ update: available });
    render(<UpdateBanner />);
    button('Update and restart').focus();
    act(() => {
      useUpdateStore.setState({ update: { status: 'downloading', version: '0.3.0', percent: 0 } });
    });
    expect(screen.getByRole('region', { name: 'Update' })).toHaveFocus();
  });

  it('names what a restart discards when no clip is open', () => {
    useProjectStore.setState({ dirty: true });
    useUpdateStore.setState({ update: { status: 'ready', version: '0.3.0' } });
    render(<UpdateBanner />);
    expect(banner().getByText(/changes you have not saved in a configuration/)).toBeInTheDocument();
  });

  it('gives the reason of a failure and lets the user try again', () => {
    useUpdateStore.setState({
      update: { status: 'failed', version: '0.3.0', reason: 'Not signed.' },
    });
    render(<UpdateBanner />);
    expect(screen.getByRole('status')).toHaveTextContent('Could not update to 0.3.0. Not signed.');
    fireEvent.click(button('Try again'));
    expect(calls()).toEqual(['update:download']);
  });
});

describe('UpdatePanel', () => {
  it('brings a postponed update back', () => {
    useUpdateStore.setState({ update: available });
    render(
      <>
        <UpdateBanner />
        <UpdatePanel />
      </>,
    );
    fireEvent.click(button('Later'));
    expect(screen.queryByRole('region', { name: 'Update' })).toBeNull();
    fireEvent.click(button('Show 0.3.0'));
    expect(screen.getByRole('region', { name: 'Update' })).toBeInTheDocument();
  });

  it('answers a manual check, whatever the result', async () => {
    render(<UpdatePanel />);
    invoke.mockResolvedValueOnce({ status: 'idle' });
    fireEvent.click(button('Check now'));
    await waitFor(() => {
      expect(useToastStore.getState().toasts[0]?.title).toBe('ClipReframe 0.2.0 is up to date');
    });
    invoke.mockRejectedValueOnce(new AppError('UPDATE_CHECK_FAILED', 'GitHub is away.'));
    fireEvent.click(button('Check now'));
    await waitFor(() => {
      expect(useToastStore.getState().toasts[1]).toMatchObject({
        kind: 'error',
        detail: 'GitHub is away.',
      });
    });
  });
});

describe('useUpdateCheck', () => {
  function Host(): null {
    useUpdateCheck();
    return null;
  }

  beforeEach(() => {
    invoke.mockImplementation((channel) =>
      Promise.resolve(
        channel === 'update:info' ? { ...info, state: { status: 'idle' } } : { status: 'idle' },
      ),
    );
  });

  it('checks at start', async () => {
    render(<Host />);
    await waitFor(() => {
      expect(calls()).toEqual(['update:info', 'update:check']);
    });
  });

  it('contacts nobody once the setting is off', async () => {
    render(<UpdatePanel />);
    fireEvent.click(screen.getByRole('switch', { name: 'Check for updates automatically' }));
    expect(localStorage.getItem('clipreframe.autoCheckUpdates')).toBe('off');
    render(<Host />);
    await waitFor(() => {
      expect(useUpdateStore.getState().info).toEqual(info);
    });
    expect(calls()).toEqual(['update:info']);
  });

  it('confirms a finished update once', async () => {
    useUpdateStore.setState({ info: null });
    invoke.mockResolvedValue({ ...info, justUpdated: true, state: { status: 'idle' } });
    render(<Host />);
    await waitFor(() => {
      expect(useToastStore.getState().toasts[0]?.title).toBe('ClipReframe was updated to 0.2.0');
    });
  });
});
