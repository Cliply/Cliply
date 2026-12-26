# Cliply architecture

## Product and process boundaries

This repository contains the Electron desktop app. It supports YouTube video/audio,
trimming and playlists, plus TikTok, Pinterest and public Instagram video downloads. English and
Russian UI strings live under the renderer's `lib/i18n/` directory. Exact tool and
dependency versions belong to the two package manifests and lockfiles.

The app runs standalone yt-dlp processes. Its packaged engine includes a Python
runtime, but there is no FastAPI application server, localhost download API or
user-installed Python dependency. Do not infer the active architecture from
legacy local files. The `cliply-web` marketing site is a separate repository.

```text
React UI and stores
  -> renderer api.ts -> window.electronAPI -> preload -> IPCHandlers
  -> DownloadRunner -> YtdlpEngine -> YtdlpOperation -> yt-dlp
                                                   -> FFmpeg / Deno as needed
  <- download:progress and downloads:list events through preload
```

| Area | Source of truth |
| --- | --- |
| Startup, service construction, update scheduling, quit | [`src/main/index.js`](../src/main/index.js) |
| Window, renderer loading and packaged icon | [`src/main/window.js`](../src/main/window.js) |
| IPC validation, requests, download list snapshots | [`src/main/ipc-handlers.js`](../src/main/ipc-handlers.js) |
| Allowed renderer bridge | [`src/preload/preload.js`](../src/preload/preload.js) |
| Renderer calls and contract types | [`api.ts`](../src/main/renderer/src/lib/api.ts), [`api-types.ts`](../src/main/renderer/src/lib/api-types.ts), [`electron-api.d.ts`](../src/main/renderer/src/lib/electron-api.d.ts) |
| React UI, hooks, state and translations | [`src/main/renderer/src/`](../src/main/renderer/src/) |
| Queue, lifecycle, recovery and terminal events | [`download-runner.js`](../src/main/services/download-runner.js) |
| Public engine API and internal implementation | [`ytdlp-engine.js`](../src/main/services/ytdlp-engine.js), [`ytdlp/`](../src/main/services/ytdlp/) |
| Engine installation and upgrades | [`ytdlp-updater.js`](../src/main/services/ytdlp-updater.js) |
| Optional YouTube token recovery | [`pot-installer.js`](../src/main/services/pot-installer.js) |
| Settings, cookies and history | [`settings-store.js`](../src/main/services/settings-store.js), [`cookie-manager.js`](../src/main/services/cookie-manager.js), [`download-history.js`](../src/main/services/download-history.js) |
| Analytics runtime, schema and redaction | [`analytics.js`](../src/main/services/analytics.js), [`analytics/`](../src/main/services/analytics/) |

## Startup and downloads

`CliplyApp` waits for Electron readiness, constructs shared services, reads settings
and analytics opt-out, initializes cookies, constructs the engine/updater, and
seeds a runnable engine into writable user data. IPC handlers then own the runner
and expose the request boundary. A delayed engine check gives the first download
a head start. Production app updates use electron-updater separately.

Cookie construction and application startup share the same in-flight
initialization promise. This prevents simultaneous startup calls from replacing
the same temporary cookie jar; a later explicit refresh still runs normally.

For a download, IPC maps the request and reserves a runner entry. The runner owns
admission and concurrency; the configured cap is in `APP_CONFIG` in
[`constants.js`](../src/main/utils/constants.js). Queued entries remain cancellable.
The engine creates an operation handle with a promise, progress events and cancel.

The engine module is the public import surface. Its internal modules separate
argument construction, executable paths, stdout/stderr parsing, error wording,
playlist records and process lifecycle. Every yt-dlp invocation passes
`--ignore-config` so a user's personal CLI config cannot override format
selection, paths or progress parsing. Shared failure categories live in
[`error-taxonomy.js`](../src/main/utils/error-taxonomy.js); do not add a competing
classifier in a caller.

Operations hold read leases on `OperationGate`; installation takes an exclusive
write lease. Updates cannot replace a running engine. Keep this gate separate
from the runner's download slots: metadata operations also use the engine.
Shutdown freezes new work before cancellations or update aborts release the gate.
Process-tree cancellation covers FFmpeg/Deno children as well as yt-dlp itself.

