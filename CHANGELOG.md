# Changelog

All notable changes to this project are documented in this file. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project follows
[Semantic Versioning](https://semver.org).

## [Unreleased]

## [0.4.0] - 2026-12-22

### Added

- **Command line** (`clipreframe-cli.cmd`, next to the installed app) for scripts and AI assistants:
  `probe`, `check`, `frame`, `render`, `transcribe`, `configs` and `settings`. It prints JSON and gives the
  same video as the app. See the
  [guide](https://github.com/Istalry/ClipReframe/blob/main/docs/CLI.md).

## [0.3.0] - 2026-12-22

### Added

- **Watermark**: show your YouTube and / or Twitch name on the clip, so re-posted copies still lead to
  you. Five styles, with height (drag it in the preview), size and opacity, all saved in the
  configuration. **Move every 5 seconds** makes it harder to crop out.
- **Show areas covered by TikTok and Shorts**: shades, in the preview only, where both apps put their
  own buttons and text. A warning appears when the watermark would be covered.

## [0.2.1] - 2026-12-22

### Changed

- Updates download only the parts that changed instead of the whole installer: about 2 MB instead of
  570 MB when only the app's own code changed. The update to 0.2.1 itself is still a
  full download; the ones after it are partial.
  The app keeps its last installer on disk for it (~600 MB), and uninstalling removes it.

## [0.2.0] - 2026-12-22

> **Coming from 0.1.x?** Those versions cannot update themselves. Download and run
> `ClipReframe-0.2.0-setup.exe` by hand once; your configurations and settings are kept. Later versions
> install in one click.

### Added

- **One-click updates**: a banner offers each new version, downloads it on your click, installs it and
  opens the app again. The app only installs releases signed with ClipReframe's own key, and never
  restarts during an export or a transcription. With a clip open, it asks before it restarts.
- **Installer** (`ClipReframe-<version>-setup.exe`), for one Windows account and without admin rights.
  The portable exe is still published; it announces new versions but cannot install them.
- **Updates** section at the bottom of the left sidebar: current version, **Check now**, and a switch
  that turns the automatic check off.
- **Per-segment framing**: moving or resizing the boxes while the playhead sits inside a segment
  gives that segment its own framing, and a **↺** button in the Segments panel drops it again.
  Segments nobody reframed keep following the clip, so configurations and clips without cuts
  behave exactly as before. The webcam height stays shared by the whole clip.

### Changed

- ClipReframe now goes online: it asks GitHub for the latest version at start, then once a day while
  it is open. GitHub sees your IP address and display language, as any website does, and nothing about
  your files. **Check automatically** turns this off. Your videos still never leave your PC.
- The bundled FFmpeg moves from 9.0.1 to 9.0.2.

### Fixed

- The app now declares to Windows the same identity as its shortcuts, so a pinned ClipReframe and its
  open window share one taskbar button.

## [0.1.3] - 2026-09-22

### Fixed

- An outro appended with **After the clip** is composited over black with its alpha channel
  instead of having that channel dropped. A transparent outro carries undefined colours where it
  is invisible, so dropping the alpha painted that residue at full opacity: an end card that fades
  out stayed opaque to the last frame and then popped, with wrong colours. The overlay placement
  and opaque outros are unaffected.

## [0.1.2] - 2026-09-20

### Added

- Subtitle **vertical offset** (Style panel): shifts the text up or down from its position
  (bottom / centre / top) in output pixels; saved in presets like the other style options.
- Subtitle **box padding** (horizontal / vertical): sizes the background box and the current-word
  box independently of the text.
- **Cut detection and per-segment layouts**: the Segments panel detects scene changes (three
  sensitivities), cuts can be added at the playhead (`C`) or removed, and every segment is
  rendered as Split or Fill. Cuts belong to the clip, not to a configuration.
- Outro **placement**: "On top of the clip" composites a transparent outro over the last seconds
  of the clip instead of appending it, keeping the export's length and mixing its audio in. The
  preview shows it live through a transparent copy made when the outro is imported; the export
  always reads the original file.

### Changed

- The Fill layout has its own gameplay rectangle, so switching layouts no longer refits the
  Split one. Configurations saved earlier are migrated when they load.

### Fixed

- The `Box` word highlight is exported as a real rectangle behind the word, as in the preview,
  instead of a thick outline that showed as a purple fringe around the black one.
- Preview and export now agree on subtitle geometry: text size (libass sizes fonts by
  ascent + descent, the preview now does too), outline thickness, line spacing, box padding and
  the vertical margin of a background box.
- The background box is filled with the chosen background colour; it used the outline colour.

## [0.1.1] - 2026-09-16

Configurations saved by 0.1.0 load unchanged (the new word highlight defaults to the purple box).

### Added

- GPU video encoding: NVIDIA NVENC, AMD AMF and Intel Quick Sync are probed at start-up and the
  first working one encodes the export (several times faster than x264 at a matching quality).
  A selector in the export bar forces the CPU; a GPU failure falls back to x264 automatically.
- Sources the built-in player cannot decode (ProRes, some HEVC / 10-bit) are previewed through
  a 720p proxy transcoded on load; the export still reads the original.
- Trim: in/out points set at the playhead (`[` / `]` buttons or `I` / `O` keys) restrict the
  export to that range; the preview loops inside it and subtitles are shifted to match.
- The player plays the export audio mix for multi-track clips (the ticked export tracks summed
  like the export does) instead of the file's default track only.
- Outro videos are copied into `%APPDATA%\ClipReframe\outros` when picked, so configurations
  keep working after the original file is moved or deleted; unreferenced copies are removed at
  start-up.
- Current-word highlight in subtitles: the word being spoken is emphasised with a rounded
  **box** (default), a **text colour** or an **outline colour**, in a colour of your choice
  (default `#a970ff`). Shown in the live preview and burned into the export; stored in
  configurations. Word timings come from whisper.cpp; edited cues keep them when the word count
  is unchanged, otherwise the cue duration is spread evenly over its words.

## [0.1.0] - 2026-09-15

First public release.

### Added

- Drag & drop a 16:9 clip anywhere on the window (or browse), with live 9:16 preview.
- **Split** layout (webcam on top, gameplay below, adjustable ratio) and **Fill** layout
  (single 9:16 crop); draggable, resizable rectangles locked to the output aspect ratio.
- Configurations (presets): save, update, set as default (auto-applied on every new clip),
  delete; stored in `%APPDATA%\ClipReframe\presets.json`.
- Offline subtitles with whisper.cpp (`small` model, auto-detect by default or one of
  6 fixed languages), automatic clean-up of repetitions and hallucinated cues, editable cue list, full
  styling (font, size, colours, outline, box, position) burned into the export.
- Multi-track audio: for clips with several audio tracks (OBS mic / Discord / game), choose
  which tracks feed speech recognition and which are mixed into the export.
- Optional call-to-action outro video appended to every export, letter-boxed to 1080×1920.
- Export to a single MP4 — H.264 High, CRF 17 / preset slow, AAC 48 kHz, `+faststart` — with
  progress and cancellation.
- Portable Windows executable bundling ffmpeg, whisper.cpp and the speech model; `build.bat`
  one-click packaging; binaries pinned and checksum-verified at fetch time.
- English and French user guides.

[Unreleased]: https://github.com/Istalry/ClipReframe/compare/v0.4.0...HEAD
[0.4.0]: https://github.com/Istalry/ClipReframe/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/Istalry/ClipReframe/compare/v0.2.1...v0.3.0
[0.2.1]: https://github.com/Istalry/ClipReframe/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/Istalry/ClipReframe/compare/v0.1.3...v0.2.0
[0.1.3]: https://github.com/Istalry/ClipReframe/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/Istalry/ClipReframe/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/Istalry/ClipReframe/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/Istalry/ClipReframe/releases/tag/v0.1.0
