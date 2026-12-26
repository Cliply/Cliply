/**
 * fetches the PO token payload into userData/pot, once, on demand
 *
 * only an install youtube has actually refused ever needs this, so it is not
 * in the installer: the ~86% who are never blocked download nothing, and the
 * ones who are pay for it at the moment it would help them. that is the same
 * bargain the engine already makes with userData/engine, and it lands the same
 * way - download, verify, unpack, atomic swap - through the same machinery.
 *
 * nothing here may ever fail an operation. the payload being absent is a state
 * the engine already handles: getPotPaths() returns null, buildCommonArgs()
 * omits the flags, and the user gets exactly today's behaviour. so every
 * failure in this file resolves to a reason rather than throwing.
 */

const fs = require("fs")
const fsp = fs.promises
const path = require("path")

const { createHttpClient, swapIn, removeQuietly } = require("./ytdlp-updater")
// the download digests as it streams, so there is nothing left to hash here
const { extractZip } = require("../utils/archive")

/**
 * the payload version, pinned.
 *
 * the plugin and the generator it drives are version-locked to each other - a
 * major mismatch is a hard refusal from the plugin - so they ship as one
 * artifact and share one version. that makes the lock unbreakable rather than
 * merely documented.
 */
const POT_VERSION = "2.0.2"

// alongside ffmpeg and deno, on the release tag that already holds them
const DEFAULT_BASE_URL =
  "https://github.com/Cliply/Cliply/releases/download/binaries"

/**
 * sha-256 of each published payload, keyed by asset name.
 *
 * pinned here rather than fetched beside the download: a checksum served from
 * the same place as the bytes it vouches for only proves the two agree. the
 * payload version is pinned in this file anyway, so its digest costs nothing
 * to pin next to it.
 *
 * an asset with no entry here is one nobody has published and digested yet,
 * and it is refused rather than fetched - see checksumFor(), and canInstall(),
 * which is that same question asked before a user is told a fix is coming.
 * the entries are therefore the whole list of platforms this feature works on:
 * build-pot-payload.yml publishes these targets, and an install on any
 * other platform declines quietly rather than trusting whatever answers the
 * url. adding a platform means publishing its payload and pinning it here, in
 * that order.
 */
const POT_CHECKSUMS = {
  "pot-2.0.2-darwin-arm64.zip":
    "e65f51c8d262afc6a17fb93ace552cae2c2578ebc1b388c9772ef086535d1e58",
  "pot-2.0.2-win32-x64.zip":
    "1db0c506401c22ae7b2ceb87b2c3b77624b1239df1c84e1b7a723d96e79522a5",
  "pot-2.0.2-linux-x64.zip":
    "acac34457957f15ae06410cee19217c708d468b0ba32ac53f6037fb0bf1d4f28"
}

// the payload is a node_modules tree; a slow connection needs room for ~70 mb
const INSTALL_TIMEOUT_MS = 10 * 60 * 1000

// what a finished install leaves behind, so a later refresh can read the
// version it is replacing without unpacking anything
const VERSION_MARKER = ".pot-version.json"

/**
 * which payload this machine needs
 *
 * one artifact per platform and architecture, because the token generator's
 * fake browser includes a native drawing engine - botguard probes canvas, so
 * it is more faithful to ship it than to drop it, and shipping it means the
 * tree stops being portable.
 *
 * @param {string} platform - process.platform
 * @param {string} arch - process.arch
 * @returns {string} asset name
 */
function payloadAssetFor(platform = process.platform, arch = process.arch) {
  return `pot-${POT_VERSION}-${platform}-${arch}.zip`
}

/**
 * the digest an asset must match, or null when we have not vouched for one
 * @param {string} asset - asset name
 * @returns {string|null} lowercase hex sha-256
 */
function checksumFor(asset) {
  // the override exists so a payload can be staged and verified before it is
  // published. it still has to match, so it is a different digest rather than
  // no digest
  const override = process.env.CLIPLY_POT_SHA256

  if (override) {
    return String(override).trim().toLowerCase()
  }

  return POT_CHECKSUMS[asset] || null
}

