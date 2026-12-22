# ClipReframe command line

Render a clip, look at single frames and check a layout from a script or an AI assistant, without
opening the app. The commands use the app's own export code and your saved configurations, so the
result is the same as with the **Export** button.

## Start it

| You have            | Command                                                         |
| ------------------- | --------------------------------------------------------------- |
| The installed app   | `clipreframe-cli.cmd`, in the folder where the app is installed |
| This repository     | `pnpm build` once, then `pnpm cli`                              |
| The portable `.exe` | Not supported: it cannot return a result. Install the app.      |

By default the app is installed in `%LOCALAPPDATA%\Programs\ClipReframe`. For example, in PowerShell:

```powershell
& "$env:LOCALAPPDATA\Programs\ClipReframe\clipreframe-cli.cmd" probe "D:\clips\my clip.mp4"
```

A program that cannot start a `.cmd` file can run `ClipReframe.exe --cli <command>` instead, as long as
it reads the output through a pipe. The examples below write `clipreframe-cli` for short.

## Read the result

- **stdout** holds one JSON object: `{"ok": true, "command": …}`, or
  `{"ok": false, "error": {"code", "message", "details"}}`. Only `--help` prints plain text.
- **stderr** holds the progress (`render 42%`) and warnings from the tools.
- **Exit code:** `0` done, `1` failed, `2` wrong input, `3` `check` found an error.

## Make a video in five steps

```powershell
clipreframe-cli probe clip.mp4                                            # 1. size, length, audio tracks
clipreframe-cli transcribe clip.mp4 --language en --out cues.json         # 2. optional subtitles
clipreframe-cli check clip.mp4 --project project.json --cues cues.json    # 3. crops and problems
clipreframe-cli frame clip.mp4 --project project.json --cues cues.json --at 1,6,12 --out frames --guides
clipreframe-cli render clip.mp4 --project project.json --cues cues.json --out vertical.mp4
```

Look at the pictures of step 4 before you render. To look at the finished file, use
`clipreframe-cli frame vertical.mp4 --as-is --at 1,6,12 --out rendered`.

## Commands

| Command      | What it does                                                                             |
| ------------ | ---------------------------------------------------------------------------------------- |
| `probe`      | Size, length, frame rate and audio tracks of a clip                                      |
| `configs`    | Lists the configurations saved in the app                                                |
| `settings`   | Prints every setting of a configuration, to copy from into a project file                |
| `check`      | Reports which source pixels go where, the watermark's position and the problems it finds |
| `frame`      | Saves pictures of the vertical video, in one pass and without encoding it                |
| `render`     | Exports the MP4, then reads it back and reports its real size, length and encoder        |
| `transcribe` | Turns speech into cues, on your PC                                                       |

`clipreframe-cli --help` lists every option.

- **Configuration:** `--config "Shorts"` picks one by name or id. Without it, the app's default (★) one is
  used, or the built-in settings if there is none. `--no-config` always starts from the built-in ones.
- **Times:** `--start` and `--end` are seconds in the source clip. `--at` is seconds in the exported video,
  so `0` is the first exported picture.
- **Files:** an existing file is never replaced without `--overwrite`, and the source clip never is.
- **Pictures:** `--out shot.png` saves one time. With several, `--out` is a folder that gets
  `frame-1s.png`, `frame-6s.png`…

## Project file

`--project` takes a JSON file with the values for this clip. Every part is optional, and `settings` only
needs the values that differ from the configuration.

```json
{
  "settings": {
    "splitRatio": 0.35,
    "webcamRect": { "x": 0.02, "y": 0.6, "width": 0.3, "height": 0.33 },
    "watermark": { "youtube": { "enabled": true, "text": "@yourchannel" }, "style": "pill" },
    "subtitles": { "enabled": true, "style": { "marginV": 460 } },
    "outro": { "path": "outro.mp4", "mode": "after" }
  },
  "trim": { "start": 2, "end": 30 },
  "segments": [
    { "start": 0, "layout": "split" },
    { "start": 12, "layout": "fill" }
  ],
  "audio": { "exportTracks": [0, 2] },
  "cues": [{ "start": 2.5, "end": 4, "text": "Watch this" }]
}
```

- **Rectangles** go from 0 to 1 across the source picture. Each one is reshaped to fill its part of the
  video without distortion; `check` reports `RECT_ADJUSTED` when that changes yours.
- **Segments** change the layout during the clip. The first one starts at 0. A segment can have its own
  `rects` (`webcam`, `gameplay`, `fill`).
- **Audio tracks** are numbered from 0, as in `probe`.
- **Cues** use seconds in the source clip, and show only with `subtitles.enabled`. `--cues` replaces them.
- **The outro path** is relative to the project file.
- **An unknown or invalid field is an error** that names the field, so a typo never goes unnoticed.

## What `check` reports

| Code                                                    | Level   | Meaning                                                   |
| ------------------------------------------------------- | ------- | --------------------------------------------------------- |
| `OUTRO_MISSING`                                         | error   | The outro file does not exist; `render` refuses the job   |
| `OUTRO_NOT_VERTICAL`                                    | warning | The outro gets black bars                                 |
| `SOURCE_NOT_16_9`                                       | warning | The default crops may not suit this clip                  |
| `RECT_ADJUSTED`                                         | warning | A crop had to change shape                                |
| `SILENT`                                                | warning | No audio track is exported                                |
| `WATERMARK_EMPTY`, `WATERMARK_CUT`, `WATERMARK_COVERED` | warning | No text, wider than the video, or under the apps' buttons |
| `SUBTITLES_EMPTY`, `SUBTITLES_OFF`                      | warning | Subtitles without cues, or cues without subtitles         |
| `SUBTITLES_COVERED`                                     | warning | TikTok and Shorts may draw over them                      |
| `SUBTITLES_OVER_WATERMARK`                              | warning | Same height as the watermark; the subtitles go on top     |

`frame` and `render` return the same `issues`. The positions of subtitles are worked out for one line of
text, so look at a picture when a cue is long.

## Good to know

- The command line never changes your configurations and never goes online.
- It works while the app is open, and several commands can run at the same time.
- The app does not restart to update while a command runs. Running the `setup.exe` by hand does stop it.
- If a clip carries no colour information, colours in the pictures can differ slightly from a player's.
