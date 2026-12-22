# Security policy

## Scope

ClipReframe processes your videos on your PC. It never sends them, or any telemetry, over the
network. It goes online for one purpose: updates.

| When                                       | What is contacted                          | What for                       |
| ------------------------------------------ | ------------------------------------------ | ------------------------------ |
| At start, then once a day while it is open | `api.github.com`                           | Read the latest version number |
| When you click **Check now**               | `api.github.com`                           | Same                           |
| When you click to update                   | `github.com` and `*.githubusercontent.com` | Download the signed installer  |

These are plain `GET` requests. GitHub sees your IP address and your display language, as any website
does. The requests carry no account, no identifier of your installation and nothing about your files. **Updates → Check
automatically**, at the bottom of the left sidebar, turns the automatic check off.

At **build time**, `pnpm fetch-binaries` downloads ffmpeg, whisper.cpp and the speech model from
their official release pages. Those downloads are pinned to exact versions and verified against
SHA-256 digests recorded in `scripts/fetch-binaries.mjs`.

## How updates are protected

The release workflow signs `latest.yml` (version, file name and SHA-512 of the installer) with an
Ed25519 key that is not stored in the repository. The app holds the public key and, on every update:

1. verifies the signature of `latest.yml` before it downloads the installer;
2. refuses a release signed for another version;
3. compares the SHA-512 of the downloaded installer with the signed one, again just before it runs.

Someone who could replace the files of a release would still need that key. The signature does not
replace a Windows code-signing certificate: the first install, from a browser, is not covered by it.

The application processes untrusted media files with ffmpeg/ffprobe and whisper.cpp. A
vulnerability in those upstream projects can affect ClipReframe; we bump the pinned versions when
fixes are released.

## Supported versions

Only the latest release receives fixes.

## Reporting a vulnerability

Please **do not** open a public issue for security problems. Use GitHub's private vulnerability
reporting on this repository (**Security → Report a vulnerability**). Include the steps to
reproduce and, if relevant, a minimal media file that triggers the problem.

You will get an acknowledgement within a week. Once a fix is available it is released as a new
version and the advisory is published.