Trimmed transport failures can retry once with a fresh operation. A successful
engine repair can also permit one retry. Both use the same extra-attempt budget,
hold the existing runner slot and preserve cancellation. Ordinary transfers retain
yt-dlp's native retry behavior. HTTP 403 has a distinct explanation; it is not
automatically treated as bot detection.

A playlist is one runner job containing multiple items. Archive records allow
completed items to be skipped on a repeated run. An archive skip is not proof
that the corresponding file still exists. Preserve saved/reused/skipped counts
and item identity when changing this flow.

YouTube, Instagram, Pinterest and TikTok share the same queue and concurrency
limit. Users can load another link while earlier downloads run or wait. Replacing
a link on the same screen leaves those jobs intact; the simple download button's
busy state applies only to its current URL. Selecting an already active download
opens its existing row instead of creating a duplicate.

## Renderer state and IPC contracts

`lib/api.ts` wraps the preload API. Feature hooks live in `lib/hooks/`, Zustand
stores in `lib/stores/`, and the downloads panel in `components/downloads/`.
The main process owns the ordered download list and pushes snapshots with a
sequence value; the renderer must not reconstruct a competing authoritative list
from asynchronous reads. See
[`downloadsStore.ts`](../src/main/renderer/src/lib/stores/downloadsStore.ts) and
the list/history IPC tests.

When adding a channel or changing a response, inspect main handlers, preload,
renderer declarations, API wrappers and their tests together. Keep Node/file
access in main and expose only the required bridge operations.

On macOS, `window.js` creates the window with `titleBarStyle: "hiddenInset"` and
centered `trafficLightPosition`, and pushes `window:fullscreen-changed` (paired
with `window:is-fullscreen`) so [`WindowTitlebar`](../src/main/renderer/src/components/window/WindowTitlebar.tsx)
provides a 38px `-webkit-app-region: drag` strip and safe top clearance outside
fullscreen while collapsing to zero on Windows, Linux, and macOS fullscreen.

### Instagram single-video downloads

Instagram uses the existing video-info/combined-download channels and simple
platform queue, progress, retry and history flow. Main validates direct Reel and
post URLs using [`instagram-url.js`](../src/main/utils/instagram-url.js), including
on retries. Stories, profiles, `/share/` and shortened links are outside this scope.

Metadata uses yt-dlp's `--dump-single-json --flat-playlist` so a carousel remains a
collection rather than several JSON lines. `--ignore-no-formats-error` lets main
explain photo-only results; unknown codecs are not ranked or rejected. Collections
are refused even when only one video entry is available. Downloads independently
use `--break-match-filters !playlist` to reject collection entries before saving,
including direct requests that never fetched metadata. yt-dlp's filter exit 101
maps to `UNSUPPORTED_COLLECTION` for Instagram operations only.

Instagram passes no format, sort, container or client overrides. yt-dlp selects
and merges streams using the managed FFmpeg executable; final filenames retain
the extension it reports. Shared `--ignore-config` keeps user CLI configs from
changing this policy. Cookies and YouTube token recovery are disabled for these
operations. Authentication failures use `LOGIN_REQUIRED` without a cookie-import
action, and shared extraction/rate-limit errors use Instagram wording.

The renderer displays available metadata and an automatic best-quality download
button; absent duration is shown as unknown. Instagram lookups commit the normalized
URL and metadata together, ignore responses superseded by a new lookup or reset,
and use the same URL identity as main for duplicate-download detection.
Existing telemetry records the
Instagram platform and `best_available` quality, never captions, usernames or URLs.
The managed stable-channel engine updater remains responsible for extractor fixes.

## Local-file inspection, preview and formatting tools

[`local-media.js`](../src/main/services/local-media.js) owns one in-memory source
and at most one inspection, separately from download history, slots and the
yt-dlp update gate. The home entry opens the `/media` workspace after a successful
native selection or verified file drop. The separate session-only store retains source/position across
routes; global download subscriptions and the panel remain mounted. No startup
scan, saved project or new analytics is introduced. One local export has its
own reservation and status; it does not use downloader queue admission.

The narrow [`media` IPC handlers](../src/main/ipc/local-media.js), preload and
renderer `mediaApi` expose these calls:

