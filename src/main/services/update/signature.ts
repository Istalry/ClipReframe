import { createHash, createPublicKey, verify } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';

import { AppError } from '@shared/errors';
import { parseManifest, type UpdateManifest } from '@shared/update/manifest';

/**
 * Ed25519 public key (SPKI, base64) of the ClipReframe releases. The private half signs
 * `latest.yml` in the release workflow (`scripts/sign-release.mjs`, which also reads this line).
 * Installed copies refuse everything the matching key did not sign, so it can only be replaced by
 * a release signed with the old key.
 */
export const UPDATE_PUBLIC_KEY = 'MCowBQYDK2VwAyEAuew91ssSLGvQQDSyysmqOs8meYPW/JnJHjoygtdRwxs=';

/**
 * Check the signature of `latest.yml` before reading a single value from it. Throws UPDATE_FAILED
 * when the release was not signed with ClipReframe's key.
 */
export function readSignedManifest(
  manifest: Buffer,
  signature: Buffer,
  publicKey: string = UPDATE_PUBLIC_KEY,
): UpdateManifest {
  const key = createPublicKey({
    key: Buffer.from(publicKey, 'base64'),
    format: 'der',
    type: 'spki',
  });
  const signatureBytes = Buffer.from(signature.toString('utf8').trim(), 'base64');
  if (!verify(null, manifest, key, signatureBytes)) {
    throw new AppError(
      'UPDATE_FAILED',
      "The release is not signed with ClipReframe's key, so it was not installed.",
    );
  }
  const parsed = parseManifest(manifest.toString('utf8'));
  if (!parsed) {
    throw new AppError('UPDATE_FAILED', "The release's update file is incomplete.");
  }
  return parsed;
}

export async function sha512Base64(path: string): Promise<string> {
  const hash = createHash('sha512');
  await pipeline(createReadStream(path), hash);
  return hash.digest('base64');
}