class PotInstaller {
  /**
   * @param {Object} options
   * @param {Object} options.engine - the yt-dlp engine, for its userData path
   * @param {Object} [options.http] - injected for tests
   */
  constructor({ engine, http = null } = {}) {
    this.engine = engine
    // built on the first download rather than here: one of these is
    // constructed at every launch and the overwhelming majority never fetch
    // anything at all
    this.http = http
    // the install in flight, so a user who retries three times while it runs
    // starts one download rather than three onto the same directory
    this.inFlight = null
  }

  getPotDir() {
    return path.join(this.engine.getUserDataPath(), "pot")
  }

  /**
   * whether there is a payload this machine could actually fetch
   *
   * the same question install() asks, answered without starting anything, so
   * that a caller can find out before telling the user a fix is on its way. a
   * platform nobody has published and digested a payload for gets no download
   * and no promise of one - see POT_CHECKSUMS.
   *
   * @returns {boolean} true when a published, vouched-for payload exists
   */
  canInstall() {
    return Boolean(checksumFor(payloadAssetFor()))
  }

  /**
   * whether the current pinned payload version is already installed
   *
   * a payload under userData/pot must also carry a matching VERSION_MARKER so
   * installs running an older pinned version (e.g. 1.3.2 after upgrading to
   * 2.0.2) refresh in place instead of staying pinned forever. a bundled copy
   * outside userData is treated as already installed.
   *
   * @returns {boolean}
   */
  isCurrentInstalled() {
    const current = this.engine.getPotPaths()

    if (!current) {
      return false
    }

    const potDir = this.getPotDir()
    if (path.resolve(path.dirname(current.pluginDir)) !== path.resolve(potDir)) {
      return true
    }

    return readInstalledVersion(potDir) === POT_VERSION
  }

  /**
   * make sure the payload is installed, fetching it if it is not
   *
   * safe to call on every refusal: an install that is already at POT_VERSION is
   * answered without touching the network, and one already running is joined
   * rather than started again. an older userData payload is replaced in place.
   *
   * @returns {Promise<Object>} {installed, reason} - never rejects
   */
  ensureInstalled() {
    if (this.inFlight) {
      return this.inFlight
    }

    // present already and at the current pinned version: the engine finds the
    // payload by looking for both halves of it, and the version marker ensures
    // older userData installs upgrade when POT_VERSION changes
    if (this.isCurrentInstalled()) {
      return Promise.resolve({ installed: true, reason: "already-installed" })
    }

    this.inFlight = this.install()
      .catch((error) => {
        // the contract for every caller: a payload that could not be fetched
        // leaves the app exactly as it was, so this is reported and swallowed
        console.warn("PO token payload install failed:", error.message)
        return { installed: false, reason: "install-failed", error: error.message }
      })
      .finally(() => {
        this.inFlight = null
      })

    return this.inFlight
  }

