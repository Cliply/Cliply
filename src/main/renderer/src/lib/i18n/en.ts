/**
 * every string the ui says, in english
 *
 * english is the source of truth: `ru.ts` is typed against this object, so a
 * key added here without a translation is a compile error rather than a blank
 * label someone notices in production.
 *
 * `{name}` is substituted from `t`'s params. a value containing `|` is a plural
 * set, its forms in the order `Intl.PluralRules` lists for the language -
 * english `one|other`, russian `one|few|many`.
 */
export const en = {
  "media.open": "Format local file",
  "media.dropHint": "or drop any video / audio file here",
  "media.opening": "Inspecting file…",
  "media.return": "Return to formatter",
  "media.cancel": "Cancel",
  "media.back": "Back to downloader",
  "media.title": "Local Media Formatter",
  "media.formatAction": "Format",
  "media.empty": "Drop a video or audio file",
  "media.emptyBody": "Convert formats, shrink for Discord or email, extract MP3/WAV/FLAC, trim a clip, or create a crisp GIF — 100% locally.",
  "media.dropCardTitle": "Format media",
  "media.dropLabel": "Drop file here",
  "media.dropSub": "Drop a video or audio file here, or click to browse.",
  "media.dropActive": "Let go to drop",
  "media.change": "Change file",
  "media.close": "Close file",
  "media.dropOverlay": "Drop to open in formatter",
  "media.preview": "Native preview",
  "media.player": "Local media player",
  "media.audioPreview": "Audio file ready to convert or trim",
  "media.loading": "Loading preview…",
  "media.ready": "Ready",
  "media.playing": "Playing",
  "media.seeking": "Seeking…",
  "media.ended": "Playback ended",
  "media.previewUnavailable": "Browser preview unavailable for this codec — formatting, compression, and audio extraction still work.",
  "media.expired": "Preview expired. Reload preview to continue.",
  "media.retryPreview": "Reload preview",
  "media.duration": "Duration",
  "media.unknown": "Unknown",
  "media.size": "Size",
  "media.container": "Format",

  "media.trimRange": "Trim clip",
  "media.trimFull": "Full length",
  "media.trimReset": "Reset trim",
  "media.trimStart": "Start",
  "media.trimEnd": "End",
  "media.setStart": "Set start",
  "media.setEnd": "Set end",
  "media.inShort": "In",
  "media.outShort": "Out",
  "media.playSelection": "Loop clip",
  "media.pauseSelection": "Pause",

  "media.tabConvert": "Convert",
  "media.tabCompress": "Compress",
  "media.tabAudio": "Audio",
  "media.tabGif": "GIF",

  "media.convertIntro": "Change video format or remux instantly when codecs already match.",
  "media.compressIntro": "Fit any video under a target size or shrink it with balanced quality.",
  "media.audioIntro": "Extract or convert audio into universal formats.",
  "media.gifIntro": "Create a sharp 256-color palette GIF from the selected range.",

  "media.outputFormat": "Output format",
  "media.preset.mp4": "MP4 (Universal H.264)",
  "media.preset.mp4Detail": "Plays everywhere · X, Discord, QuickTime, Windows",
  "media.preset.hevc": "MP4 (High Efficiency HEVC)",
  "media.preset.hevcDetail": "Smaller file · Apple & modern devices",
  "media.preset.av1": "MP4 (Modern AV1)",
  "media.preset.av1Detail": "High compression · SVT-AV1",
  "media.preset.webm": "WebM (VP9 + Opus)",
  "media.preset.webmDetail": "Web & browser optimized",
  "media.preset.prores": "MOV (Apple ProRes 422)",
  "media.preset.proresDetail": "Edit-ready · DaVinci Resolve, Premiere, Final Cut",
  "media.preset.mkv": "MKV (Fast Remux)",
  "media.preset.mkvDetail": "Keep original streams in Matroska",
  "media.preset.mov": "MOV (QuickTime)",
  "media.preset.movDetail": "QuickTime container",

  "media.maxResolution": "Resolution",
  "media.maxFps": "Frame rate",
  "media.keepOriginal": "Original",
  "media.muteAudio": "Remove audio track (mute)",
  "media.instantCopyBadge": "Instant stream copy · no re-encode",
  "media.transcodeBadge": "Hardware-accelerated when supported",

  "media.targetSize": "Target size",
  "media.size10": "10 MB",
  "media.size10Sub": "Discord",
  "media.size25": "25 MB",
  "media.size25Sub": "Email / Slack",
  "media.size50": "50 MB",
  "media.size50Sub": "Social",
  "media.sizeBalanced": "Balanced",
  "media.sizeBalancedSub": "~50% smaller",
  "media.compressEstimate": "Auto {height}p · {fps} fps · ~{kbps} kbps · Est. {size}",
  "media.compressLowBitrate": "Long clip for {mb} MB — consider trimming or choosing a larger target for sharper video.",

  "media.audioFormatLabel": "Audio format",
  "media.audio.mp3": "MP3 (320 kbps)",
  "media.audio.m4a": "M4A (AAC 256 kbps)",
  "media.audio.wav": "WAV (Lossless 16-bit PCM)",
  "media.audio.flac": "FLAC (Lossless compressed)",
  "media.audio.opus": "Opus (160 kbps)",
  "media.selectAudio": "Source audio track",
  "media.noAudio": "This file has no audio track.",

  "media.gifQuality": "GIF preset",
  "media.gif.crisp": "Crisp (540p · 15 fps)",
  "media.gif.compact": "Compact (360p · 12 fps)",
  "media.gif.hd": "HD (720p · 20 fps)",
  "media.gifLongWarning": "Clip is over 20s — shorter trims make much smaller, snappier GIFs.",
  "media.gifTooLongWarning": "Trim clip under 2 minutes to export as GIF.",

  "media.exportCtaConvert": "Export {ext}",
  "media.exportCtaCompress": "Compress & Save MP4",
  "media.exportCtaAudio": "Export {ext}",
  "media.exportCtaGif": "Create GIF",
  "media.videoRequiredNotice": "This is an audio-only file — use the Audio tab to convert or trim it.",

  "media.exportStatus": "Local export",
  "media.exportProgress": "Export progress",
  "media.exportReserved": "Preparing export…",
  "media.exportRunning": "Formatting media…",
  "media.exportValidating": "Verifying output…",
  "media.exportPublishing": "Saving file…",
  "media.exportStopping": "Stopping…",
  "media.exportCompleted": "Saved",
  "media.exportCancelled": "Export cancelled",
  "media.exportFailed": "Export failed",
  "media.exportInterrupted": "Previous export interrupted",
  "media.cancelExport": "Stop",
  "media.dismissStatus": "Dismiss",
  "media.revealOutput": "Show in folder",
  "media.dragToApp": "Drag file to Discord, Slack, or editor",
  "media.etaRemaining": "ETA {seconds}s",
  "media.sizeSaved": "{before} → {after} (-{percent}%)",
  "media.sizeResult": "{after}",
  "media.exportFailureHelp": "Check the source file, destination permissions, and disk space, then try again.",

  "media.error.AUDIO_UNSUPPORTED": "This file does not contain a supported audio track.",
  "media.error.VIDEO_REQUIRED": "This format needs a video track. Choose an audio format instead.",
  "media.error.FORMAT_DURATION_UNKNOWN": "This file has an unknown duration and cannot be formatted.",
  "media.error.TRIM_RANGE": "Choose an ordered trim range of at least 0.1 seconds within the file.",
  "media.error.GIF_TOO_LONG": "GIF exports are limited to clips up to 2 minutes. Trim a shorter section first.",
  "media.error.FFMPEG_MISSING": "FFmpeg helper is missing. Reinstall Cliply to restore media tools.",
  "media.error.DOWNLOAD_FILE_MISSING": "That downloaded file was moved or deleted. Open a file manually instead.",
  "media.error.OUTPUT_PATH": "Choose a local output folder and keep the displayed file extension.",
  "media.error.OUTPUT_EXISTS": "That file already exists. Pick a new filename; existing files are never overwritten.",
  "media.error.OUTPUT_SPACE": "Not enough disk space at destination.",
  "media.error.OUTPUT_INVALID": "The exported file failed verification and was discarded.",
  "media.error.OUTPUT_CHANGED": "The saved file was moved or changed. Check the destination folder.",
  "media.error.EXPORT_BUSY": "Another export is currently running. Wait or stop it first.",
  "media.error.EXPORT_FAILED": "Export failed. Check the source file and folder permissions, then try again.",
  "media.error.EXPORT_CANCELLED": "Export was cancelled.",
  "media.error.EXPORT_TIMEOUT": "Export exceeded the time limit.",
  "media.error.EXPORT_STUCK": "FFmpeg helper is still stopping. Wait a moment and try again.",
  "media.error.EXPORT_CLEANUP": "Temporary export data could not be cleaned automatically.",
  "media.error.EXPORT_INTERRUPTED": "The previous export was interrupted and its partial file was cleaned.",
  "media.error.PLAN_EXPIRED": "Export plan expired. Click export again.",
  "media.error.JOB_UNKNOWN": "That export job is no longer available.",
  "media.error.SOURCE_CHANGED": "The source file changed on disk. Reopen it to continue.",
  "media.error.SOURCE_INVALID": "Choose a regular local media file.",
  "media.error.PROBE_MISSING": "FFprobe helper is unavailable in this build.",
  "media.error.PROBE_TIMEOUT": "Media inspection timed out.",
  "hero.tagline": "download stuff effortlessly",
  "hero.cookieHint": "having trouble with downloads? try cookies",
  "hero.footerFree":
    "cliply is free and open source. just one guy tries to keep it running.",
  "hero.footerUseful": "if it's useful,",
  "hero.donate": "buy me a coffee",
  "hero.updateCheckFailed": "Check Failed",
  "hero.updateCheckFailedBody": "Failed to check for updates",

  "menu.about": "about",
  "menu.feedback": "feedback",
  "menu.update": "update",
  "menu.donate": "donate",
  "menu.github": "github",

  "dock.label": "Workspace mode",
  "dock.downloader": "Download",
  "dock.downloaderHint": "YouTube · TikTok · Instagram · Pinterest",
  "dock.formatter": "Format",
  "dock.formatterHint": "Convert · Compress · Audio · Trim · GIF",
  "dock.feedback": "Feedback",
  "dock.feedbackLabel": "Share an idea or report an issue",
  "dock.feedbackType": "Feedback category",
  "dock.feedbackPlaceholder": "Share an idea or report something broken…",
  "dock.feedbackIdea": "Idea",
  "dock.feedbackBug": "Bug",
  "dock.feedbackSend": "Send",
  "dock.feedbackClose": "Close feedback",
  "dock.feedbackSentTitle": "Draft ready on GitHub",
  "dock.feedbackSentDesc":
    "Copied to your clipboard too — hit submit in your browser.",

  "url.placeholder": "paste video url here...",
  // youtube's box is the one that takes a playlist link, and the empty box is
  // the first place somebody looks to find out what it accepts
  "url.youtubePlaceholder": "paste a video or playlist url...",
  // the details screen asks for a replacement link
  "url.replacePlaceholder": "Enter new video URL...",
  "url.loading": "\u{1F40B} getting video information",
  "url.loaded": "Video information loaded successfully!",
  "url.selectFolder": "Select folder",
  "url.platform": "Platform",
  "url.pickerBusy": "Wait for the current link to finish",
  // the box takes a playlist link now, and a helper line that only mentions
  // videos and shorts is the reason somebody would never try one.
  //
  // three keys rather than one because the middle word is a link that fills the
  // box with a playlist: same reason cookies.stillHere is split around its
  // count, and the halves carry their own spacing so word order can differ
  "url.youtubeHelper": "supports youtube videos, shorts & ",
  "url.youtubeHelperPlaylists": "playlists",
  "url.youtubeHelperRest": " from youtube.com and youtu.be",
  "url.pinterestHelper":
    "supports pin.it and pinterest.com/pin links, any country domain",
  "url.instagramHelper":
    "public reels and video posts",
  "error.instagramUrl": "invalid instagram url",
  "validation.instagramRequired": "please enter an instagram url",
  "validation.instagramInvalid": "paste an instagram reel or post link",
  "card.instagramSubtitle": "best quality, automatically",
  "card.unknownDuration": "unknown duration",
  "thumb.instagramViewOn": "view on instagram",
  "thumb.instagramOpenFailed": "could not open instagram link",
  "url.tiktokHelper":
    "supports tiktok.com/@user/video/ID, vm.tiktok.com, and vt.tiktok.com links",

  // the two toasts a playlist link sends from the search box
  "playlist.loaded": "Playlist loaded successfully!",
  "playlist.infoFailed": "Failed to get playlist information",

  /**
   * the playlist screens: the listing on the left, the card on the right, and
   * what a run says about itself
   *
   * every sentence that counts something is built from pieces that are each
   * translated whole and joined by the same punctuation in both languages.
   * gluing translated fragments together in english word order is the one
   * thing this section must never do, because russian does not share it.
   */

  // the header over the listing
  "playlist.videoCount": "{n} video|{n} videos",
  "playlist.showingFirst": "Showing the first {listed} of {count} videos",
  "playlist.totalHours": "{hours} h {minutes} m total",
  "playlist.totalMinutes": "{minutes} m total",

  // the toolbar above the rows
  "playlist.selectAll": "Select all",
  "playlist.selectNone": "Select none",
  "playlist.selectedCount": "{n} of {total} selected",
  "playlist.perVideoStatus": "Per video status",
  "playlist.badgeDone": "{n} done",
  "playlist.badgeDownloading": "{n} downloading",

  // one row's badge. the height a save came down at is data, not a word
  "playlist.rowSaved": "saved",
  "playlist.rowSavedAt": "saved · {height}p",
  "playlist.rowReused": "already downloaded",
  "playlist.rowNotSaved": "not saved",
  "playlist.rowQueued": "queued",
  "playlist.rowStopping": "stopping",
  "playlist.rowUnavailable": "unavailable",

  // the picker
  "playlist.tabVideo": "Video",
  "playlist.qualityHeading": "Quality",
  "playlist.qualityPlaceholder": "Select a quality limit...",
  // the six rows differ only by a height, which is the same in any language
  "playlist.ceilingLabel": "Up to {limit}",
  "playlist.ceilingHelper":
    "Each video is saved as MP4 at its best quality up to {limit}, with its original audio.",
  "playlist.videoIntro":
    "One quality for the whole playlist. Video and audio are merged automatically.",
  "playlist.audioIntro":
    "Take the audio from every video you picked, in one format.",
  "playlist.audioNote":
    "Each video is saved whole, in the format picked above.",
  "playlist.pickVideosFirst": "Pick some videos first",
  "playlist.pickTracksFirst": "Pick some tracks first",
  "playlist.downloadVideos": "Download {n} video|Download {n} videos",
  "playlist.downloadTracks": "Download {n} track|Download {n} tracks",

  // the run
  "playlist.starting": "Starting playlist download...",
  "playlist.videoOf": "Video {current} of {total}",
  "playlist.thisVideo": "This video",
  "playlist.cancelRemaining": "Cancel remaining",
  "playlist.cancelKeepsHint":
    "Videos already saved are kept. Running it again skips them.",

  // how it ended
  "playlist.completed": "Playlist download completed!",
  "playlist.finished": "Playlist download finished",
  "playlist.cancelled": "Playlist download cancelled",
  "playlist.cancelledToast":
    "Videos already saved are kept. Re-running skips them.",
  "playlist.cancelledHint":
    "Videos already saved are kept. Running it again picks up where this one stopped.",
  "playlist.failed": "Playlist download failed",
  // the three pieces of "8 of 9 videos saved, 2 already downloaded, 1 skipped."
  "playlist.summarySaved":
    "{saved} of {n} video saved|{saved} of {n} videos saved",
  "playlist.summaryReused": "{n} already downloaded",
  "playlist.summarySkipped": "{n} skipped",
  // the ones the run did not save, named. a single miss is named without a
  // count, which is a rule about the sentence rather than about grammar - so
  // it is a branch in code rather than the `one` form of a plural set
  "playlist.notSavedOne": "Not saved: {names}.",
  "playlist.notSavedMany": "{n} not saved: {names}.",
  "playlist.quotedName": '"{title}"',
  "playlist.andMore": "{n} more",
  "playlist.listJoin": "{items} and {last}",
  "playlist.retryFailed": "Retry the {n} that failed",
  "playlist.downloadAgain": "Download everything again",
  "playlist.pickAgain": "Pick videos again",

  // a start the screen refused before anything ran
  "playlist.errorNoPlaylist": "Load a playlist before downloading it.",
  "playlist.errorNoId": "This link doesn't name a playlist we can download.",
  "playlist.errorNoSelection": "Select at least one video to download.",
  "playlist.errorBusy": "A playlist download is already running.",

  // the question a watch?v=…&list=… link asks
  "mixedLink.title": "This link is part of a playlist",
  "mixedLink.videoChoice": "Just this video",
  "mixedLink.videoHint": "The one the link opens",
  "mixedLink.playlistChoice": "All {n} video|All {n} videos",
  // a listing we only hold the first hundred of is not all of it, so the
  // button counts what it will really download rather than promising all
  "mixedLink.playlistFirst": "The first {n} videos",
  "mixedLink.playlistHint": "Open the playlist",

  "error.imageNotVideo": "This is an image, not a video",
  "error.imageNotVideoDesc": "Only videos can be downloaded",
  "error.youtubeUrl": "Invalid YouTube URL",
  "error.pinterestUrl": "Invalid Pinterest URL",
  "error.tiktokUrl": "Invalid TikTok URL",
  "error.unavailable": "This video is not available for download",
  "error.infoFailed": "Failed to get video information",
  "error.tiktokBlocked":
    "TikTok blocked this request. Please try again in a moment",

  "validation.youtubeRequired": "Please enter a YouTube URL",
  "validation.youtubeInvalid": "Please enter a valid YouTube URL",
  "validation.pinterestRequired": "Please enter a Pinterest URL",
  "validation.pinterestInvalid": "Please enter a valid Pinterest URL",
  "validation.tiktokRequired": "Please enter a TikTok URL",
  "validation.tiktokInvalid": "Please enter a valid TikTok URL",

  "theme.toggle": "Toggle theme",

  "folder.updated": "Download folder updated!",
  "folder.updateFailed": "failed to update download folder",

  "cookies.count": "{n} cookie|{n} cookies",
  "cookies.title": "youtube cookies",
  "cookies.description":
    "youtube sometimes decides this machine looks like a bot, usually because of your network rather than anything you did. a cookie file from your own browser is how you tell it otherwise.",
  "cookies.privacy":
    "you sign in to youtube in your own browser, never to cliply. everything stays on this device, we never upload any of it, and you can delete it whenever you want.",
  "cookies.ytdlpCredit": "it's the standard process yt-dlp recommends.",
  "cookies.readGuide": "read their guide",
  "cookies.signedIn": "signed in",
  "cookies.howTo": "here's how to import them",
  // split so the count can sit between the halves, as it does in english
  "cookies.stillHere": "your file is still here",
  "cookies.stillHereRest":
    ", it just stopped working. nothing got deleted. grab a fresh export and import it over the top.",
  "cookies.importedToday": "imported today",
  "cookies.importedYesterday": "imported yesterday",
  "cookies.importedDaysAgo": "imported {n} day ago|imported {n} days ago",

  "cookies.step1": "install",
  "cookies.step1or": "(chrome) or",
  "cookies.step1firefox": "(firefox)",
  "cookies.step2": "open youtube in your browser and sign in",
  "cookies.step2note":
    "use a spare account if you have one. youtube has been known to ban accounts it catches using downloaders.",
  "cookies.step3": "in that same tab, go to",
  "cookies.step3note":
    "parks the tab somewhere youtube isn't handing out fresh cookies.",
  "cookies.copyHint": "click to copy",
  "cookies.copied": "copied, paste it there",
  "cookies.step4": "click the extension's icon, then hit",
  // the extension's own button, which it labels in english whatever the browser
  "cookies.step4export": "export",
  "cookies.step4note":
    "up by your address bar, sometimes under the puzzle piece. saves a .txt to your downloads.",
  "cookies.step5": "close that youtube tab",
  "cookies.step5note":
    "youtube keeps refreshing cookies on open youtube tabs, and every refresh ages your export. closing it is what makes these last.",
  "cookies.step6": "import that file here",

  "cookies.importing": "importing…",
  "cookies.replace": "replace…",
  "cookies.tryAgain": "try again…",
  "cookies.import": "import cookies…",
  "cookies.testing": "testing…",
  "cookies.test": "test",
  "cookies.remove": "remove",

  "cookies.footerSignedIn":
    "youtube rotates these out eventually. when it does, cliply will say so right here.",
  "cookies.footer":
    "nothing here is sent anywhere. the file only ever goes to youtube, from your own machine.",

  "cookies.imported": "cookies imported",
  "cookies.importedDesc": "youtube will see you as signed in from now on.",
  "cookies.notSignedIn": "imported, but not signed in",
  "cookies.notSignedInDesc": "these cookies won't sign you in.",
  "cookies.importFailed": "couldn't import that file",
  "cookies.importFailedDesc": "couldn't import cookies",
  "cookies.turnedDown": "youtube turned these down",
  "cookies.lookFine": "cookies look fine",
  "cookies.notUsable": "cookies aren't usable",
  "cookies.testFailed": "couldn't test the cookies",
  "cookies.removeFailed": "couldn't remove the cookies",
  "cookies.removeFailedDesc": "they're still on this machine.",
  "cookies.copyFailed": "couldn't copy that",
  "cookies.copyFailedDesc":
    "type youtube.com/robots.txt into that tab instead.",

  "toast.overwhelmed": "we're overwhelmed",
  "toast.openFolder": "Open Folder",
  "toast.report": "report",
  "toast.fixWithCookies": "fix with cookies",
  "toast.botCookies":
    "signing in with a throwaway account usually clears this.",
  "toast.botGeneric": "this site wants us to prove we're not a bot.",

  "download.startingAudio": "Starting audio download...",
  "download.startingVideo": "Starting video download...",
  "download.audioProgress": "Downloading audio... {percent}%",
  "download.videoProgress": "Downloading video... {percent}%",
  "download.audioCompleted": "Audio download completed!",
  "download.videoCompleted": "Video download completed!",
  "download.saved": "Saved: {filename}",
  "download.audioFailed": "Audio download failed",
  "download.videoFailed": "Video download failed",
  // the one-button platforms, which do not say which kind of download it was
  "download.failed": "Download failed",
  "download.wentWrong": "Something went wrong. You can send us the details.",
  "download.startFailed": "Failed to start download: {message}",
  "download.cancelled": "Download cancelled",
  "download.audioCancelled": "Audio download cancelled",
  "download.videoCancelled": "Video download cancelled",
  "download.complete": "Download complete!",
  "download.video": "Download Video",
  "download.audio": "Download Audio",
  "download.inProgress": "Downloading...",
  "download.mergeHint": "Video and audio will be merged automatically",
  "download.audioHint":
    "Audio will be downloaded with the selected time range and format",

  /**
   * the panel on the right edge: every download this install has started, and
   * what each row offers to do about it
   *
   * the chip beside a title is assembled from the request rather than kept as
   * a sentence, so a playlist's count reads through `playlist.videoCount` and
   * an audio mode through the `format.*` names the dropdown already uses. only
   * the two platform names are here, because nothing else in the app had them
   * as words of their own.
   */
  "downloads.title": "Downloads",
  "downloads.toggle": "Show downloads",
  /**
   * the label under the one number at the top of the panel
   *
   * both forms are the same sentence in english, and it is still written as a
   * plural: `ru.ts` is typed against this file, so the russian - which does
   * decline - only gets its three forms if the key is plural here.
   */
  "downloads.mediaDownloaded": "media downloaded|media downloaded",
  "downloads.clearHistory": "Clear history",
  // the middle of an empty list. it says nothing about downloads: the lifetime
  // number above it has already said that, and this is the list speaking
  "downloads.nothingToShow": "Nothing to show",
  // a row whose title main never learned, which is any download started from a
  // link that failed before the lookup answered
  "downloads.untitled": "Untitled",
  "downloads.queued": "Queued",
  "downloads.cancelled": "Cancelled",
  "downloads.interrupted": "Interrupted",
  // a playlist's position inside its own run: "3 of 12"
  "downloads.itemsProgress": "{done} of {total}",
  "downloads.retry": "Retry",
  "downloads.retryUnavailable":
    "We didn't keep enough about this one to start it again",
  "downloads.retryFailed": "Couldn't start that download again",

  "card.tabVideo": "Video Download",
  "card.tabAudio": "Audio Only",
  "card.videoIntro": "Download video with automatically paired audio",
  "card.audioIntro": "Extract audio from the video with custom time range",
  "card.summary": "Download Summary",
  "card.uploader": "Uploader:",
  "card.duration": "Duration:",
  "card.size": "Size:",
  "card.format": "Format:",
  "card.language": "Language:",
  "card.timeRange": "Time Range:",
  "card.videoQuality": "Video Quality:",
  "card.audioTrack": "Audio Track:",
  "card.bestAvailable": "Best available",
  "card.preciseCut": "Precise Cut:",
  "card.enabled": "Enabled",
  "card.disabled": "Disabled",
  "card.preciseCutHint": "Turn off for faster download but less precise cuts",
  "card.pinterestSubtitle": "Best available quality, saved as MP4.",
  "card.tiktokSubtitle": "Best available quality, saved as MP4. No watermark.",

  "dropdown.videoQuality": "Video Quality",
  "dropdown.videoQualityPlaceholder": "Select video quality...",
  "dropdown.audioFormat": "Audio Format",
  "dropdown.audioFormatPlaceholder": "Select audio format...",
  "dropdown.audioLanguage": "Audio Language",
  "dropdown.audioLanguagePlaceholder": "Select audio language...",
  "dropdown.selected": "Selected:",
  "dropdown.plusBestAudio": "+ best audio",
  "dropdown.original": "Original",
  "dropdown.noVideoStreams":
    "This link has no video streams to download, only audio. The Audio Only tab still works.",

  // the container names are the same word everywhere; they sit in the
  // dictionary only so the row beside them can be typed as a key
  "format.mp3": "MP3",
  "format.m4a": "M4A",
  "format.mp3Detail": "Converted · plays everywhere",
  "format.m4aDetail": "AAC · converted",
  "format.originalDetail": "Source quality, no re-encode · usually WEBM/Opus",

  "time.selection": "Time Range Selection",
  "time.range": "Time Range",
  "time.start": "Start Time",
  "time.end": "End Time",
  "time.selectedDuration": "Selected duration:",
  "time.helper": "Use MM:SS or HH:MM:SS format. Max duration: {max}",
  "time.helperShort": "Format: MM:SS or HH:MM:SS • Max duration: {max}",
  "time.invalid": "Invalid time range",
  "time.startNegative": "Start time cannot be negative",
  "time.endExceeds": "End time exceeds video duration",
  "time.endBeforeStart": "End time must be greater than start time",

  // the noun a progress line is about, interpolated into the lines below
  "media.video": "video",
  "media.audio": "audio",
  "progress.downloading": "Downloading {label}",
  "progress.processing": "Processing {label}",
  "progress.startingUp": "Starting up",
  // three downloads run at a time; this one is next in line
  "progress.queued": "Waiting its turn",
  "progress.trimming": "Progress isn't reported while trimming",
  "progress.stop": "Stop",
  "progress.stopTitle": "Stop this download",
  // what a bar with no position tells assistive tech
  "progress.working": "Working",

  "community.homePrompt": "got an idea for cliply?",
  "community.homeLink": "come chat on discord",
  "feedback.title": "help shape cliply",
  "feedback.subtitle": "get help, share ideas, see what's next.",
  "feedback.cta": "join discord",
  "feedback.alternative": "send feedback",

  "layout.downloadsAt": "Downloads stored at",
  "layout.concurrentNote":
    "Multiple downloads supported, performance may vary with concurrent downloads.",

  "thumb.unavailable": "Thumbnail unavailable",
  "thumb.viewOn": "View on {name}",
  "thumb.openFailed": "Could not open {name} link",
  "player.cantDisplay": "Can't display video",

  // version numbers and release notes are data, so they stay where they are
  "update.available": "Update Available",
  "update.macManual": "Version {version} requires manual download on Mac",
  "update.download": "Download",
  "update.downloadingTitle": "Update Downloading",
  "update.autoDownloading":
    "Version {version} is downloading automatically in the background",
  "update.readyToDownload": "Version {version} is ready to download",
  "update.upToDate": "App is up to date",
  "update.upToDateDesc": "You're running the latest version",
  "update.progress": "Downloading Update: {percent}%",
  "update.inBackground": "Downloading in background...",
  "update.readyToInstallToast": "Update Ready to Install!",
  "update.downloadedDesc":
    "Version {version} has been downloaded successfully. It will install when you close the app.",
  "update.installNow": "Install Now",
  "update.checking": "Checking for updates...",
  "update.error": "Update Error",
  "update.preparing": "Preparing download...",
  "update.preparingDesc": "Initializing update download",
  "update.started": "Download Started",
  "update.startedDesc":
    "Update is downloading in the background. You can continue using the app.",
  // title case, unlike the download card's own "Download failed"
  "update.downloadFailed": "Download Failed",
  "update.downloadFailedDesc": "Failed to download update",
  "update.checkConnection":
    "Please try again or check your internet connection",
  "update.installing": "Installing Update",
  "update.installingDesc": "The app will close and reopen with the new version",
  "update.installFailed": "Installation Failed",
  "update.installFailedDesc": "Please try downloading the update again",

  "update.cardDownloading": "Downloading Update",
  "update.cardProgress": "Version {version} • {percent}% complete",
  "update.cardReady": "Update Ready",
  "update.cardReadyDesc": "Version {version} is ready to install",
  "update.installRestart": "Install & Restart",
  "update.tryAgain": "Try Again",
  "update.importantUpdates": "Check for Important Updates",

  "update.macDesc":
    "We can't auto-update on Mac. Click 'Learn Why' to find out more.",
  "update.newVersion": "A new version of Cliply is available.",
  "update.version": "Version {version}",
  "update.released": "Released {date}",
  "update.later": "Later",
  "update.learnWhy": "Learn Why",
  "update.downloadFromGithub": "Download from GitHub",
  "update.downloadUpdate": "Download Update",
  "update.readyToInstall": "Update Ready to Install",
  "update.readyToInstallDesc":
    "The update has been downloaded and is ready to install. The app will restart automatically.",
  "update.whenReady": "Ready to install when you're ready",

  // only the dialog's own chrome. the issue this sends is written in english,
  // because the maintainers who read it are
  "report.title": "Report an issue",
  "report.description":
    "This opens a pre-filled draft issue on GitHub in your browser. Look it over there, then publish it when you're ready.",
  "report.whatWentWrong": "What went wrong",
  "report.yourSetup": "Your setup, attached as-is",
  "report.technicalDetails": "Technical details we'll attach",
  "report.show": "show",
  "report.notes": "Anything you were doing when it broke?",
  "report.notesPlaceholder": "Optional, but it helps us track it down faster.",
  "report.includeLink": "Include the link I was downloading",
  "report.notNow": "Not now",
  "report.openOnGithub": "Open on GitHub",
  "report.opening": "Opening GitHub",
  "report.trimmed":
    "We trimmed the logs to fit. The full report is on your clipboard.",
  "report.reviewIt": "Review the pre-filled issue and hit submit.",
  "report.browserFailed": "Couldn't open your browser",
  "report.browserFailedDesc":
    "The full report is on your clipboard. Paste it at github.com/Cliply/Cliply/issues/new",

  // main owns which download counts as a milestone, so the number is data
  "support.title": "that's {n} downloads",
  "support.description":
    "cliply is free, has no ads, and doesn't track you. it's built and kept working by one person in their spare time, mostly against youtube changing things on purpose.",
  "support.ask": "if it saved you some time, a coffee helps.",
  "support.decline": "no thanks"
} as const

export type Key = keyof typeof en
