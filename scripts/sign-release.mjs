// Check the packaged release, then sign `latest.yml` with the Ed25519 key that installed copies
// trust. Fails the release rather than publishing an update nobody could install.
//
//   UPDATE_SIGNING_KEY="$(cat key.pem)" node scripts/sign-release.mjs [folder]    (default: release)
import { createHash, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

/** GitHub refuses release assets of 2 GiB and more. */
const MAX_ASSET_BYTES = 2 * 1024 ** 3;

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const folder = resolve(process.argv[2] ?? join(root, 'release'));

function fail(message) {
  console.error(`[sign] ${message}`);
  process.exit(1);
}

const topLevel = (text, key) => new RegExp(`^${key}:\\s*['"]?([^'"\\r\\n]+)`, 'm').exec(text)?.[1];

const manifestPath = join(folder, 'latest.yml');
if (!existsSync(manifestPath)) {
  fail('latest.yml is missing: did the nsis target and the publish block run?');
}
if (!existsSync(join(folder, 'win-unpacked', 'resources', 'app-update.yml'))) {
  fail('app-update.yml is missing from the packaged app');
}

const manifest = readFileSync(manifestPath);
const text = manifest.toString('utf8');
const version = topLevel(text, 'version');
const installer = topLevel(text, 'path');
if (!installer?.endsWith('-setup.exe') || !existsSync(join(folder, installer))) {
  fail(`latest.yml names "${installer}", which is not an installer of this build`);
}

for (const name of [installer, installer.replace(/-setup\.exe$/, '-portable.exe')]) {
  const path = join(folder, name);
  if (!existsSync(path)) {
    fail(`${name} is missing`);
  }
  const { size } = statSync(path);
  if (size >= MAX_ASSET_BYTES) {
    fail(`${name} is over GitHub's 2 GiB limit`);
  }
  console.log(`[sign] ${name}: ${Math.round(size / 1024 ** 2)} MiB`);
}

// Without it, the next update would download the whole installer.
if (!existsSync(join(folder, `${installer}.blockmap`))) {
  fail(`${installer}.blockmap is missing`);
}

const hash = createHash('sha512');
await pipeline(createReadStream(join(folder, installer)), hash);
if (hash.digest('base64') !== topLevel(text, 'sha512')) {
  fail(`the SHA-512 in latest.yml is not the one of ${installer}`);
}

if (!process.env.UPDATE_SIGNING_KEY) {
  fail('UPDATE_SIGNING_KEY is not set');
}
const signature = sign(null, manifest, createPrivateKey(process.env.UPDATE_SIGNING_KEY));

// Verify with the key the app ships, so a wrong secret stops here and not on every user's PC.
const source = readFileSync(join(root, 'src/main/services/update/signature.ts'), 'utf8');
const publicKey = /UPDATE_PUBLIC_KEY =\s*'([^']+)'/.exec(source)?.[1];
if (!publicKey) {
  fail('UPDATE_PUBLIC_KEY was not found in the source');
}
const key = createPublicKey({ key: Buffer.from(publicKey, 'base64'), format: 'der', type: 'spki' });
if (!verify(null, manifest, key, signature)) {
  fail('UPDATE_SIGNING_KEY does not match the public key in the app');
}

writeFileSync(`${manifestPath}.sig`, `${signature.toString('base64')}\n`);
console.log(`[sign] latest.yml signed for ${version}`);
