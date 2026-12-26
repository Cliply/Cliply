// the renderer's end of telemetry.
//
// nothing here decides whether anything is sent: the main process owns the
// opt-out gate, the per-event property allowlist and the redaction, and this
// side is the least-trusted caller by construction. what it does owe the other
// end is values it will accept - a label outside the validator's grammar is
// dropped behind a console.warn that production never surfaces, so a wrong one
// is invisible in the field rather than loud.
//
// the value sets below are therefore mirrors of specific main-process code, and
// each is noted with what it mirrors. src/main/services/analytics/schema.js is
// where they are declared, and src/main/services/analytics.js is the boundary
// that enforces them.

import type { AudioMode, PlaylistInfoResponse, TimeRange } from "@/lib/api"
import { detectPlatform } from "@/lib/validation"

type AnalyticsValue = string | number | boolean

export type AnalyticsProperties = Record<
  string,
  AnalyticsValue | null | undefined
>

/**
 * fire-and-forget telemetry
 *
 * never throws into the ui and never waits: a measurement that can break the
 * thing it measures is worse than no measurement.
 *
 * @param event - one of the four events the main handler accepts
 * @param properties - the bag; an absent value is left out rather than nulled
 */
export function track(
  event: string,
  properties: AnalyticsProperties = {}
): void {
  try {
    const sendable: Record<string, AnalyticsValue> = {}

    // main skips a null in silence, so sending one costs nothing there - but a
    // bag that says null claims we looked and found nothing, which is not what
    // an absent property means. `false` and `0` are values and stay.
    for (const [key, value] of Object.entries(properties)) {
      if (value === null || value === undefined) continue
      sendable[key] = value
    }

    window.electronAPI?.analytics?.track(event, sendable)?.catch(() => {})
  } catch {
    // telemetry must never break the ui
  }
}

/**
 * how long the media runs, as a label rather than a measurement
 *
 * the exact second is needlessly identifying - a duration and a platform is
 * most of a fingerprint for one video - and the question these answer is what
 * length of thing people take, which a bucket answers just as well.
 */
const DURATION_BUCKETS = [
  { under: 60, label: "<1 min" },
  { under: 300, label: "1-5 min" },
  { under: 1200, label: "5-20 min" },
  { under: 3600, label: "20-60 min" },
  { under: Number.POSITIVE_INFINITY, label: ">60 min" }
] as const

// exported so a bucket added above has to be added to the payload fixture the
// main suite validates, rather than discovered as a silent drop in production
export const DURATION_BUCKET_LABELS = DURATION_BUCKETS.map(
  (bucket) => bucket.label
)

/**
 * @param seconds - the media's duration, if anything reported one
 * @returns a bucket label, or null when there was nothing to bucket
 */
export function durationBucket(
  seconds: number | null | undefined
): string | null {
  // a live stream, a pin with no duration, a mapper that returned nothing.
  // "unknown" is not a bucket label - the validator's grammar wants a digit or
  // a comparison first - so absence is reported by leaving the property out
  if (
    typeof seconds !== "number" ||
    !Number.isFinite(seconds) ||
    seconds <= 0
  ) {
    return null
  }

  return (
    DURATION_BUCKETS.find((bucket) => seconds < bucket.under)?.label ?? null
  )
}

/**
 * how long a metadata lookup took, as a label rather than a raw millisecond
 * count. matches BUCKET_PATTERN in src/main/services/analytics/schema.js.
 */
const LOAD_MS_BUCKETS = [
  { under: 1000, label: "<1s" },
  { under: 3000, label: "1-3s" },
  { under: 8000, label: "3-8s" },
  { under: 20000, label: "8-20s" },
  { under: Number.POSITIVE_INFINITY, label: ">20s" }
] as const

export const LOAD_MS_BUCKET_LABELS = LOAD_MS_BUCKETS.map(
  (bucket) => bucket.label
)

export function loadMsBucket(
  elapsedMs: number | null | undefined
): string | null {
  if (
    typeof elapsedMs !== "number" ||
    !Number.isFinite(elapsedMs) ||
    elapsedMs < 0
  ) {
    return null
  }

  return (
    LOAD_MS_BUCKETS.find((bucket) => elapsedMs < bucket.under)?.label ?? null
  )
}

/**
 * how many videos the pasted playlist holds, as a label rather than a count.
 *
 * bucketed for the same reason a duration is: the exact length of a list, next
 * to the platform and a locale, is close to naming which list it was. what the
 * question actually is - are these five-video mixtapes or three-hundred-video
 * channels - a bucket answers just as well.
 *
 * the boundaries are the ones this feature already has. 100 is the item cap
 * (PLAYLIST_MAX_ITEMS), so a playlist above it is one we could only ever list
 * part of; 5 separates a handful from a real list; and 25 is where the picker
 * stops fitting on a screen. no bucket is open at the bottom because a playlist
 * with nothing in it is never put on screen at all.
 */
const PLAYLIST_SIZE_BUCKETS = [
  { upTo: 5, label: "1-5 vids" },
  { upTo: 25, label: "6-25 vids" },
  { upTo: 100, label: "26-100 vids" },
  { upTo: Number.POSITIVE_INFINITY, label: ">100 vids" }
] as const

// exported for the same reason DURATION_BUCKET_LABELS is: a label added above
// has to be one the main process's bucket grammar accepts, and the fixture the
// main suite replays is where that is proved rather than discovered in the field
export const PLAYLIST_SIZE_BUCKET_LABELS = PLAYLIST_SIZE_BUCKETS.map(
  (bucket) => bucket.label
)

