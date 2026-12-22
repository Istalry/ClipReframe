# How to use ClipReframe

> 🇫🇷 [Version française](HOW-TO-USE.fr.md)

ClipReframe turns a 16:9 stream clip (gameplay + webcam) into a 1080×1920 vertical video ready for
TikTok and YouTube Shorts.

Get one of the two files from the
[latest release](https://github.com/Istalry/ClipReframe/releases/latest):

- **`ClipReframe-<version>-setup.exe`** installs the app for your Windows account, without admin
  rights. It then updates in one click (see [Updates](#8-updates)).
- **`ClipReframe-<version>-portable.exe`** runs without installing. It takes ~20 s to unpack itself
  into `%TEMP%\ClipReframe`, and you download each new version by hand.

Both share the same configurations and settings.

> **Coming from 0.1.x?** Those versions cannot update themselves: install 0.2.0 or later by hand
> once. Your configurations are kept, and you can then delete the old portable exe.

## 1. Open a clip

- **Drag & drop** a video anywhere onto the window, or click **Browse…**.
- Supported: `.mp4`, `.mov`, `.mkv`, `.webm`, `.m4v`. Any resolution works; 16:9 is what the layout
  is designed for (you get a notice for other aspect ratios).
- If the built-in player cannot decode the video (ProRes, some HEVC or 10-bit recordings) the app
  makes a 720p **preview copy** first — a progress line appears above the transport — and plays
  that instead. Framing, subtitles and the export all use the original file.
- Dropping another file while a clip is open **replaces** the clip (a purple "Drop to replace"
  overlay confirms it). The right-hand panel is excluded from that overlay so you can still drop
  an outro there.

### Multi-track audio

If the clip carries **several audio tracks** (typical OBS recording: mix / mic / Discord / game), an
**Audio tracks** popup opens right after loading. It has two checkbox columns, all ticked by default:

| Column        | What the ticked tracks are used for                                                            |
| ------------- | ---------------------------------------------------------------------------------------------- |
| **Subtitles** | Mixed together and fed to speech recognition — tick only the voice tracks for cleaner results. |
| **Export**    | Summed into the exported video's single stereo track — usually everything.                     |

Track names come from the file's stream titles when the recorder wrote them. The choice is per clip
(not saved in configurations) and is summarised in the Subtitles panel as
"Audio: subtitles from tracks 1+2 · export 1+2+3"; click **change** to reopen the popup.
Generating subtitles with no track ticked shows an error; exporting with no track ticked produces a
silent video (the popup warns you). Single-track clips never show the popup.

For multi-track clips the player plays the **export mix** — the ticked export tracks summed
exactly as the export will sum them — rather than the file's default track. The mix is rendered
in the background right after loading (a small "mix…" spinner next to the mute button) and again
whenever you change the selection; until it is ready the default track plays.

## 2. Frame the two rectangles

The centre shows your source; the right shows the vertical result live.

| Rectangle    | Goes to                | Colour |
| ------------ | ---------------------- | ------ |
| **Webcam**   | top of the vertical    | cyan   |
| **Gameplay** | bottom of the vertical | pink   |

- Drag inside a rectangle to move it. Drag a handle to resize (the aspect ratio is locked so the
  crop always fills its band without distortion).
- Click a rectangle to select it; a rule-of-thirds grid appears.
- **Webcam height** slider — or drag the purple line in the preview — changes how much of the
  vertical frame the webcam gets (20 %–60 %). The rectangles re-fit automatically.
- **Layout → Fill** switches to a single 9:16 crop of the gameplay (no webcam band). Each layout
  keeps its own gameplay rectangle, so switching back and forth never loses your framing.

Playback: **Space** play/pause · **← / →** ±1 s (**Shift** = ±5 s) · **M** mute · **C** cut at the
playhead · drag the scrub bar.

### Segments (cuts)

A clip that jumps between scenes can use a different layout per part. In the **Segments** panel:

- **Detect cuts** analyses the video and splits it where the picture changes. _Low_ only catches
  hard cuts, _High_ also catches softer ones; if nothing is found, raise the sensitivity.
- **Add cut** (or **C**) splits the segment under the playhead in two.
- Each segment row shows its range — click it to jump there — with a **Split / Fill** switch and
  **✕** to merge it back into the previous one. **Clear cuts** returns to a single segment.
- The layout buttons and the rectangles always apply to the segment under the playhead; the
  preview follows it, exactly like the export does.

**Reframing one segment.** Drag or resize the boxes on the source while the playhead sits inside a
segment, and that segment keeps its own framing — useful when the camera moves or the action
shifts across the screen. Every other segment goes on following the clip's framing, the one the
configuration stores. A segment with its own boxes shows a **↺** button in its row; click it to
drop the override and follow the clip again. Splitting a segment hands its framing to both halves.

The webcam height is shared by the whole clip; only the boxes can differ per segment.

Cuts belong to the clip, not to a configuration: loading another video starts from one segment.

### Trim

Only part of the clip needs to go out? Move the playhead and press **[** (or **I**) to set the
start, **]** (or **O**) to set the end. The scrub bar shades what is left out, playback loops
inside the range, and the export bar shows the trimmed length. The **×** next to the range
exports the whole clip again. Subtitles are generated for the whole clip and follow the trim
automatically; the trim is per clip and not part of a configuration.

## 3. Configurations (presets)

Left sidebar. A configuration stores the layout, both rectangles, the split ratio, the subtitle
settings/style, the watermark and the outro.

- **New** → name it → **Save**: stores the current settings.
- Click a configuration to **apply** it to the current clip.
- **★** marks the **default**: it is applied automatically every time you open a new clip.
- Change something after applying and an **Update "name"** button appears; the row shows a **●**
  while you have unsaved changes.
- **🗑** deletes (asks for confirmation).

Presets live in `%APPDATA%\ClipReframe\presets.json`; copy that file to move them to another PC.

## 4. Subtitles (optional)

1. Turn on **Subtitles**.
2. Pick the **spoken language** (`Auto-detect` by default; fixing the language is more reliable on short clips).
3. Click **Generate subtitles**. Speech recognition runs locally (nothing is uploaded). Expect
   roughly half the clip's duration on a modern CPU.
4. A clean-up pass removes common recognition artefacts (repeated words, `[Musique]`-style
   markers, looped phrases) — the toast tells you how many were removed.
5. Edit any cue: text, start/end (seconds). Click into a cue to jump the player there; the active
   cue is highlighted while playing. The **🗑** on a row deletes it.
6. **Style**: font (all installed fonts), size, bold/italic/caps, colour, outline or background
   box, shadow, position (bottom / centre / top) with its margin from the edge plus a **vertical
   offset** to nudge the text up or down from there, max characters per line (auto-wrap). The
   preview on the right shows the result live and is saved with presets like every other option.
   With a background box or a box highlight, two **box padding** sliders (horizontal / vertical)
   make the boxes larger than the text.
7. **Current word**: emphasise the word being spoken — **Box** (default, a rectangle behind
   it), **Text colour**, **Outline colour** (not offered with a background box) or **None** —
   and pick the **highlight colour**. Word timings come from speech recognition; a cue you edit
   keeps them as long as it still has the same number of words, otherwise its duration is spread
   evenly over the words.

Subtitles are **burned into** the video (they are part of the picture), which is what TikTok and
Shorts need for autoplay-without-sound.

## 5. Watermark (optional)

Shows your channel name on the clip, so a copy re-posted by someone else still leads to you.

1. In the **Watermark** panel, turn on **YouTube**, **Twitch** or both, and type each name. The logo
   sits on the left and the name on the right; with both on, YouTube goes above Twitch.
2. Pick a **style** with the **‹ ›** arrows:

   | Style       | Look                                                      |
   | ----------- | --------------------------------------------------------- |
   | **Classic** | Colour logo, white text with a dark edge (default)        |
   | **Pill**    | The same on a dark see-through capsule, readable anywhere |
   | **Badge**   | White on solid YouTube red and Twitch purple              |
   | **Card**    | Coloured logo tile with a white name plate                |
   | **Mono**    | All white with a soft dark edge, the most discreet        |

3. Set the height by dragging the watermark in the preview or with **Vertical position**, then adjust
   its **size** and **opacity**.

**Show areas covered by TikTok and Shorts** shades, in the preview only, where both apps put their own
buttons and text. Stay inside the green frame. A yellow warning tells you when the watermark would be
covered or runs out of the picture, even with this switch off.

**Move every 5 seconds** makes the watermark change between three heights during the clip, which makes
it harder to crop or blur out. It starts at the height you chose.

The watermark is burned into the clip, under the subtitles. It never appears over the outro. Every
setting is saved in the configuration.

## 6. Outro / call to action (optional)

Drop a vertical video onto the **Outro** panel or click **Choose outro…**, then pick a
**Placement**:

- **After the clip** (default) appends it unchanged, letterboxed if it is not 9:16, never
  stretched. A transparent outro is composited over black, so an end card that fades out fades
  here too. Subtitles do not appear on it, and it is not shown in the preview.
- **On top of the clip** composites it over the last seconds of the clip instead, so the export
  keeps its length — meant for a call to action with a **transparent background** (ProRes 4444,
  WebM with alpha…). Its own audio, if any, is mixed in. Subtitles stay on top of it, and the
  preview shows it live: the app renders a small transparent copy of the outro the first time it
  is imported (a progress line appears in the panel) while the export uses the original file.

The outro and its placement are saved in the configuration, so a "Shorts" preset can carry its
own end card.

The app keeps its **own copy** of the outro in `%APPDATA%\ClipReframe\outros`, so you can move or
delete the original afterwards. Copies nobody references any more are cleaned up at the next
start. Configurations saved by 0.1.0 still point at the original file: pick the outro again once
and save the configuration to switch them to a copy.

## 7. Export

Click **Export**, choose a folder. The file is named `<clip>_vertical.mp4` (the folder is
remembered). A progress bar shows speed; **Cancel** stops and removes the partial file. When done
the path in the bottom bar opens the folder.

Output: 1080×1920, H.264 High profile, CRF 17 (visually lossless), yuv420p, source frame rate
(capped at 60), AAC 192 kbps 48 kHz, `faststart` — accepted as-is by TikTok and YouTube Shorts.

**GPU encoding.** On start-up the app tests the GPU encoders (NVIDIA NVENC, AMD AMF, Intel Quick
Sync) and uses the first one that works — several times faster than the CPU at an equivalent
constant-quality setting. The selector next to **Export** switches between **GPU** and
**CPU (x264)**; it is remembered per PC. If the GPU encoder fails mid-way the export is redone
on the CPU automatically and a notice tells you. Speech recognition always runs on the CPU.

## 8. Updates

ClipReframe looks for a new version when it starts, then once a day while it is open. When there is
one, a banner appears under the title bar. Nothing is downloaded before you click.

1. Click **Update and restart**. The banner shows the download; **Cancel** stops it.
2. The app closes, a small "Installing" window shows for about a minute, and the new version opens.

An update downloads only the parts that changed, often a few MB, and at most the whole installer
(~600 MB). For that, the app keeps its last installer in `%LOCALAPPDATA%\clipreframe-updater`. If you
delete that folder, the next update is simply a full download. Uninstalling removes it.

**With a clip open**, the button reads **Download update**, so you can keep working. When the
download ends, the app waits for you to click **Restart and update**. Export first: restarting closes
the clip, and its subtitles and cuts are not saved. ClipReframe never restarts during an export or a
transcription.

**Later** hides the banner until the next start; **Show** in the **Updates** section, at the bottom
of the left sidebar, brings it back. The same section shows your version, a **Check now** button and
the **Check automatically** switch. With the switch off, the app never goes online unless you ask.

The **portable** exe cannot replace itself, so its banner only offers **View release**. To get
one-click updates, install the `setup.exe` once.

## Troubleshooting

| Symptom                                                     | Cause / fix                                                                                                              |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Red banner "Missing runtime files"                          | The `%TEMP%\ClipReframe\resources\bin` folder was deleted — relaunch the exe.                                            |
| Video loads but shows black / won't play                    | Codec unsupported by Chromium (e.g. some HEVC/10-bit). Re-encode to H.264 first.                                         |
| "Could not update" banner                                   | The banner gives the reason. **Try again**, or **View release** to download the installer by hand.                       |
| "Outro video not found" after applying a preset             | The outro file moved. Pick it again.                                                                                     |
| Subtitles in the wrong language                             | Set the spoken language before generating; `Auto-detect` can misfire on short clips.                                     |
| Exported subtitles look slightly different from the preview | The preview is a CSS approximation of the renderer; sizes and positions match, outline rasterisation differs marginally. |
