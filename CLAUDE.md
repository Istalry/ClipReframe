# ClipReframe — Development Guidelines

ClipReframe is a Windows desktop app that reframes a 16:9 gameplay + webcam clip into a
1080×1920 (9:16) vertical video for TikTok / YouTube Shorts. It ships as a per-user
installer that updates itself, and as a portable `.exe`.

## Commands

| Command                    | Purpose                                                                               |
| -------------------------- | ------------------------------------------------------------------------------------- |
| `pnpm install`             | Install dependencies                                                                  |
| `pnpm fetch-binaries`      | Download ffmpeg / ffprobe / whisper-cli / model into `resources/bin/` (required once) |
| `pnpm dev -- --watch`      | Run the app with hot reload (`--watch` restarts Electron on main/preload changes)     |
| `pnpm check`               | `lint` + `typecheck` + `test` — must pass before every commit                         |
| `pnpm lint` / `lint:fix`   | ESLint (strict type-checked rules)                                                    |
| `pnpm typecheck`           | `tsc --noEmit` for both the Node and the web tsconfig                                 |
| `pnpm test` / `test:watch` | Vitest                                                                                |
| `pnpm cli <command>`       | Command line, from the bundle `pnpm build` wrote (see `docs/CLI.md`)                  |
| `pnpm format`              | Prettier                                                                              |
| `pnpm build`               | Bundle main / preload / renderer into `out/`                                          |
| `pnpm dist`                | Build + package the installer and the portable `.exe` into `release/`                 |

To check a render, a frame or a layout, use the command line: `pnpm cli frame <video> --at 1,5 --out <folder>`.

Environment gotchas:

- Some IDE terminals export `ELECTRON_RUN_AS_NODE=1`, which makes Electron start as plain Node
  ("does not provide an export named 'BrowserWindow'"). Unset it before `pnpm dev` / running the exe.
- For end-to-end checks, run `pnpm dev -- --watch --remote-debugging-port=<port>`; dev builds expose
  the Zustand stores on `window.__clipreframe` so the app can be driven over the DevTools protocol.

## Architecture

Electron has three isolated processes; each has its own folder under `src/`:

- `src/main/` — Node. App lifecycle, windows, IPC handlers, and **services** that spawn
  `ffmpeg` / `ffprobe` / `whisper-cli` and read/write disk.
- `src/preload/` — the only bridge. Exposes a typed `window.api` through `contextBridge`.
- `src/renderer/` — React UI. **Never** imports Node modules; it only talks to `window.api`.
- `src/shared/` — **pure** TypeScript used by all three: geometry, ffmpeg filtergraph builder,
  ASS subtitle generator, watermark layout, Whisper JSON parser + clean-up, preset schema, IPC contract.
  No `node:*`, no `electron`, no DOM access, no side effects. Everything here is unit-tested.

Data flow: renderer → `window.api.<domain>.<method>()` → preload → `ipcRenderer.invoke` →
`src/main/ipc/<domain>.ts` → service → back. Long-running work (export, transcription) reports
progress through `webContents.send` events declared in the IPC contract.

**Command line** (`src/main/cli/`, started by `--cli`): `index.ts` picks it or `gui.ts`. It has no IPC and no
window; it calls the same services, and `watermark.html` draws the watermark in a hidden page. Its JSON,
error codes and exit codes are a public contract: add to them, do not change them. It must stay read-only
for the user's data (`PresetsStore.peek`, never `load`) and offline. `export-inputs.ts` prepares the files
for both exports and frames, so a new export feature reaches the command line by itself.

### Hard rules

1. `src/shared/` stays pure. If it needs Node or DOM it does not belong there.
2. `main` never imports from `renderer`; `renderer` never imports from `main`.
3. Every IPC channel is declared once in `src/shared/ipc-contract.ts` (name + zod request/response
   schema). Handlers parse their input with that schema. Preload exposes exactly that surface.
4. Every file read from disk (presets, whisper output, progress) is parsed through a zod schema.
5. Every child process is spawned through `src/main/services/process.ts` (cancellable, stderr
   captured, typed errors). Never call `child_process` directly elsewhere.
6. The watermark is drawn once, in `renderer/src/lib/watermark.ts`. The preview and the export both use
   that image and `shared/watermark/placement.ts`, so never add a second way to draw or place it.
7. Rectangles are stored **normalized** (0..1 relative to the source frame). Convert to pixels only
   in the export builder and the preview drawing code.

## Coding standards

- TypeScript `strict` everywhere. No `any`. No non-null assertion `!` without a comment explaining
  why it is safe. Prefer `unknown` + narrowing.
- Named exports only (except React lazy entry points). One concept per file; keep files under
  ~300 lines — split when they grow.
- Functions are small and pure where possible. Business logic lives in `shared/` or in hooks /
  store actions, **not** inside JSX components. Components are presentational.
- State: one Zustand slice per domain in `src/renderer/src/store/`. Components subscribe with
  selectors; never pass the whole store around.
- Errors: throw `AppError` (`src/shared/errors.ts`) with a stable `code`. Never swallow errors;
  never `console.log` in production paths — use the logger in `main` and toasts in `renderer`.
