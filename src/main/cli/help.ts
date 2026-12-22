import { SUBTITLE_LANGUAGE_CODES } from '@shared/constants';

export const helpText = (version: string): string => `ClipReframe ${version} command line

Turns a 16:9 clip into a 1080x1920 vertical video, exactly like the app.

Usage: clipreframe-cli <command> [options]

Commands
  probe <video>                 Size, length, frame rate and audio tracks of a clip.
  configs                       List the configurations saved in the app.
  settings                      Print every setting, as a starting point for a project file.
  check <video>                 Report the crops and any layout problem, without rendering.
  frame <video> --at <s,s,...> --out <file.png or folder>
                                Save pictures of the vertical video at these times.
  render <video> --out <file.mp4>
                                Export the vertical video.
  transcribe <video>            Turn speech into cues for --cues.

Options of check, frame and render
  --config <name or id>         Saved configuration. Without it, the app's default one is used.
  --no-config                   Start from the built-in settings instead.
  --project <file.json>         Values for this clip, placed over the configuration.
  --cues <file.json>            Subtitles, as printed by transcribe. Needs subtitles.enabled.
  --start <s>, --end <s>        Keep only this part of the clip.

Options of frame
  --at <s,s,...>                Seconds into the exported video, so after --start.
  --guides                      Shade what TikTok and Shorts draw over.
  --as-is                       Read the video unchanged, to look at a rendered file.

Options of render
  --encoder <auto or cpu>       auto uses the graphics card when it works (default).

Options of transcribe
  --language <code>             ${SUBTITLE_LANGUAGE_CODES.join(', ')} (default auto).
  --tracks <0,1,...>            Audio tracks to listen to. Default: all.
  --out <file.json>             Save the cues to a file as well.

  --overwrite                   Replace files that exist (frame, render, transcribe).

Result
  stdout holds one JSON object: {"ok": true, ...} or {"ok": false, "error": {code, message}}.
  stderr holds the progress and the warnings of the tools.
  Exit code: 0 done, 1 failed, 2 wrong input, 3 check found an error.

Guide: https://github.com/Istalry/ClipReframe/blob/main/docs/CLI.md
`;
