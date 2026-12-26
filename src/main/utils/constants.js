// app constants

const path = require("path")
const os = require("os")

// app config
const APP_CONFIG = {
  // download settings
  // how many downloads may run at once. DownloadRunner enforces it and holds
  // everything past it in a queue, so this is the number of yt-dlp processes
  // the app will ever have in flight. three rather than four because each one
  // already fetches its fragments in parallel (CONCURRENT_FRAGMENTS in
  // services/ytdlp/args.js), and the point of the cap is to keep a handful of
  // pasted links from saturating the connection they all share
  MAX_CONCURRENT_DOWNLOADS: 3,

  // file paths
  DOWNLOADS_DIR: path.join(os.homedir(), "Downloads", "Cliply"),
  COOKIES_DIR: path.join(os.homedir(), ".config", "app-data-7c4f", "cookies"),

  // update config - all updates are treated as important
  UPDATE_CONFIG: {
    // auto-download all updates (not just security)
    AUTO_DOWNLOAD: true,

    // retry configuration
    MAX_CHECK_RETRIES: 3,
    MAX_DOWNLOAD_RETRIES: 2,

    // periodic check interval (12 hours in milliseconds)
    PERIODIC_CHECK_INTERVAL: 12 * 60 * 60 * 1000
  },

  // analytics configuration
  ANALYTICS_CONFIG: {
    // posthog project token - write-only, safe to ship in a client app
    POSTHOG_KEY: "phc_ojaWgWDpqKCTwLym4U6b4pa6br6H5X7a7vRmLXkhMVmk",
    POSTHOG_HOST: "https://us.i.posthog.com",

    // build-time kill switch - flip to false for a telemetry-free build
    ENABLED: true
  }
}

// ipc channel names
const IPC_CHANNELS = {
  // video operations
  VIDEO_GET_INFO: "video:get-info",
  VIDEO_DOWNLOAD_COMBINED: "video:download-combined",
  AUDIO_DOWNLOAD: "audio:download",

  // playlist operations - one job covering n videos, youtube only
  PLAYLIST_GET_INFO: "playlist:get-info",
  PLAYLIST_DOWNLOAD: "playlist:download",

  // download management
  DOWNLOAD_PROGRESS: "download:progress",
  // the whole list, pushed whenever it changes: main is the one process that
  // knows the order of a reservation against a clear, so it says what the list
  // is rather than leaving the renderer to merge what it can pull
  DOWNLOADS_LIST: "downloads:list",
  // fired only on the handful of downloads that hit a support milestone
  SUPPORT_MILESTONE: "support:milestone",
  DOWNLOAD_COMPLETE: "download:complete",
  DOWNLOAD_ERROR: "download:error",
  DOWNLOAD_CANCEL: "download:cancel",
  DOWNLOAD_FOLDER_SHOW: "download:folder:show",
  DOWNLOAD_FOLDER_GET: "download:folder:get",

  // cookie management
  COOKIES_TEST: "cookies:test",
  COOKIES_STATUS: "cookies:status",

  // auto-updater management
  UPDATE_CHECK: "update:check",
  UPDATE_DOWNLOAD: "update:download",
  UPDATE_INSTALL: "update:install",
  UPDATE_GET_STATE: "update:get-state",
  UPDATE_CHECKING: "update:checking",
  UPDATE_AVAILABLE: "update:available",
  UPDATE_NOT_AVAILABLE: "update:not-available",
  UPDATE_DOWNLOAD_PROGRESS: "update:download-progress",
  UPDATE_DOWNLOADED: "update:downloaded",
  UPDATE_ERROR: "update:error",

  // system operations
  SYSTEM_HEALTH: "system:health",
  SYSTEM_OPEN_EXTERNAL: "system:open-external",
  SYSTEM_GET_DIAGNOSTICS: "system:get-diagnostics",

  // window chrome state (used on macOS to coordinate hiddenInset with fullscreen)
  WINDOW_IS_FULLSCREEN: "window:is-fullscreen",
  WINDOW_FULLSCREEN_CHANGED: "window:fullscreen-changed",

  // telemetry the renderer reports, which main gates before anything is sent
  ANALYTICS_TRACK: "analytics:track"
}

// supported platforms
const SUPPORTED_PLATFORMS = {
  YOUTUBE: {
    patterns: [
      /^(https?:\/\/)?(www\.)?(youtube\.com\/(watch\?v=|embed\/|v\/)|youtu\.be\/)/,
      /^(https?:\/\/)?(www\.)?youtube\.com\/shorts\//
    ],
    name: "YouTube"
  },
  // URL acceptance is enforced separately by the renderer and IPC validators.
  INSTAGRAM: {
    patterns: [/^(https?:\/\/)?(www\.)?instagram\.com\/(p|reel)\//],
    name: "Instagram"
  },
  TIKTOK: {
    patterns: [/^(https?:\/\/)?(www\.)?tiktok\.com\/@[\w.-]+\/video\/\d+/],
    name: "TikTok"
  }
}

// error codes live in utils/error-taxonomy.js - this file used to carry a
// six-entry copy of them that nothing kept in step

module.exports = {
  APP_CONFIG,
  IPC_CHANNELS,
  SUPPORTED_PLATFORMS
}
