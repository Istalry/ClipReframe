/** What ClipReframe needs from electron-builder's `latest.yml`. */
export interface UpdateManifest {
  version: string;
  /** Installer file name, relative to the release folder. */
  file: string;
  /** Base64 SHA-512 of the installer. */
  sha512: string;
  /** Installer size in bytes, when the manifest gives it. */
  size: number | null;
}

/** Only keys at column 0: the nested `files:` entries repeat `sha512` and are not what we trust. */
function topLevelValue(text: string, key: string): string | null {
  const match = new RegExp(`^${key}:[ \\t]*(.+?)[ \\t]*\\r?$`, 'm').exec(text);
  return match?.[1]?.replace(/^(['"])(.*)\1$/, '$2') ?? null;
}

/** Null when a required key is missing. */
export function parseManifest(text: string): UpdateManifest | null {
  const version = topLevelValue(text, 'version');
  const file = topLevelValue(text, 'path');
  const sha512 = topLevelValue(text, 'sha512');
  if (!version || !file || !sha512) {
    return null;
  }
  const size = /^[ \t]+size:[ \t]*(\d+)/m.exec(text)?.[1];
  return { version, file, sha512, size: size ? Number(size) : null };
}
