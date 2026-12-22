# ClipReframe

[![CI](https://github.com/Istalry/ClipReframe/actions/workflows/ci.yml/badge.svg)](https://github.com/Istalry/ClipReframe/actions/workflows/ci.yml)
[![Latest release](https://img.shields.io/github/v/release/Istalry/ClipReframe?display_name=tag)](https://github.com/Istalry/ClipReframe/releases/latest)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)

Turn a 16:9 gameplay + webcam clip into a 1080×1920 vertical video for TikTok and YouTube Shorts.
Everything runs on your PC: your videos never leave it. The app only goes online to look for
[updates](#updates), and you can turn that off.

See **[HOW-TO-USE.md](HOW-TO-USE.md)** for the user guide (**[version française](HOW-TO-USE.fr.md)**).

![ClipReframe main window](docs/screenshot.png)

- Drag & drop a clip anywhere on the window, position the **webcam** and **gameplay** rectangles, watch the live 9:16 preview.
- Trim: set in/out points at the playhead (`I` / `O`); the preview loops inside the range and only that part is exported.
- Two layouts: **Split** (webcam on top, gameplay below, adjustable ratio) and **Fill** (one 9:16 crop), each with
  its own gameplay rectangle.
- Cut detection (ffmpeg `scdet`, three sensitivities): split the clip into segments — add or remove cuts by hand — and
  give each one its own layout.
- Save configurations, mark one as default (auto-applied on every new clip), delete the ones you no longer use.
- Optional subtitles: offline speech-to-text (whisper.cpp `small` model, language auto-detected or fixed), automatic clean-up
  of Whisper hallucinations, editable cues, fully styled (font, size, colours, outline, box, position), current-word
  highlight (box / text colour / outline colour, adjustable box padding) and burned in.
- Multi-track recordings (OBS mic / Discord / game): pick which tracks feed the subtitles and which are mixed into the export.
- Optional watermark: your YouTube and / or Twitch name over the clip, so re-posted copies still lead to you. Five styles,
  adjustable height, size and opacity, and it can change height every few seconds to be harder to crop out.
- Optional call-to-action outro (drop or pick a vertical video), appended after the clip or composited on top of its
  last seconds for a transparent end card (shown live in the preview).
- Export: single MP4 — H.264 High, yuv420p, AAC 48 kHz, `+faststart` — valid for both platforms; encoded on the GPU
  (NVENC / AMF / Quick Sync) when one works, x264 CRF 17 otherwise.
- Command line for scripts and AI assistants: check a layout, save single frames and render without opening the app
  (see [docs/CLI.md](docs/CLI.md)).

Ships as a Windows installer that updates itself, and as a single portable `.exe`.

## Download

Pick one file from the
[latest release](https://github.com/Istalry/ClipReframe/releases/latest):

| File                                 | Choose it to                                                                     |
| ------------------------------------ | -------------------------------------------------------------------------------- |
| `ClipReframe-<version>-setup.exe`    | Install the app for your Windows account, no admin rights. Updates in one click. |
| `ClipReframe-<version>-portable.exe` | Run the app without installing it. You download each new version by hand.        |

Both use the same configurations and settings, so you can move from one to the other. The portable
exe extracts itself into `%TEMP%\ClipReframe` when it starts.

**Coming from 0.1.x?** Those versions cannot update themselves. Install 0.2.0 or later by hand once;
your configurations are kept.

The files are **not code-signed** (certificates cost money), so Windows SmartScreen shows
"Windows protected your PC" the first time: click **More info → Run anyway**. You can verify what
you run by building it yourself with `build.bat` — the release workflow does exactly that.

## Updates

ClipReframe asks GitHub for the latest version when it starts, then once a day while it is open. A
banner offers the new version, and nothing is downloaded before you click. An update downloads only the
parts that changed.

- **What is contacted:** `api.github.com` for the check; `github.com` and its download servers
  (`*.githubusercontent.com`) for the update itself.
- **What is sent:** an ordinary web request, which shows GitHub your IP address and your display language. It
  carries no video, no file name, no account and no identifier of your installation.
- **How to turn it off:** switch off **Updates → Check automatically**, at the bottom of the left
  sidebar. The app then goes online only when you click **Check now** or update.

Every release is signed with ClipReframe's own Ed25519 key. The app verifies that signature before it
downloads the installer, checks the downloaded file against it, and refuses anything else. See
[SECURITY.md](SECURITY.md).

## Requirements

- Windows 10/11 x64
- Node 22.12+ and pnpm (development only)

## Development

```bash
pnpm install
pnpm fetch-binaries     # downloads ffmpeg, ffprobe, whisper-cli and the whisper model (~700 MB, once)
pnpm dev -- --watch     # app with hot reload; main-process changes restart Electron
pnpm check              # lint + typecheck + tests
pnpm build && pnpm cli  # command line, from the built app
```

The default model is `small` (best accuracy/speed trade-off on CPU). `WHISPER_MODEL=medium pnpm fetch-binaries`
swaps in the larger model (1.5 GB, ~3x slower, marginally better); `base` is faster but noticeably worse in French.
The app picks the largest `ggml-*.bin` present in `resources/bin`.

> If Electron starts as plain Node (errors like "does not provide an export named 'BrowserWindow'"),
> unset `ELECTRON_RUN_AS_NODE` in your shell first — some IDE terminals set it.

## Build the installer and the portable executable

```bash
pnpm dist          # or double-click build.bat (installs, fetches binaries, runs checks, packages)
```

`build.bat --skip-check` skips lint/typecheck/tests.

Produces `ClipReframe-<version>-setup.exe` and `ClipReframe-<version>-portable.exe` in `release/`
(~600 MB each with the `small` model).

## Limitations

- Windows x64 only.
- Speech recognition runs on the CPU (no GPU whisper build yet). Video encoding uses the GPU
  when available, x264 otherwise.
- Preview playback relies on Chromium decoders (H.264 / VP9 / AV1, plus whatever the GPU decodes).
  Sources it cannot play (ProRes, some HEVC / 10-bit) are previewed through a 720p proxy that is
  transcoded on load, which takes a moment; the export always uses the original.
- Subtitle preview is a CSS approximation of libass; the burned-in result can differ marginally.

## Project layout

See [CLAUDE.md](CLAUDE.md) for the architecture, coding standards and contribution rules.

```
src/shared/    pure logic (geometry, ffmpeg graph, subtitles, watermark, presets, IPC contract) — unit-tested
src/main/      Electron main: services (ffmpeg, whisper, presets store), IPC handlers, media protocol, command line
src/preload/   typed contextBridge
src/renderer/  React UI (Zustand stores, components, hooks)
scripts/       fetch-binaries.mjs, sign-release.mjs
resources/     app icon, installer script, command-line launcher; resources/bin/ holds the downloaded binaries (git-ignored)
```

## Presets location

`%APPDATA%\ClipReframe\presets.json`. A corrupt file is backed up next to it and reset.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Bug reports and feature requests go through
[GitHub issues](https://github.com/Istalry/ClipReframe/issues); security reports through
[SECURITY.md](SECURITY.md).

## Licence

ClipReframe is released under the [MIT licence](LICENSE).

The installer and the portable executable also bundle third-party software with its own licences — notably a
**GPL v3** FFmpeg build (BtbN) and whisper.cpp (MIT), run as separate processes. See
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) for the full list, versions and source links.