| Call | Successful data |
| --- | --- |
| `media:open` | `{ cancelled, source }`; main selects one file through a native dialog. Cancel leaves the existing source open. |
| `media:open-dropped` | `{ cancelled, source }`; preload resolves a genuine Chromium drag-and-drop `File` via `webUtils.getPathForFile`. |
| `media:open-download(downloadId)` | `{ cancelled, source }`; main resolves a completed non-playlist download strictly contained inside the configured download folder. |
| `media:get-state` | `{ source, busy }`; rechecks source identity before returning metadata. |
| `media:close` | `{ closed: true }`; revokes the source and cancels/drains a running probe or export. A pending dialog's eventual result is discarded. |
| `media:preview(sourceId)` | `{ sourceId, previewId, url, mime, expiresAt }`; one temporary access grant for the currently registered source. |
| `media:release-preview(previewId)` | `{ released: true }`; revokes that grant without closing the inspected source. |
| `media:prepare-export(request)` | `{ cancelled, plan }`; main validates the operation, checks FFmpeg availability, derives the output format, and owns the native save dialog. |
| `media:start-export(planId)` | Export snapshot with a unique job already reserved; plans expire after ten minutes. |
| `media:export(request)` | `{ cancelled, snapshot }`; one-step prepare + start for immediate exports. |
| `media:cancel-export(jobId)` | Export snapshot; repeat cancellation is harmless. |
| `media:export-state` | Revision, preparing flag, plan, job and cleanup error. |
| `media:reveal-output(jobId)` | `{ revealed: true }`; main revalidates its completed path and inode identity before revealing it. |
| `media:drag-output(jobId)` | One-way IPC starting a native OS file drag (`webContents.startDrag`) after synchronous `lstat` + `dev:ino` verification. |

Requests are validated by [`format-plan.js`](../src/main/services/local-media/format-plan.js)
for `convert`, `compress`, `audio` / `extractAudio`, and `gif` operations.
Export requests never accept arbitrary flags, destination paths or executable names;
trim ranges are validated against source duration before destination selection.

`media:export-updated` sends the same revisioned snapshot only to the trusted
application main frame. Renderer subscriptions live outside the route. Requests
never accept destination paths, executable names or FFmpeg arguments.

Only the application window's main frame at its expected local URL is accepted;
renderer-supplied paths/options are refused. The shared host now requires
`webSecurity:true`, `sandbox:true`, `contextIsolation:true`, `nodeIntegration:false`
and `allowRunningInsecureContent:false`. Top-level external navigation and new
Electron windows are denied; app website links use the existing external-browser
bridge. The scoped YouTube embed referer is preserved in the same session hook.
The window loads the same canonical `pathToFileURL` URL used for authorization,
including encoded Windows short-name tildes and literal percent signs. Electron's
legacy `loadFile` formatting can differ. Authorization remains an exact URL
comparison after removing only the route fragment; queries and foreign frames,
windows, file paths and remote origins are still rejected. The existing fallback
load also uses `pathToFileURL` and does not expand the trusted URL set.

[`preview.js`](../src/main/services/local-media/preview.js) registers the
`cliply-media` scheme before app readiness and its handler only in the owner's
session. Its exact URL contains a random 256-bit token, never a path. Tokens last
30 minutes and are revoked on replacement, close, expiry, full navigation,
renderer loss or shutdown. Route cleanup releases the token and stops/unloads
the native element; returning requests new access and restores position.
Unloading the element during expiry/retry must not overwrite that position with
the browser's reset-to-zero time event.

Before sending headers, main checks the owner WebContents, exact trusted top
frame URL, GET/HEAD method and media/fetch request type, then injects a private
proof header. The protocol fails closed without that proof; caller headers are
overwritten. A leaked URL alone cannot authorize foreign frames/windows/sessions.
The one header hook also preserves the YouTube referer; do not replace it with
another listener. CSP permits the custom scheme for media/fetch without a CSP
bypass privilege. Responses are uncached and stream only the main-owned file;
single prefix/open/suffix byte ranges and HEAD are supported, malformed or multiple
ranges return 416, and at most four streams remain live. Identity is rechecked
before opening and on the opened descriptor to catch replacement during open.
Revocation destroys active streams. A local process can still modify bytes during
an already-open read: this is a bounded stat detector, not an immutable snapshot.