- Async: every long operation accepts an `AbortSignal` and cleans up temp files on cancel/failure.
- Windows specifics that bite: ffmpeg filter paths need forward slashes and `\:` escaping; crop
  width/height/x/y must be even (yuv420p); the `subtitles` filter needs `fontsdir`.
- Formatting is Prettier's job. Import order is ESLint's job. Do not hand-format.
- Comments explain _why_, not _what_. Keep the density similar to surrounding code.

## Testing

- Vitest. Tests live next to the code as `*.test.ts(x)`.
- `shared/` modules: 100 % of exported functions covered, including edge cases (odd dimensions,
  empty cue lists, Windows paths with spaces and accents).
- `main/services`: tested with a mocked `process.ts` — never spawn real binaries in tests.
- Renderer: Testing Library for behaviour-heavy components (TransformRect, PresetPanel).
- Run `pnpm check` before committing. CI (`.github/workflows/ci.yml`) runs the same command on
  `windows-latest`; the release workflow builds the exe on `v*` tags.

## Git

- Conventional Commits: `feat:`, `fix:`, `refactor:`, `test:`, `chore:`, `docs:`.
- Never commit `resources/bin/`, `out/`, `dist/`, `release/`, `node_modules/`.
- Small, focused commits; one milestone feature per PR. Contributor-facing rules live in
  `CONTRIBUTING.md`; add user-visible changes to `CHANGELOG.md` under **Unreleased**.

## Releasing

1. Move the **Unreleased** entries of `CHANGELOG.md` under a `## [X.Y.Z] - YYYY-MM-DD` heading
   (add the compare/tag links at the bottom) and bump `version` in `package.json`.
2. Commit, push `main`, wait for a green CI, then `git tag -a vX.Y.Z -m "ClipReframe X.Y.Z"` and `git push origin vX.Y.Z`.
3. `.github/workflows/release.yml` refuses a tag that differs from the `package.json` version, runs
   `pnpm check`, fetches the pinned binaries, packages the app and signs `latest.yml`. It then
   publishes five files with that CHANGELOG section as the body: `…-setup.exe`,
   `…-setup.exe.blockmap`, `…-portable.exe`, `latest.yml` and `latest.yml.sig`. The job fails if the section or a file is missing.
4. Never move a published tag or replace its files: installed copies may already have read them.
   Publish the next patch version instead.

### Updates and the signing key

Installed copies ask GitHub for the latest release, then install it only if `latest.yml` is signed
with ClipReframe's Ed25519 key.

- **Code:** `src/shared/update/` (pure: versions, manifest, state, relaunch script),
  `src/main/services/update/` (signature, feed, electron-updater, state machine),
  `src/renderer/src/components/Updates/`.
- **Private key:** the `UPDATE_SIGNING_KEY` secret of the repository, with a copy kept by the
  maintainer outside it. Never print or commit it. Without it, no installed copy can be updated.
- **Public key:** `UPDATE_PUBLIC_KEY` in `src/main/services/update/signature.ts`. Change it only in a
  release signed with the old key. `scripts/sign-release.mjs` checks its signature against it.
- **`electron-updater` stays a devDependency:** electron-vite then bundles it into main instead of
  shipping it in `node_modules`.
- **Partial downloads:** the setup leaves a copy of itself in the updater's cache, and electron-updater
  rebuilds the next installer from it, fetching only the blocks that differ between the two
  `.blockmap` files. Every release must therefore keep its `.blockmap`. Any mismatch falls back to the
  full download, and the signed SHA-512 is checked either way. 0.2.0 always downloads in full.
- **0.1.x copies have no updater.** Their users install 0.2.0 or later by hand, once.
- **Test without a release:** package two versions with another `appId`, `productName` and package
  `name` (`extraMetadata`), sign the newer `latest.yml` with `node scripts/sign-release.mjs <folder>`,
  serve that folder on `127.0.0.1`, and start the older one with
  `--update-feed=http://127.0.0.1:<port>`. The switch only accepts loopback addresses.

Third-party binaries are pinned and checksum-verified in `scripts/fetch-binaries.mjs`; bumping
ffmpeg/whisper means updating the tag, the asset name and the SHA-256 there, plus the versions in
`THIRD-PARTY-NOTICES.md`. Pin a **month-end** BtbN build of ffmpeg: BtbN keeps those for two years and
deletes the other daily builds after about two weeks, which breaks the release workflow.

## Dependabot

- Weekly, minor/patch grouped; TypeScript majors are ignored until typescript-eslint supports them.
- Merge npm PRs **one at a time** (or "Update branch" first): merging several at once leaves the
  lockfile with stale peer-resolution keys and `pnpm install --frozen-lockfile` fails on `main`.
  Fix is `pnpm install` locally and commit the reconciled `pnpm-lock.yaml`.
- GitHub Actions bumps don't touch the lockfile and can be batched.

## Adding an IPC endpoint (checklist)

1. Add schemas + channel name in `src/shared/ipc-contract.ts`.
2. Implement the handler in `src/main/ipc/<domain>.ts` and register it in `src/main/ipc/index.ts`.
3. Expose it in `src/preload/index.ts` (types come from the contract — no duplication).
4. Call it from a store action or hook in the renderer, never directly from JSX.
5. Add a test for the pure logic; mock the process layer for the service.
