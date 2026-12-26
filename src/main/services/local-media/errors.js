// Stable, path-free errors. Helper stderr and source names never become telemetry.
const MESSAGES = {
  AUDIO_UNSUPPORTED: "This file does not contain a supported audio track.",
  VIDEO_REQUIRED: "This format needs a video track. Choose an audio format for audio-only files.",
  FORMAT_DURATION_UNKNOWN: "This file has an unknown duration and cannot be formatted or compressed.",
  TRIM_RANGE: "Choose an ordered trim range of at least 0.1 seconds within the file.",
  GIF_TOO_LONG: "GIF exports are limited to clips up to 2 minutes. Trim a shorter section first.",
  FFMPEG_MISSING: "Local formatting needs FFmpeg. Reinstall Cliply if helpers are missing.",
  OUTPUT_PATH: "Choose a local output folder and keep the expected file extension.",
  OUTPUT_EXISTS: "That output already exists. Choose a different name; existing files are never replaced.",
  OUTPUT_SPACE: "The destination is out of space. Free space or choose another folder.",
  OUTPUT_INVALID: "The exported file failed validation. No final file was published.",
  OUTPUT_CHANGED: "The completed file changed or moved. Locate it in its destination folder.",
  EXPORT_BUSY: "A local export or destination selection is active. Finish or cancel it before changing the source.",
  EXPORT_FAILED: "Local export failed. Check the source file and destination permissions, then try again.",
  EXPORT_CANCELLED: "Local export was cancelled.",
  EXPORT_TIMEOUT: "Local export exceeded its time limit.",
  EXPORT_STUCK: "A local helper has not stopped. Wait and try again; installation and shutdown are blocked while it writes.",
  EXPORT_CLEANUP: "An owned partial could not be safely cleaned. Check the destination before retrying; unrelated files will not be removed.",
  EXPORT_INTERRUPTED: "The previous export was interrupted. Its owned partial was cleaned. Check the destination for any already completed output.",
  PLAN_EXPIRED: "This export plan is no longer current. Choose the destination again.",
  JOB_UNKNOWN: "This local export is no longer available.",
  PREVIEW_HOST: "Local preview requires a secure application window.",
  PREVIEW_UNAVAILABLE: "Native preview is unavailable for this file. You can still convert or extract audio.",
  PROBE_MISSING: "Local inspection needs FFprobe. This build does not include it; downloads are still available.",
  PROBE_FAILED: "This file could not be inspected. Choose a self-contained video or audio file.",
  PROBE_JSON: "FFprobe returned invalid media information.",
  PROBE_LIMIT: "This file returned more media information than the inspection limit allows.",
  PROBE_TIMEOUT: "Local file inspection timed out.",
  PROBE_STUCK: "FFprobe did not stop. Local inspection remains busy until the process exits.",
  CANCELLED: "Local file inspection was cancelled.",
  BUSY: "Another local file inspection is still active. Close it or wait for it to finish.",
  CLOSED: "Local inspection is shutting down.",
  SOURCE_INVALID: "Choose one regular local file, not a device, network URL or shared network path.",
  SOURCE_CHANGED: "The source changed or is no longer accessible. Open it again to inspect it.",
  SOURCE_UNKNOWN: "This source is no longer open. Open the file again.",
  DOWNLOAD_FILE_MISSING: "That downloaded file is no longer in its folder. Open a file manually instead.",
  FORBIDDEN: "Local media tools are only available from the application window.",
  REQUEST_INVALID: "Invalid local media request."
}

const MEDIA_ERROR_CODES = Object.freeze(
  Object.fromEntries(Object.keys(MESSAGES).map((code) => [code, code]))
)

class MediaError extends Error {
  constructor(code) {
    super(MESSAGES[code] || MESSAGES.PROBE_FAILED)
    this.code = code
  }
}

module.exports = { MediaError, MEDIA_ERROR_CODES }
