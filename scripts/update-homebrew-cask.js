#!/usr/bin/env node
"use strict"

const fs = require("fs")
const path = require("path")

const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/
const SHA256_RE = /^[a-f0-9]{64}$/i

function updateHomebrewCaskContent(content, { version, sha256 }) {
  const cleanVersion = String(version || "").replace(/^v/, "").trim()
  const cleanSha = String(sha256 || "").trim().toLowerCase()

  if (!SEMVER_RE.test(cleanVersion)) {
    throw new Error(`Invalid cask version: "${version}"`)
  }
  if (!SHA256_RE.test(cleanSha)) {
    throw new Error(`Invalid SHA-256 digest: "${sha256}"`)
  }

  const versionPattern = /^(\s*version\s+)"[^"]+"/m
  const shaPattern = /^(\s*sha256\s+)"[^"]+"/m

  if (!versionPattern.test(content)) {
    throw new Error("Could not find version field in Homebrew cask")
  }
  if (!shaPattern.test(content)) {
    throw new Error("Could not find sha256 field in Homebrew cask")
  }

  let next = content
    .replace(versionPattern, `$1"${cleanVersion}"`)
    .replace(shaPattern, `$1"${cleanSha}"`)

  // Strip obsolete unsigned-app Gatekeeper / com.apple.quarantine caveats now
  // that macOS releases are Developer ID signed, notarized, and stapled.
  next = next.replace(
    /\n[ \t]*caveats <<~EOS[\s\S]*?com\.apple\.quarantine[\s\S]*?\n[ \t]*EOS[ \t]*(?=\n)/g,
    ""
  )

  // Declare auto_updates true so `brew upgrade` knows Cliply updates itself via Squirrel.Mac.
  if (!/^\s*auto_updates\s+true\b/m.test(next)) {
    if (/^([ \t]*)depends_on\b/m.test(next)) {
      next = next.replace(/^([ \t]*)(depends_on\b)/m, "$1auto_updates true\n$1$2")
    } else if (/^([ \t]*)app\s+"Cliply\.app"/m.test(next)) {
      next = next.replace(/^([ \t]*)(app\s+"Cliply\.app")/m, "$1auto_updates true\n\n$1$2")
    }
  }

  return next
}

function updateHomebrewCaskFile(filePath, { version, sha256 }) {
  const resolved = path.resolve(filePath)
  const original = fs.readFileSync(resolved, "utf8")
  const updated = updateHomebrewCaskContent(original, { version, sha256 })
  const changed = updated !== original

  if (changed) {
    fs.writeFileSync(resolved, updated, "utf8")
  }

  return { changed, filePath: resolved }
}

function parseArgs(argv) {
  const args = {}
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]
    if (token === "--file" && argv[i + 1]) {
      args.file = argv[++i]
    } else if (token === "--version" && argv[i + 1]) {
      args.version = argv[++i]
    } else if (token === "--sha256" && argv[i + 1]) {
      args.sha256 = argv[++i]
    }
  }
  return args
}

if (require.main === module) {
  const { file, version, sha256 } = parseArgs(process.argv.slice(2))
  if (!file || !version || !sha256) {
    console.error(
      "Usage: node scripts/update-homebrew-cask.js --file <path> --version <semver> --sha256 <64-hex>"
    )
    process.exit(1)
  }

  const { changed, filePath } = updateHomebrewCaskFile(file, {
    version,
    sha256
  })
  console.log(
    changed
      ? `Updated ${filePath} to ${version.replace(/^v/, "")}`
      : `${filePath} already up to date (${version.replace(/^v/, "")})`
  )
}

module.exports = {
  updateHomebrewCaskContent,
  updateHomebrewCaskFile
}
