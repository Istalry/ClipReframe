import { fetchLatestRelease, fetchSignedManifest } from './feed';

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
vi.mock('electron', () => ({
  net: { fetch: (url: string, init: RequestInit) => fetchMock(url, init) },
}));

beforeEach(() => {
  fetchMock.mockReset();
});

const release = {
  tag_name: 'v0.3.0',
  assets: [
    { name: 'ClipReframe-0.3.0-portable.exe', size: 5 },
    { name: 'ClipReframe-0.3.0-setup.exe', size: 7 },
  ],
};

describe('fetchLatestRelease', () => {
  it('asks GitHub, without naming the app version', async () => {
    fetchMock.mockResolvedValue(Response.json(release));
    expect(await fetchLatestRelease(null)).toEqual({ version: '0.3.0', downloadBytes: 7 });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.github.com/repos/Istalry/ClipReframe/releases/latest');
    expect(init.headers).toEqual({ 'User-Agent': 'ClipReframe' });
  });

  it('reads the test feed instead when there is one', async () => {
    fetchMock.mockResolvedValue(new Response('version: 0.3.1\npath: a.exe\nsha512: x\n'));
    expect(await fetchLatestRelease('http://127.0.0.1:1')).toEqual({
      version: '0.3.1',
      downloadBytes: null,
    });
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://127.0.0.1:1/latest.yml');
  });

  it.each([
    ['no network', () => Promise.reject(new Error('net::ERR_INTERNET_DISCONNECTED')), /reached/],
    ['a rate limit', () => Promise.resolve(new Response('', { status: 403 })), /error 403/],
    ['an unknown answer', () => Promise.resolve(Response.json({})), /unexpected/],
    ['a page that is not JSON', () => Promise.resolve(new Response('<html>')), /unexpected/],
  ])('fails clearly on %s', async (_name, answer, message) => {
    fetchMock.mockImplementation(answer);
    await expect(fetchLatestRelease(null)).rejects.toMatchObject({
      code: 'UPDATE_CHECK_FAILED',
      message: expect.stringMatching(message),
    });
  });
});

describe('fetchSignedManifest', () => {
  it('fetches the manifest and its signature from the same release', async () => {
    fetchMock.mockImplementation((url) => Promise.resolve(new Response(url)));
    const { signal } = new AbortController();
    const files = await fetchSignedManifest('https://host/v1', signal);
    expect(files.manifest.toString()).toBe('https://host/v1/latest.yml');
    expect(files.signature.toString()).toBe('https://host/v1/latest.yml.sig');
  });

  it('reports a missing signature and a cancellation', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(new Response('', { status: 404 })));
    await expect(
      fetchSignedManifest('https://host/v1', new AbortController().signal),
    ).rejects.toThrow(/no update files/);
    fetchMock.mockRejectedValue(new Error('aborted'));
    await expect(fetchSignedManifest('https://host/v1', AbortSignal.abort())).rejects.toMatchObject(
      { code: 'UPDATE_CANCELLED' },
    );
  });
});