The workspace rechecks source identity on focus without background polling.
Native controls report loading/play/seek/end/error, support audio-only media,
loop within the active scrubber trim range, and distinguish decoder failure
from successful inspection. Export capability remains independent of browser
preview support.

The version-1 [DTO](../src/main/renderer/src/lib/local-media-types.ts) contains an
opaque source ID, filename/size, nullable duration/start/bitRate, format-family
labels, actual stream indexes, bounded stream details, chapter count and bounded
chapter metadata. It carries separate probe, native-preview, convert, compress,
audio and GIF capabilities.

Canonical path plus device/inode/size/nanosecond mtime stay in main (`ctime` is
intentionally excluded because macOS Finder/LaunchServices extended-attribute
updates bump `ctime` without changing file content). They
are checked before/after probing and on state access, and changes revoke the
registration. This is a stat change detector, not a cryptographic identity or a
defence against a hostile local process racing file replacement. Devices,
directories, relative paths, URLs and UNC inputs are refused. Mounted network
filesystems that present ordinary local paths are not identified by this check.

The [probe runner](../src/main/services/local-media/probe.js) uses shell-free
argv, file-only protocols, a small self-contained demuxer allow-list and disabled
MOV external references. It limits JSON to 1 MiB, stderr to 64 KiB, streams to
128, chapters to 512, probing analysis to 5 MB/5 seconds, and wall time to
30 seconds. A 64 MiB single-allocation cap is not a total-RSS limit. Invalid or
missing numeric fields remain `null`; inventories are refused, never silently
truncated. Errors carry stable codes and path-free messages, not raw stderr.

Cancel/timeout/overflow sends TERM, escalates to KILL after 500 ms and waits for
close. A further 2-second drain failure reports `PROBE_STUCK` while keeping the
slot occupied until actual exit. Quit freezes admission and drains local exports and inspection;
repeated quit requests cannot bypass that drain. Installer handoff drains first
and refuses to proceed if a helper is still active. A cleanup warning after all
helpers exit retains its recovery record without preventing quit/install. Source selection/state are discarded
on close or app exit; nothing is written to the source.

An ordinary quit drains local media before committing downloader teardown.
If that drain fails, download admission, the engine and update scheduling remain
operational; local media stays frozen until the app closes. After a
successful drain, queue admission and the engine freeze together before the
first asynchronous history write. Downloads are cancelled before an updater
abort can release its gate.
The window close button prevents immediate destruction and delegates to this
same drain; it does not set the quit flag early. A refused quit leaves the
window available for the error and a later retry.

See [bundled FFprobe](../third-party/ffprobe/README.md) for the verified production
assets and source records. Supported production builds require the pinned helper.
A development build without FFprobe returns `PROBE_MISSING` on open, with no
download or startup failure.

### Local media formatter

The main-owned declarative planner ([format-plan.js](../src/main/services/local-media/format-plan.js)
and [media-rules.js](../src/main/services/local-media/media-rules.js)) supports four
intent-driven operations over bundled FFmpeg and FFprobe:

1. **Convert (`convert`):** Universal H.264 + AAC `.mp4`, High-Efficiency HEVC `.mp4` (`-tag:v hvc1`), Modern AV1 `.mp4` (`libsvtav1`), WebM (`libvpx-vp9` + `libopus`), Edit-Ready Apple ProRes 422 `.mov` (`-fps_mode cfr`, `apl0`), and fast MKV/MOV remuxing, with optional single-range trim, aspect-locked resolution cap, FPS cap, and audio mute. Whenever source streams already fit the target container and trim/resize are untouched, video and player-compatible audio streams are copied without re-encoding (`-c copy`), while player-incompatible MP4 audio tracks (such as Opus/Vorbis/FLAC) auto-transcode only the audio stream to AAC.
2. **Compress (`compress`):** Duration-aware target file size fitting (`10 MB`, `25 MB`, `50 MB`, `100 MB`) using 2-pass `libx264` with automatic resolution/audio-bitrate scaling and cumulative two-pass progress, plus single-pass balanced CRF compression.
3. **Audio (`audio` / `extractAudio`):** Audio extraction and conversion into `MP3`, `M4A`, `WAV`, `FLAC`, or `Opus` (stream-copying when untrimmed and codec-matched).
4. **GIF (`gif`):** Single-command `split` + `palettegen` + `paletteuse` 256-color palette GIF generation sampled strictly over the trimmed window (up to 2 minutes).

