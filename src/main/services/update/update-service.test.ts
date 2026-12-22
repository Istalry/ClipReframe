import { AppError } from '@shared/errors';
import type { UpdateState } from '@shared/update/state';

import { UpdateService, type UpdateServiceDeps } from './update-service';

const SIGNED = { version: '0.3.0', sha512: 'good' };

/** A service whose every dependency succeeds; tests override the one they break. */
function setup(overrides: Partial<UpdateServiceDeps> = {}) {
  const states: UpdateState[] = [];
  const deps = {
    currentVersion: '0.2.0',
    canInstall: true,
    testFeed: null,
    backend: {
      download: vi.fn<UpdateServiceDeps['backend']['download']>((_feed, _version, onProgress) => {
        onProgress(41.9);
        onProgress(41.95);
        return Promise.resolve('C:\\pending\\setup.exe');
      }),
    },
    fetchLatestRelease: vi.fn(() => Promise.resolve({ version: '0.3.0', downloadBytes: 10 })),
    fetchSignedManifest: vi.fn(() =>
      Promise.resolve({ manifest: Buffer.from('m'), signature: Buffer.from('s') }),
    ),
    readSignedManifest: vi.fn(() => SIGNED),
    hashFile: vi.fn(() => Promise.resolve('good')),
    hasUserJob: vi.fn(() => false),
    hasOtherInstance: vi.fn(() => Promise.resolve(false)),
    startInstallerAfterExit: vi.fn(),
    onStateChange: (state: UpdateState) => {
      states.push(state);
    },
    quit: vi.fn(),
    ...overrides,
  };
  return { service: new UpdateService(deps), deps, states };
}

async function ready(overrides: Partial<UpdateServiceDeps> = {}) {
  const context = setup(overrides);
  await context.service.check();
  await context.service.download();
  return context;
}

describe('check', () => {
  it('finds a newer release without downloading it', async () => {
    const { service, deps } = setup();
    expect(await service.check()).toEqual({
      status: 'available',
      version: '0.3.0',
      downloadBytes: 10,
    });
    expect(deps.backend.download).not.toHaveBeenCalled();
  });

  it('stays idle on the same version', async () => {
    const { service } = setup({ currentVersion: '0.3.0' });
    expect(await service.check()).toEqual({ status: 'idle' });
  });

  it('rejects when the check fails, and can be tried again', async () => {
    const fetchLatestRelease = vi
      .fn<UpdateServiceDeps['fetchLatestRelease']>()
      .mockRejectedValueOnce(new AppError('UPDATE_CHECK_FAILED', 'offline'))
      .mockResolvedValue({ version: '0.3.0', downloadBytes: null });
    const { service } = setup({ fetchLatestRelease });
    await expect(service.check()).rejects.toMatchObject({ code: 'UPDATE_CHECK_FAILED' });
    expect((await service.check()).status).toBe('available');
  });

  it('shares one request between simultaneous checks', async () => {
    const { service, deps } = setup();
    await Promise.all([service.check(), service.check()]);
    expect(deps.fetchLatestRelease).toHaveBeenCalledTimes(1);
  });

  it('keeps a finished download', async () => {
    const { service } = await ready();
    expect((await service.check()).status).toBe('ready');
  });
});

describe('download', () => {
  it('verifies the signature, downloads that release, then checks the hash', async () => {
    const { deps, states } = await ready();
    const download = vi.mocked(deps.backend.download);
    expect(vi.mocked(deps.fetchSignedManifest)).toHaveBeenCalledBefore(download);
    expect(download.mock.calls[0]?.[0]).toMatch(/\/releases\/download\/v0\.3\.0$/);
    expect(states.map((s) => (s.status === 'downloading' ? s.percent : s.status))).toEqual([
      'available',
      0,
      41,
      'ready',
    ]);
  });

  it('downloads nothing from a release that is not signed', async () => {
    const { service, deps } = await ready({
      readSignedManifest: () => {
        throw new AppError('UPDATE_FAILED', 'not signed');
      },
    });
    expect(service.state).toEqual({ status: 'failed', version: '0.3.0', reason: 'not signed' });
    expect(deps.backend.download).not.toHaveBeenCalled();
  });

  it('refuses a signed release of another version', async () => {
    const { service, deps } = await ready({
      readSignedManifest: () => ({ version: '0.1.0', sha512: 'good' }),
    });
    expect(service.state.status).toBe('failed');
    expect(deps.backend.download).not.toHaveBeenCalled();
  });

  it('refuses a file that is not the signed one', async () => {
    const { service } = await ready({ hashFile: () => Promise.resolve('evil') });
    expect(service.state).toMatchObject({ status: 'failed', reason: /does not match/ });
    await expect(service.restart()).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('explains a technical failure in plain words, then lets the user try again', async () => {
    const download = vi
      .fn<UpdateServiceDeps['backend']['download']>()
      .mockRejectedValueOnce(new Error('ENOSPC'))
      .mockResolvedValue('C:\\setup.exe');
    const { service } = await ready({ backend: { download } });
    expect(service.state).toMatchObject({ status: 'failed', reason: /free disk space/ });
    await service.download();
    expect(service.state.status).toBe('ready');
  });

  it('returns to the offer when cancelled, and ignores a second click', async () => {
    const { service } = setup({
      backend: {
        download: (_feed, _version, _onProgress, signal) =>
          new Promise((_resolve, reject) => {
            signal.addEventListener('abort', () => {
              reject(new Error('cancelled'));
            });
          }),
      },
    });
    await service.check();
    const running = service.download();
    await service.download();
    await vi.waitFor(() => {
      expect(service.state.status).toBe('downloading');
    });
    service.cancelDownload();
    await running;
    expect(service.state).toEqual({ status: 'available', version: '0.3.0', downloadBytes: 10 });
  });

  it('is refused for the portable build and before any check', async () => {
    const portable = setup({ canInstall: false });
    await portable.service.check();
    await expect(portable.service.download()).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(setup().service.download()).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  });
});

describe('restart', () => {
  it('quits, and starts the installer only at the end of the shutdown', async () => {
    const { service, deps } = await ready();
    expect(service.installPending).toBe(false);
    service.startInstaller();
    await service.restart();
    expect(deps.quit).toHaveBeenCalledTimes(1);
    expect(service.installPending).toBe(true);
    expect(deps.startInstallerAfterExit).not.toHaveBeenCalled();
    service.startInstaller();
    expect(deps.startInstallerAfterExit).toHaveBeenCalledWith('C:\\pending\\setup.exe', '0.3.0');
  });

  it.each([
    ['an export is running', { hasUserJob: () => true }],
    ['another window is open', { hasOtherInstance: () => Promise.resolve(true) }],
    [
      'an export starts during the last checks',
      { hasUserJob: vi.fn().mockReturnValueOnce(false).mockReturnValue(true) },
    ],
  ])('waits while %s', async (_name, overrides) => {
    const { service, deps } = await ready(overrides);
    await expect(service.restart()).rejects.toMatchObject({ code: 'UPDATE_BUSY' });
    expect(service.state.status).toBe('ready');
    expect(deps.quit).not.toHaveBeenCalled();
  });

  it('refuses an installer changed since the download', async () => {
    const hashFile = vi.fn().mockResolvedValueOnce('good').mockResolvedValue('evil');
    const { service, deps } = await ready({ hashFile });
    await service.restart();
    expect(service.state.status).toBe('failed');
    expect(deps.quit).not.toHaveBeenCalled();
  });
});
