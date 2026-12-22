import { isNewerVersion, parseVersion } from './version';

describe('versions', () => {
  it('parses plain and tagged versions only', () => {
    expect(parseVersion('1.2.3')).toEqual([1, 2, 3]);
    expect(parseVersion('v10.0.1')).toEqual([10, 0, 1]);
    expect(parseVersion('1.2')).toBeNull();
    expect(parseVersion('1.2.3-beta.1')).toBeNull();
  });

  it('compares numerically, not alphabetically', () => {
    expect(isNewerVersion('0.10.0', '0.9.9')).toBe(true);
    expect(isNewerVersion('v1.0.0', '0.9.9')).toBe(true);
    expect(isNewerVersion('0.2.1', '0.2.0')).toBe(true);
    expect(isNewerVersion('0.2.0', '0.2.0')).toBe(false);
    expect(isNewerVersion('0.1.9', '0.2.0')).toBe(false);
    expect(isNewerVersion('nightly', '0.2.0')).toBe(false);
  });
});