[HardwareAccelerator](../src/main/services/local-media/hw-accel.js) performs a
cached, bounded 1-frame raw `yuv420p` stdin preflight against platform GPU
encoders (`h264_videotoolbox`, `hevc_videotoolbox`, `prores_videotoolbox`,
`aac_at` on macOS; `nvenc`, `qsv`, `amf`, `vaapi` on Windows/Linux). If a
hardware encode fails to initialize at export time, [LocalExport](../src/main/services/local-media/export.js)
truncates the owned partial and retries once on the equivalent CPU encoder.

[LocalExport](../src/main/services/local-media/export.js) reserves before replying,
allows one local job at a time, passes an inherited verified input descriptor (`fd:0`)
and an owned `.owner`-verified staging partial path through
[export-worker.js](../src/main/services/local-media/export-worker.js),
fsyncs and validates completed partials with FFprobe, and publishes atomically via
[ExportOutput](../src/main/services/local-media/export-output.js) (`fs.link`,
never overwriting existing files). Completed exports expose native OS file
drag-out (`media:drag-output` -> `webContents.startDrag`) alongside folder reveal.

## Storage and privacy

| Data | Location / behavior |
| --- | --- |
| Settings, install identity, counters and opt-out | `~/.config/app-data-7c4f/settings.json`, owned by SettingsStore; retained for compatibility with older installs |
| YouTube cookie jar | `~/.config/app-data-7c4f/cookies/youtube_cookies.txt`; owner-only modes on POSIX, managed by CookieManager |
| Writable engine | `<Electron userData>/engine/ytdlp/`, with the complete standalone payload |
| Optional token payload | `<Electron userData>/pot/`, separate from the directory engine updates replace |
| Download history | `<Electron userData>/downloads/history.json`; bounded metadata, not an automatically resumed queue |
| Playlist records/archives | Paths produced by engine/playlist helpers and IPC mapping under user data; inspect the helpers before changing retention |
| Downloaded media | User-selected folder, with `Downloads/Cliply` as the configured default |

Paths differ between platforms and test overrides. Use the existing services and
path helpers rather than constructing another copy of these rules. Never clear
these locations merely to make development or tests pass.

Only the main-process Analytics service sends telemetry. Renderer events pass
through IPC validation. The event/property allow-list and vocabularies are in
`analytics/schema.js`, redaction is in `analytics/redact.js`, and environment
detection is in `analytics/environment.js`. Packaged builds are eligible;
development requires explicit opt-in, and the user's opt-out still applies.
Consult [PRIVACY.md](../PRIVACY.md) and the [analytics guide](analytics.md) before
changing a payload or interpreting a dashboard. Local persisted metadata and
telemetry have different privacy boundaries.

## Binary and update boundaries

FFmpeg and Deno come from Cliply's shared `binaries` release. Build-time yt-dlp
comes from official upstream archives. The runtime updater seeds from the package,
then verifies, stages, probes and swaps newer upstream engines into writable user
data under the gate. Calling `yt-dlp -U` is not the app's update mechanism.

On Windows, atomic directory swaps retry only EPERM/EBUSY rename failures up to
five times with 100–500 ms delays (1.5 seconds total per rename). The caller's
replacement gate stays held through retire, install and any rollback; persistent
failures still fail and retain existing recovery metadata. Other errors and
platforms fail immediately. Probes still wait for child closure before swapping.

Optional token recovery builds the provider's native dependencies per platform,
checks a pinned payload hash and downloads only on demand. It is not a dependency
that every installer carries. Cookie imports and token escalation are different
recovery paths; preserve their existing validation and settings behavior.

Use the [binary guide](../binaries/README.md) for asset mappings and provenance,
and the [release guide](releasing.md) for app packaging and publication. A helper
fetcher's broader list of upstream architectures does not establish app support
on those architectures.
