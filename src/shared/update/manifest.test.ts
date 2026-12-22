import { parseManifest } from './manifest';

describe('parseManifest', () => {
  const text = [
    'version: 0.3.0',
    'files:',
    '  - url: ClipReframe-0.3.0-setup.exe',
    '    sha512: nested==',
    '    size: 1234',
    'path: ClipReframe-0.3.0-setup.exe',
    'sha512: top==',
    "releaseDate: '2026-12-22T00:00:00.000Z'",
  ];

  it('reads the top-level keys, with either line ending', () => {
    const expected = {
      version: '0.3.0',
      file: 'ClipReframe-0.3.0-setup.exe',
      sha512: 'top==',
      size: 1234,
    };
    expect(parseManifest(text.join('\n'))).toEqual(expected);
    expect(parseManifest(text.join('\r\n'))).toEqual(expected);
  });

  it('unquotes values and tolerates a missing size', () => {
    expect(parseManifest("version: '1.0.0'\npath: a.exe\nsha512: x\n")).toEqual({
      version: '1.0.0',
      file: 'a.exe',
      sha512: 'x',
      size: null,
    });
  });

  it('never falls back to a nested hash', () => {
    expect(parseManifest(text.filter((l) => l !== 'sha512: top==').join('\n'))).toBeNull();
    expect(parseManifest('')).toBeNull();
  });
});
