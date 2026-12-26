# privacy

_last updated: december 26, 2026_

hey. quick note on what cliply does (and doesn't) know about you.

cliply started as a weekend project. it's free, open source, and we built it because we wanted a clean little app to grab videos without ads, bloat, or shady sites. that same idea carries over to privacy: we collect as little as possible, we tell you exactly what it is, and we don't sell it.

## the short version

- no logins. no accounts. no email. no ads.
- we don't see the urls you paste, and no event has a field for a video title or a filename.
- your downloads go **directly** from the source (youtube, pinterest, tiktok, instagram) to your disk. nothing passes through our servers. we don't even run one.
- local media formatting, compression, trimming, audio extraction, and gif creation run **100% locally** on your machine using bundled ffmpeg and ffprobe.
- we do send a small amount of usage data, so we can spot bugs and keep the app working. one click turns it off. details below.

## how the sending works

there is exactly one place in the app that can send telemetry: [`src/main/services/analytics.js`](src/main/services/analytics.js). every event goes through it, including the ones the interface raises. (the app does use the network for other things — fetching your download from youtube, checking whether yt-dlp needs updating — but neither of those routes through here, and neither carries any of the events below.)

that file holds a list of every event name, and for each name every property it is allowed to carry. anything not on the list is thrown away on your machine, before it goes anywhere — not filtered later, not filtered on a server. each property is then checked against the kind of value it is meant to be: a yes/no, a number, a name from a fixed list, a version number, or a pre-computed range like `1-5 min`. a value that doesn't fit is dropped and the event goes without it.

that's what makes the list below a complete list rather than a summary of one. adding anything to it takes a deliberate edit to that file.

## what rides on every event

- **a random install id** — a dice roll made on first launch, not derived from you or your machine. it is persistent, though: it lives in a settings file in your home folder (`~/.config/app-data-7c4f/settings.json`), outside the app itself, so it survives updates *and* an uninstall-and-reinstall. [what that actually means](#what-the-install-id-actually-is) is worth a section of its own, below.
- the app version
- your operating system, its version, and your cpu type (`darwin`, `25.5.0`, `arm64`)
- your system language (`en-GB`)
- the version of yt-dlp the app is running
- whether the local javascript runtime (`deno_present`) and youtube proof-of-origin helper (`pot_provider`) are installed on the machine, as yes/no flags
- whether the event came from a released build or from a developer's own machine — the literal word `production` or `development`, and nothing else. it's there so our own test runs don't get counted as yours
- **country, region and city, worked out from your ip address.** the app never sends the address itself — posthog reads it off the connection, resolves the location, and the project is configured to discard the address rather than store it.

## what we send, event by event

**the app started** (`app_launched`)

- whether this was the very first launch
- which app version you were on before, if you've run it before
- whether your cookie jar currently holds a signed-in youtube session (`cookies_signed_in`, yes/no)

**you pasted a link** (`url_submitted`)

- which site — one of `youtube`, `tiktok`, `pinterest`, `instagram`, or `unsupported` for anything else
- the _shape_ of the link: `video`, `shorts`, `playlist`, `short-link` or `embed`. **never the link.**

**the app looked the media up** (`media_info_loaded`, `media_info_failed`)

- which site
- roughly how long the lookup took, as a range (`<1s`, `1-3s`, `3-8s`, `8-20s`, `>20s`)
- roughly how long the video is, as a range (`1-5 min`)
- how many formats were on offer, as a count
- for youtube: whether a signed-in cookie jar was attached (`used_cookies`, yes/no), so we can measure whether cookies reduce youtube bot refusals
- for a playlist: roughly how many videos are in it, as a range (`6-25 vids`). never its title, never its id, never a single one of its videos
- if it failed: what kind of error it was, which step it happened at, and the error text — see [the one free-text field](#the-one-free-text-field)

**you answered the question about an ambiguous link** (`playlist_prompt_answered`)

- which you picked, the literal word `video` or `playlist`, when a link named a video *and* the playlist it sits in
- roughly how many videos were in that playlist, as the same range as above

closing the question without answering sends nothing at all.

**you clicked the "playlists" link under the box** (`playlist_hint_clicked`)

- which site, which is always `youtube` here. the playlist that link drops in the box is one we picked and ship with the app, so there is nothing about it worth sending you back to us

**a download started, finished, failed or was cancelled** (`download_started`, `download_completed`, `download_failed`, `download_cancelled`)

- which site
- video or audio, and for audio which mode (`mp3`, `m4a`, `original`)
- the quality you picked (`1080p`, `128kbps`, `best_available`)
- whether you trimmed it
- for youtube, on finish or failure: whether a signed-in cookie jar was attached (`used_cookies`, yes/no)
- on finish: the file size in mb, roughly how long it took and roughly how fast it ran — the last two as ranges, never exact times
- on failure or cancel: how far it had got, as a percentage
- on failure: what kind of error, which step, and the error text — see below
- for a playlist, on every one of those four: that it was a playlist. plus, at the start, how many videos you ticked; on finish, how many were saved, how many were already on disk from a previous run, how many were skipped and how many there were in total; and on failure or cancellation, how many had been saved by then and how many there were in total. counts and nothing else: no playlist title, no video titles, no folder name

**a note on the playlist counts.** a playlist is one download of many videos, so these are counts of *this run*, not a list of what is in your library: `8 saved, 2 already downloaded, 1 skipped of 11`.

a cancelled or failed playlist reports two of those numbers rather than none, and it is worth being exact about why: cancelling after six of nine videos leaves those six on your disk, so `6 saved of 9` is what happened, and reporting nothing would be reporting something untrue. those two events say nothing about reuse or skips, because a run that was killed or that broke halfway never reached the videos behind the break, and counting them as skipped would be a guess.

the size of the playlist itself is the one figure that is rounded into a range rather than sent exactly, because an exact length sits closer to naming which playlist it was. a playlist download reports neither a file size nor a speed, because the only file it could point at is whichever video happened to finish last.

**the download engine looked after itself** (`engine_seeded`, `engine_updated`, `engine_update_failed`)

- yt-dlp version numbers, before and after
- a short reason code for what it did or didn't do — `busy`, `up-to-date`, `checksum-mismatch`, and about twenty others
- if an update failed: the error text — see below

**the app checked for its own updates** (`app_update_available`, `app_update_downloaded`, `app_update_failed`, `app_update_action`)

- the version number on offer (`to_version`), how that platform receives updates (`auto`, `manual_mac`, or `manual_deb`), and what triggered the check (`startup`, `periodic`, or `manual`)
- if a check or download failed: which step failed (`check`, `download`, `install`) and a fixed error code (`network`, `checksum`, `permission`, `signature`, or `unknown`). **no urls, paths, or free-text error messages.**
- if you interacted with the update prompt: which button you clicked (`install_now`, `manual_download`, `release_notes`, or `dismiss`)

**you imported cookies** (`cookies_imported`)

- whether the import worked, whether the file turned out to have youtube cookies in it, and whether those cookies sign you in

**you used the local media formatter** (`local_media_opened`, `local_media_open_failed`, `local_export_started`, `local_export_completed`, `local_export_failed`, `local_export_cancelled`, `local_export_output_action`)

- how the file entered the formatter (`picker`, `drop`, or `download_bridge`), whether it was `video` or `audio`, and coarse ranges for duration (`1-5 min`) and file size (`25-100 MB`)
- if opening failed: a fixed error code (`PROBE_FAILED`, `SOURCE_INVALID`, etc.) and nothing else
- when you export: which tool and preset you picked (`convert`, `compress`, `audio`, `extract_audio`, `gif`; presets like `mp4`, `hevc`, `10mb`, `25mb`, `mp3`, `crisp`), the encoder strategy (`copy`, `hardware`, `software`, `two_pass`, `palette`), and yes/no flags for trimming, muting, and whether a hardware encode fell back to software
- on finish: coarse size ranges before and after, a compression savings range (`30-60%`), and how long the export took as a range (`5-15s`)
- on failure or cancel: how far it got as a percentage, an elapsed range, and (on failure) a fixed error code (`GIF_TOO_LONG`, `OUTPUT_SPACE`, `EXPORT_FAILED`, etc.). **none of the local formatter events carry `error_message`, filenames, or file paths.**
- after export: whether you revealed the output in your folder (`reveal`) or dragged it straight into another app (`drag_out`)

**the app asked you for a coffee** (`support_prompt_shown`, `support_prompt_clicked`)

- which milestone it was: the number of finished downloads that made the prompt appear, so we can tell whether the later asks are worth keeping. the second event says you pressed the button, nothing about what happened after

that's the whole list of what *we* send. the posthog library adds a little of its own on top: which sdk and version delivered the event (`$lib`, `$lib_version`), a one-off random id for the event itself, the time it happened, and the location worked out from your ip described above.

## the one free-text field

three of those events can carry `error_message`: the raw text from yt-dlp, ffmpeg or node when something breaks. it's there because a failure nobody can read is a failure nobody can fix.

it's the only thing the app sends that isn't a number, a yes/no or a value from a fixed list, so it's treated as suspect. before it can leave your machine it is stripped of:

- urls, of any scheme
- yt-dlp media, playlist and channel identifiers (`[youtube] <id>:`)
- file paths — your home folder, windows drive letters, network shares
- filenames, including ones written in non-latin scripts
- email addresses
- ip addresses and mac addresses
- anything that looks like a token, api key, password or cookie value
- anything the message itself put in quotes, which is usually the name of the thing that went wrong

and then it is checked a second time. if anything path-shaped, address-shaped or identity-shaped is _still_ standing after all that, the whole message is thrown away and the literal text `[redacted]` is sent in its place.

**the honest limit.** the scrubbing works on shapes, and a plain run of words has no shape. `~/My Holiday Video` comes out the other side as `[path] Holiday Video` — the path went, the words next to it didn't. nothing in cliply today puts a bare name into an error message (yt-dlp, ffmpeg and node all name a full path, and a full path is taken whole), but the scrubber can't rule it out for good.

so, stated exactly rather than rounded up: **no event has a field for a video title, and the one free-text field is scrubbed of every shape we can name and refused outright if anything is left — we can't promise a stray word never rides along inside it.** that floor is pinned as a test in [`tests/analytics-pii-guard.test.js`](tests/analytics-pii-guard.test.js) so it stays visible instead of quietly drifting.

## what we do NOT collect

- your name, your email, or any account — there is no login here, so there is nothing of that sort to attach an event to
- the urls you paste
- video titles — no event has a property for one, and one can't be added without a deliberate edit to the allow-list
- filenames, or anything about the contents of your downloads folder
- your ip address as a stored field
- any browsing activity outside of cliply

what we *do* have is the random install id and the coarse location that ride on every event. that pair is not your name, but it is persistent and it is yours, so it gets its own section rather than a footnote.

## opting out

open the **Tools** menu and untick **"Send usage data"**. sending stops the moment you click, and the choice is remembered for next time. if the preference can't be written to disk for some reason, the app says so rather than quietly letting it come back on.

cliply is open source, so if you'd rather the telemetry weren't in the binary at all, flip `ANALYTICS_CONFIG.ENABLED` to `false` in [`src/main/utils/constants.js`](src/main/utils/constants.js) and build your own copy:

```bash
npm run dist:mac
# or dist:win / dist:linux
```

## where your downloads go

straight from the video platform to your computer. we don't proxy, cache, or touch the file. the app is just a friendly wrapper around yt-dlp and ffmpeg, both of which run locally.

## where the analytics data lives

with [posthog](https://posthog.com), on their **united states** cloud (`us.i.posthog.com`). their own privacy policy is at <https://posthog.com/privacy>.

so the data *is* shared, in the plain sense of the word: posthog receives it, stores it and processes it on our behalf. they are the only company besides us who sees it. we don't sell it, and we won't hand it to anyone else — that one is a promise about how we intend to run this, not something the source code can demonstrate. what the code can show you is the list above, and it does.

how long events are kept is a retention setting on that posthog project rather than something the app decides.

## what the install id actually is

worth being precise about, because it's the one persistent thing in here.

it is a random uuid: a dice roll made on first launch, not derived from your name, your hardware, your account or anything else about you. but it doesn't change. it survives app updates, and because it lives in `~/.config/app-data-7c4f/settings.json` rather than inside the app bundle, it survives an uninstall and reinstall too. every event carries it, next to a country, region and city.

which means: there is nothing on our side to look it up against — no account, no email, no name — and it *does* tie one installation's events to each other over time. that's the honest shape of it: pseudonymous rather than anonymous. we'd rather say that than call it anonymous and let you find out.

if you want a fresh one, delete `~/.config/app-data-7c4f/settings.json`. the app rolls a new id on the next launch and doesn't link it to the old one. what that does **not** do is reach backwards — events already sent sit in posthog under the old id, and deleting the file doesn't touch them; they stay until the retention window expires. if what you want is for nothing further to be sent, the Tools menu toggle above is the thing that does that.

## your rights

we hold no name, no email and no account, so there is no profile here to look up or export — nothing on our side that a request could be matched against, which is a limitation as much as it is a protection. the one handle that exists is the install id, and it's in that settings file if you want to read it. if you'd like the events already filed under it dealt with, or anything here is on your mind, ping us and we'll do what we can.

## changes to this page

if we ever change what the app collects, we'll update this file and bump the date at the top. cliply's open source, so every change is visible in the commit history too.

## say hi

questions, worries, or just want to say hello? open an issue on [github](https://github.com/cliply/cliply) or drop a line at [cliply.space/hey](https://cliply.space/hey).

thanks for using cliply.