  /**
   * download, verify, unpack and swap the payload into place
   * @returns {Promise<Object>} {installed, reason}
   */
  async install() {
    const asset = payloadAssetFor()
    const expected = checksumFor(asset)

    if (!expected) {
      // nothing is published for this platform yet, or nobody has vouched for
      // what is. either way there is no version of this worth running
      console.warn(`no PO token payload is published for ${asset}`)
      return { installed: false, reason: "no-payload-published" }
    }

    const potDir = this.getPotDir()
    const parent = path.dirname(potDir)
    const workDir = path.join(parent, ".pot-download")
    const stagingDir = path.join(parent, ".pot-staging")

    const controller = new AbortController()
    const timeout = setTimeout(() => {
      console.warn("PO token payload download timed out, aborting")
      controller.abort()
    }, INSTALL_TIMEOUT_MS)

    if (typeof timeout.unref === "function") {
      timeout.unref()
    }

    try {
      // a previous attempt that died mid-flight leaves temp dirs behind,
      // including legacy version-suffixed ones (.pot-download-1.3.2, etc.)
      await removeQuietly(workDir)
      await removeQuietly(stagingDir)
      await cleanupLegacyPotTempDirs(parent)
      await fsp.mkdir(workDir, { recursive: true })

      const base = process.env.CLIPLY_POT_BASE_URL || DEFAULT_BASE_URL
      const zipPath = path.join(workDir, asset)
      const signal = controller.signal

      if (!this.http) {
        this.http = createHttpClient()
      }

      const digest = await this.http.download(`${base}/${asset}`, zipPath, {
        signal
      })

      if (digest !== expected) {
        console.warn(`PO token payload checksum mismatch: ${digest} != ${expected}`)
        return { installed: false, reason: "checksum-mismatch" }
      }

      await extractZip(zipPath, stagingDir, { signal })

      // both halves or nothing. the engine treats a payload with only one of
      // them as absent, so an archive that unpacked to something else would
      // otherwise install silently and never be used
      if (!(await hasBothHalves(stagingDir))) {
        return { installed: false, reason: "payload-layout-unexpected" }
      }

      await writeVersionMarker(stagingDir, asset)

      // replacing an existing payload in place can race a running yt-dlp/deno
      // process reading from userData/pot, so serialize the swap behind the
      // engine gate when upgrading. a fresh install has nothing on disk yet
      // that an active download could be reading.
      const replacingExisting = fs.existsSync(potDir)
      let releaseGate = null

      if (
        replacingExisting &&
        this.engine.gate &&
        typeof this.engine.gate.tryAcquireWrite === "function"
      ) {
        releaseGate = this.engine.gate.tryAcquireWrite()
        if (!releaseGate) {
          return { installed: false, reason: "busy" }
        }
      }

      try {
        await swapIn(stagingDir, potDir)
      } finally {
        if (releaseGate) {
          releaseGate()
        }
      }

      console.log(`installed the PO token payload (${asset})`)
      return { installed: true, reason: "installed" }
    } finally {
      clearTimeout(timeout)
      // the zip is never needed again, and staging only survives as potDir
      await removeQuietly(workDir)
      await removeQuietly(stagingDir)
    }
  }
}

// the two directories the engine's getPotPaths() insists on
async function hasBothHalves(root) {
  for (const half of ["plugin", "server"]) {
    try {
      const stats = await fsp.stat(path.join(root, half))
      if (!stats.isDirectory()) return false
    } catch {
      return false
    }
  }

  return true
}

async function cleanupLegacyPotTempDirs(parent) {
  try {
    const entries = await fsp.readdir(parent)
    await Promise.all(
      entries
        .filter((name) => /^\.pot-(?:download|staging)-/.test(name))
        .map((name) => removeQuietly(path.join(parent, name)))
    )
  } catch {
    // parent may not exist yet on first run
  }
}

function readInstalledVersion(potDir) {
  try {
    const raw = fs.readFileSync(path.join(potDir, VERSION_MARKER), "utf8")
    const parsed = JSON.parse(raw)
    return typeof parsed?.version === "string" ? parsed.version : null
  } catch {
    return null
  }
}

/**
 * record what was installed, for whoever has to replace it later
 *
 * written into the staging directory rather than beside it, so it moves into
 * place with the payload it describes and cannot outlive it
 */
async function writeVersionMarker(stagingDir, asset) {
  await fsp.writeFile(
    path.join(stagingDir, VERSION_MARKER),
    JSON.stringify({ version: POT_VERSION, asset }, null, 2),
    "utf8"
  )
}

module.exports = {
  PotInstaller,
  payloadAssetFor,
  VERSION_MARKER,
  // exported for tests - "an asset nobody vouched for is refused" has no seam
  // once every shipping platform has a digest, and it is the guard that keeps
  // an unpublished platform from fetching whatever answers the url
  POT_CHECKSUMS
}
