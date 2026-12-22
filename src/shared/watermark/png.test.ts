import { readPngSize } from './png';

/** Header of a 640×200 PNG. */
const header = [
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 2,
  0x80, 0, 0, 0, 200,
];

describe('readPngSize', () => {
  it('reads the size from the header', () => {
    expect(readPngSize(new Uint8Array(header))).toEqual({ width: 640, height: 200 });
  });

  it('reads a view that does not start at the beginning of its buffer', () => {
    const padded = new Uint8Array([1, 2, 3, ...header]);
    expect(readPngSize(padded.subarray(3))).toEqual({ width: 640, height: 200 });
  });

  it('refuses anything else', () => {
    expect(readPngSize(new Uint8Array())).toBeNull();
    expect(readPngSize(new Uint8Array(header.slice(0, 20)))).toBeNull();
    expect(readPngSize(new Uint8Array([0xff, ...header.slice(1)]))).toBeNull();
    expect(readPngSize(new Uint8Array(header.map((b, i) => (i === 12 ? 0 : b))))).toBeNull();
  });
});
