import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { readSignedManifest, sha512Base64, UPDATE_PUBLIC_KEY } from './signature';

const manifest = Buffer.from('version: 0.3.0\npath: ClipReframe-0.3.0-setup.exe\nsha512: abc==\n');
const ours = generateKeyPairSync('ed25519');
const publicKey = ours.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');

/** What `scripts/sign-release.mjs` writes: base64 text. */
const signed = (data: Buffer, key: KeyObject): Buffer =>
  Buffer.from(`${sign(null, data, key).toString('base64')}\n`);

describe('readSignedManifest', () => {
  it('reads a manifest signed with the matching key', () => {
    const signature = signed(manifest, ours.privateKey);
    expect(readSignedManifest(manifest, signature, publicKey)).toMatchObject({
      version: '0.3.0',
      sha512: 'abc==',
    });
  });

  it.each([
    ['another key', signed(manifest, generateKeyPairSync('ed25519').privateKey)],
    ['a signature of other bytes', signed(Buffer.from('version: 9.9.9'), ours.privateKey)],
    ['an empty signature', Buffer.alloc(0)],
    ['garbage', Buffer.from('<html>Not Found</html>')],
  ])('refuses %s', (_name, signature) => {
    expect(() => readSignedManifest(manifest, signature, publicKey)).toThrow(/not signed/);
  });

  it('refuses a throwaway key with the shipped public key', () => {
    expect(UPDATE_PUBLIC_KEY).toHaveLength(60);
    expect(() => readSignedManifest(manifest, signed(manifest, ours.privateKey))).toThrow(
      /not signed/,
    );
  });

  it('refuses a signed but incomplete manifest', () => {
    const partial = Buffer.from('version: 0.3.0\n');
    expect(() => readSignedManifest(partial, signed(partial, ours.privateKey), publicKey)).toThrow(
      /incomplete/,
    );
  });
});

it('hashes a file the way latest.yml does', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'clipreframe-hash-'));
  try {
    const file = join(dir, 'setup é.exe');
    await writeFile(file, 'abc');
    expect(await sha512Base64(file)).toBe(
      '3a81oZNherrMQXNJriBBMRLm+k6JqX6iCp7u5ktV05ohkpkqJ0/BqDa6PCOj/uu9RU1EI2Q86A4qmslPpUyknw==',
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
