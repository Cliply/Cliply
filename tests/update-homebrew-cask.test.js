const fs = require("fs")
const os = require("os")
const path = require("path")
const {
  updateHomebrewCaskContent,
  updateHomebrewCaskFile
} = require("../scripts/update-homebrew-cask")

const SAMPLE_CASK = `cask "cliply" do
  arch arm: "arm64"

  version "0.4.1"
  sha256 "3f5a8bc2285d3ed3c00b1d3d6c07fd342d6787e6ec78dade8b805f25c0418e9a"

  url "https://github.com/Cliply/Cliply/releases/download/v#{version}/Cliply-#{version}-#{arch}.dmg"

  depends_on arch: :arm64
  depends_on macos: ">= :ventura"

  app "Cliply.app"

  caveats <<~EOS
    Cliply is not signed with an Apple Developer certificate yet.
    If macOS blocks the first launch with a Gatekeeper warning, clear the quarantine attribute once:
      xattr -rd com.apple.quarantine /Applications/Cliply.app
  EOS
end
`

const VALID_SHA = "A".repeat(64)

describe("update-homebrew-cask", () => {
  test("updates version (stripping leading v) and lowercases sha256", () => {
    const result = updateHomebrewCaskContent(SAMPLE_CASK, {
      version: "v0.5.0",
      sha256: VALID_SHA
    })

    expect(result).toContain('  version "0.5.0"')
    expect(result).toContain(`  sha256 "${VALID_SHA.toLowerCase()}"`)
    expect(result).toContain(
      'url "https://github.com/Cliply/Cliply/releases/download/v#{version}/Cliply-#{version}-#{arch}.dmg"'
    )
    expect(result).toContain("  auto_updates true\n  depends_on arch: :arm64")
    expect(result).not.toContain("com.apple.quarantine")
    expect(result).not.toContain("caveats")
  })

  test("rejects invalid version or sha256", () => {
    expect(() =>
      updateHomebrewCaskContent(SAMPLE_CASK, {
        version: "not-a-version",
        sha256: VALID_SHA
      })
    ).toThrow(/Invalid cask version/)

    expect(() =>
      updateHomebrewCaskContent(SAMPLE_CASK, {
        version: "0.5.0",
        sha256: "short"
      })
    ).toThrow(/Invalid SHA-256/)
  })

  test("rejects cask missing version or sha256 fields", () => {
    expect(() =>
      updateHomebrewCaskContent('cask "cliply" do\nend\n', {
        version: "0.5.0",
        sha256: VALID_SHA
      })
    ).toThrow(/Could not find version/)
  })

  test("writes file only when content changes", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cliply-cask-test-"))
    const file = path.join(dir, "cliply.rb")
    try {
      fs.writeFileSync(file, SAMPLE_CASK, "utf8")
      const first = updateHomebrewCaskFile(file, {
        version: "0.5.0",
        sha256: VALID_SHA
      })
      expect(first.changed).toBe(true)

      const second = updateHomebrewCaskFile(file, {
        version: "0.5.0",
        sha256: VALID_SHA.toLowerCase()
      })
      expect(second.changed).toBe(false)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
})
