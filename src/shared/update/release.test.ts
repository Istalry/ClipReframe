import { latestReleaseSchema, parseTestFeed, releaseFeedUrl, releasePageUrl } from './release';

describe('release addresses', () => {
  it('points at one release', () => {
    expect(releaseFeedUrl('0.3.0')).toBe(
      'https://github.com/Istalry/ClipReframe/releases/download/v0.3.0',
    );
    expect(releasePageUrl('0.3.0')).toBe(
      'https://github.com/Istalry/ClipReframe/releases/tag/v0.3.0',
    );
  });

  it('reads the GitHub answer and ignores the rest of it', () => {
    const release = { tag_name: 'v0.3.0', assets: [{ name: 'a.exe', size: 1, id: 5 }], id: 1 };
    expect(latestReleaseSchema.parse(release).assets).toEqual([{ name: 'a.exe', size: 1 }]);
    expect(latestReleaseSchema.safeParse({ message: 'Not Found' }).success).toBe(false);
  });

  it('accepts a test feed on this machine only', () => {
    expect(parseTestFeed(['app.exe', '--update-feed=http://127.0.0.1:8099/'])).toBe(
      'http://127.0.0.1:8099',
    );
    expect(parseTestFeed(['--update-feed=http://[::1]:80/a'])).toBe('http://[::1]/a');
    expect(parseTestFeed(['--update-feed=https://127.0.0.1'])).toBeNull();
    expect(parseTestFeed(['--update-feed=http://example.com'])).toBeNull();
    expect(parseTestFeed(['--update-feed=http://127.0.0.1.example.com'])).toBeNull();
    expect(parseTestFeed(['--update-feed=nonsense'])).toBeNull();
    expect(parseTestFeed(['app.exe'])).toBeNull();
  });
});