/**
 * @param info - the listing that is on screen, or about to be
 * @returns a bucket label, or null when there was nothing to bucket
 *
 * `count` is the playlist's true size and is what the question is about. it is
 * null when the platform does not report one - a channel feed paginates lazily
 * and never says - and then the rows that did come back are the only honest
 * answer available.
 */
export function playlistSizeBucket(
  info: Pick<PlaylistInfoResponse, "count" | "listed">
): string | null {
  const reported = typeof info.count === "number" ? info.count : 0
  const size =
    Number.isFinite(reported) && reported > 0 ? reported : info.listed

  if (typeof size !== "number" || !Number.isFinite(size) || size <= 0) {
    return null
  }

  return (
    PLAYLIST_SIZE_BUCKETS.find((bucket) => size <= bucket.upTo)?.label ?? null
  )
}

/**
 * the kinds of link people paste.
 *
 * these are ours to invent, and they are the shape of the link and never the
 * link. "playlist" is the one that paid for the rest: it is how often a link
 * carrying a video *and* a list gets pasted, which is the whole reason such a
 * link is now asked about instead of quietly taken as the video. what people
 * answer is a separate measurement, and not one this property can make.
 *
 * every value must also appear in PROPERTY_VOCABULARIES.url_kind
 * (services/analytics/schema.js) or it is dropped on arrival.
 */
export const URL_KINDS = {
  playlist: "playlist",
  shorts: "shorts",
  embed: "embed",
  shortLink: "short-link",
  video: "video"
} as const

// first match wins, and the order is the priority: a shorts link inside a
// playlist is reported as the playlist, because that is the surprising half
const URL_KIND_PATTERNS: [RegExp, string][] = [
  [/[?&]list=|\/playlist\b/i, URL_KINDS.playlist],
  [/\/shorts\//i, URL_KINDS.shorts],
  // youtube's /embed/ and /v/, and tiktok's /embed/ (anchored on youtube.com
  // for /v/ so an instagram user handle "@v" is not misread as an embed)
  [/(?:\/embed\/|youtube\.com\/v\/)/i, URL_KINDS.embed],
  // the redirect hosts: youtu.be, pin.it, vm/vt.tiktok.com and tiktok.com/t
  [
    /(?:^|\/\/)(?:www\.)?(?:youtu\.be|pin\.it|vm\.tiktok\.com|vt\.tiktok\.com)\//i,
    URL_KINDS.shortLink
  ],
  [/\btiktok\.com\/t\//i, URL_KINDS.shortLink]
]

const SUPPORTED_HOST_PATTERN =
  /(?:^|\.)(?:youtube\.com|youtu\.be|tiktok\.com|instagram\.com|pin\.it|pinterest\.[a-z]{2,3}(?:\.[a-z]{2})?)$/i

/**
 * whether a rejected input is a genuine http(s) link to a site Cliply does not
 * support (as opposed to random text, a supported link pasted in the wrong
 * platform tab, or an unsupported path on a supported domain).
 */
export function isUnsupportedSiteUrl(raw: string): boolean {
  const trimmed = raw.trim()
  if (!/^https?:\/\//i.test(trimmed)) return false

  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false
    }
    if (!parsed.hostname || !parsed.hostname.includes(".")) {
      return false
    }
    if (SUPPORTED_HOST_PATTERN.test(parsed.hostname)) {
      return false
    }
    return detectPlatform(trimmed) === null
  } catch {
    return false
  }
}

/**
 * @param url - what the user submitted, which never leaves the renderer
 * @returns one of URL_KINDS
 */
export function urlKind(url: string): string {
  const match = URL_KIND_PATTERNS.find(([pattern]) => pattern.test(url))

  // every url that reaches a call site has already passed its platform's
  // validator, so a shape none of the patterns place is a canonical link
  return match ? match[1] : URL_KINDS.video
}

/**
 * the quality of a video download, as the height the user picked
 *
 * main derives the same value for the same download's later events
 * (trackDownloadEvent in ipc-handlers.js), so the two can be joined on it.
 *
 * @param height - the menu row's height
 * @returns "1080p" and the like, or null for a height no row could produce
 */
export function videoQuality(height: number | null | undefined): string | null {
  if (typeof height !== "number" || !Number.isInteger(height)) return null

  // the validator takes two to four digits and a p (QUALITY_HEIGHT_PATTERN);
  // anything else would be dropped behind a warning nobody sees
  return height >= 10 && height <= 9999 ? `${height}p` : null
}

/**
 * the quality of an audio download.
 *
 * extractQuality maps the "original" mode to "original_audio"
 * (analytics-helpers.js) for the same download's later events, so passing
 * the mode through unmapped would split one download across two values.
 */
export const AUDIO_QUALITIES: Record<AudioMode, string> = {
  mp3: "mp3",
  m4a: "m4a",
  original: "original_audio"
}

export function audioQuality(mode: AudioMode): string {
  return AUDIO_QUALITIES[mode]
}

/**
 * the quality of a download from a platform that offers no choice at all
 *
 * pinterest and tiktok send no format id, so main's own falls back to the
 * platform name and extractQuality maps both of those to "best_available"
 * (analytics-helpers.js). the same download's later events say that, so
 * this one says it too.
 */
export const SIMPLE_QUALITY = "best_available"

/**
 * whether this download is really a segment
 *
 * mirrors normalizeTimeRange (ipc/validators.js), which throws away a range
 * that covers nothing: the store opens on {start: 0, end: 0}, and a truthiness
 * check here would report a trimmed download that main will run whole.
 */
export function isTrimmedRange(range: TimeRange | undefined): boolean {
  if (!range) return false

  const start = Number(range.start) || 0
  const end = Number(range.end) || 0

  return end > start
}
