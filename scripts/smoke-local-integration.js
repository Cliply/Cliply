// End-to-end Electron + real FFmpeg/FFprobe smoke test covering Convert,
// Compress (2-pass target MB), Audio extraction, GIF palette generation,
// Trim, cancellation, and large sparse files.
const fs = require("node:fs")
const path = require("node:path")
const assert = require("node:assert/strict")
const { spawnSync } = require("node:child_process")
const { createHash } = require("node:crypto")

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function fixtures(directory, ffmpeg, { longMedia = false } = {}) {
  fs.mkdirSync(directory, { recursive: true })
  const make = (name, args) => {
    const result = spawnSync(ffmpeg, ["-v", "error", ...args, path.join(directory, name)], {
      encoding: "utf8",
      timeout: longMedia ? 180000 : 30000
    })
    assert.equal(result.status, 0, result.stderr)
  }
  make("inspection.wav", ["-f", "lavfi", "-i", "sine=r=8000:d=1", "-c:a", "pcm_s16le"])
  make("session.mp4", [
    "-f", "lavfi", "-i", longMedia ? "testsrc2=s=1280x720:r=24:d=300" : "testsrc2=s=320x180:r=24:d=6",
    "-f", "lavfi", "-i", longMedia ? "sine=r=48000:d=300" : "sine=r=48000:d=6",
    "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-metadata:s:a:0", "language=eng"
  ])
  make("vp9-opus.webm", [
    "-f", "lavfi", "-i", "testsrc2=s=320x180:r=24:d=3",
    "-f", "lavfi", "-i", "sine=r=48000:d=3",
    "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "34", "-speed", "8", "-pix_fmt", "yuv420p",
    "-c:a", "libopus", "-b:a", "96k"
  ])
  fs.writeFileSync(path.join(directory, "invalid.mp4"), "synthetic invalid file")
  const dataBytes = 512 * 1024 * 1024
  const wav = Buffer.alloc(44)
  wav.write("RIFF")
  wav.writeUInt32LE(dataBytes + 36, 4)
  wav.write("WAVEfmt ", 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(2, 22)
  wav.writeUInt32LE(48000, 24)
  wav.writeUInt32LE(192000, 28)
  wav.writeUInt16LE(4, 32)
  wav.writeUInt16LE(16, 34)
  wav.write("data", 36)
  wav.writeUInt32LE(dataBytes, 40)
  const sparse = path.join(directory, "large.wav")
  fs.writeFileSync(sparse, wav)
  fs.truncateSync(sparse, 44 + dataBytes)
}

async function runUI({ window, service, userData, app }) {
  const wc = window.webContents
  const js = (code) => wc.executeJavaScript(code, true)
  const wait = async (expression) => {
    for (let i = 0; i < 150; i++) {
      if (await js(expression)) return
      await delay(100)
    }
    throw new Error(`Integration condition timed out: ${expression}`)
  }
  const click = (label) =>
    js(`(()=>{const target=${JSON.stringify(label.toLowerCase())};const e=Array.from(document.querySelectorAll('button,a,[role="tab"]')).find(e=>((e.getAttribute('aria-label')||e.textContent.trim()).toLowerCase())===target);if(!e)throw Error('Missing control: '+${JSON.stringify(label)});e.click()})()`)

  const sourcePath = path.join(userData, "session.mp4")
  const sourceHash = createHash("sha256").update(fs.readFileSync(sourcePath)).digest("hex")
  const facts = { operations: [], outputBytes: {}, helpers: {}, packaged: app.isPackaged }
  facts.helpers.ffprobe = await service.resolveProbe()
  const ffmpegExe = await service.exports.resolveFfmpeg()
  const assertDecodes = (filePath) => {
    const decoded = spawnSync(ffmpegExe, ["-v", "error", "-xerror", "-i", filePath, "-f", "null", "-"], {
      encoding: "utf8",
      timeout: 30000
    })
    assert.equal(decoded.status, 0, `Decode verification failed for ${path.basename(filePath)}: ${decoded.stderr}`)
  }

  // 1. Switch to Formatter via WorkspaceDock, then open H.264+AAC MP4 via UI button -> verify preview & Smart Copy MP4
  service.selectFile = async () => sourcePath
  const openBegan = performance.now()
  await click("format")
  await wait("document.querySelector('h1')?.textContent.toLowerCase().includes('local media formatter') && Array.from(document.querySelectorAll('button')).some(e=>((e.getAttribute('aria-label')||e.textContent.trim()).toLowerCase())==='format local file')")
  await click("format local file")
  await wait("document.querySelector('main')?.textContent.includes('session.mp4')")
  facts.openMs = performance.now() - openBegan
  const sourceId = service.source.dto.sourceId
  await wait("document.querySelector('video')?.readyState >= 2")

  // Smart copy / muted export via IPC-backed UI button
  service.exports.selectDestination = async () => path.join(userData, "smart-copy.mp4")
  await click("export mp4")
  await wait("document.body.textContent.toLowerCase().includes('saved') && document.body.textContent.includes('smart-copy.mp4')")
  assert.equal(service.exports.job.state, "completed")
  assertDecodes(path.join(userData, "smart-copy.mp4"))
  facts.outputBytes["smart-copy.mp4"] = fs.statSync(path.join(userData, "smart-copy.mp4")).size
  facts.operations.push("smart-copy-mp4")

  // 2. 2-pass target-size compression (10 MB Discord) on trimmed range
  await js(`(()=>{const s=document.getElementById('trim-start');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(s,'1.0');s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('blur',{bubbles:true}));const e=document.getElementById('trim-end');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'3.5');e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('blur',{bubbles:true}));})()`)
  service.exports.selectDestination = async () => path.join(userData, "compressed-10mb.mp4")
  const compressReply = await service.exports.exportNow({
    operation: "compress",
    sourceId,
    targetMb: 10,
    trim: { start: 1.0, end: 3.5 }
  })
  assert.equal(compressReply.cancelled, false)
  await service.exports.active.done
  assert.equal(service.exports.job.state, "completed", JSON.stringify(service.exports.job))
  assertDecodes(path.join(userData, "compressed-10mb.mp4"))
  facts.outputBytes["compressed-10mb.mp4"] = fs.statSync(path.join(userData, "compressed-10mb.mp4")).size
  facts.operations.push("compress-2pass-10mb")

  // 3. Audio extraction to MP3
  service.exports.selectDestination = async () => path.join(userData, "extracted.mp3")
  await service.exports.exportNow({ operation: "audio", sourceId, format: "mp3", trim: { start: 0.5, end: 2.5 } })
  await service.exports.active.done
  assert.equal(service.exports.job.state, "completed")
  assertDecodes(path.join(userData, "extracted.mp3"))
  facts.outputBytes["extracted.mp3"] = fs.statSync(path.join(userData, "extracted.mp3")).size
  facts.operations.push("audio-mp3")

  // 4. Crisp GIF export
  service.exports.selectDestination = async () => path.join(userData, "clip.gif")
  await service.exports.exportNow({ operation: "gif", sourceId, preset: "compact", trim: { start: 0.5, end: 2.0 } })
  await service.exports.active.done
  assert.equal(service.exports.job.state, "completed")
  assertDecodes(path.join(userData, "clip.gif"))
  facts.outputBytes["clip.gif"] = fs.statSync(path.join(userData, "clip.gif")).size
  facts.operations.push("gif-palette")

  // 5. Open WebM (VP9 + Opus) and transcode to Universal H.264 + AAC MP4 (hardware-accelerated when available)
  service.selectFile = async () => path.join(userData, "vp9-opus.webm")
  await click("change file")
  await wait("document.querySelector('main')?.textContent.includes('vp9-opus.webm')")
  service.exports.selectDestination = async () => path.join(userData, "universal-from-webm.mp4")
  await click("export mp4")
  await wait("document.body.textContent.toLowerCase().includes('saved') && document.body.textContent.includes('universal-from-webm.mp4')")
  assert.equal(service.exports.job.state, "completed")
  assertDecodes(path.join(userData, "universal-from-webm.mp4"))
  facts.hardwareModeUsed = service.exports.job.mode
  facts.outputBytes["universal-from-webm.mp4"] = fs.statSync(path.join(userData, "universal-from-webm.mp4")).size
  facts.operations.push("webm-to-universal-mp4")

  // 6. Cancellation while away on downloader screen cleans partial immediately
  const normalProcess = service.exports.runProcess
  service.exports.runProcess = (exe, args, opts) => normalProcess(exe, ["-readrate", "0.1", ...args], opts)
  service.exports.selectDestination = async () => path.join(userData, "cancelled.mp4")
  await service.exports.exportNow({
    operation: "convert",
    sourceId: service.source.dto.sourceId,
    preset: "hevc"
  })
  for (let i = 0; i < 100 && service.exports.job.state !== "running"; i++) await delay(20)
  assert.equal(service.exports.job.state, "running")
  await click("download")
  await wait("document.querySelector('aside')?.textContent.toLowerCase().includes('stop')")
  await click("stop")
  await wait("document.querySelector('aside')?.textContent.toLowerCase().includes('export cancelled')")
  assert.equal(service.exports.job.state, "cancelled")
  assert.equal(service.exports.active, null)
  assert(!fs.existsSync(path.join(userData, "cancelled.mp4")))
  service.exports.runProcess = normalProcess
  await click("return to formatter")
  await wait("document.querySelector('h1')?.textContent.toLowerCase().includes('local media formatter')")

  // 7. Invalid file preserves open source; 512 MiB sparse audio opens cleanly
  const webmSourceId = service.source.dto.sourceId
  service.selectFile = async () => path.join(userData, "invalid.mp4")
  await click("change file")
  await wait("!!document.querySelector('[role=alert]')")
  assert.equal(service.source.dto.sourceId, webmSourceId)

  service.selectFile = async () => path.join(userData, "large.wav")
  await click("change file")
  await wait("document.querySelector('main')?.textContent.includes('large.wav')")
  assert(service.source.dto.bytes > 512 * 1024 * 1024)

  // Close & verify zero leaked temp dirs and untouched original
  await click("close file")
  await wait("!document.querySelector('video,audio')")
  assert.equal(service.source, null)
  assert.equal(service.pending, null)
  assert.equal(service.exports.active, null)
  assert.equal(createHash("sha256").update(fs.readFileSync(sourcePath)).digest("hex"), sourceHash)
  assert(!fs.readdirSync(userData).some((name) => name.startsWith(".cliply-export-")))

  console.log("Local integration passed:", JSON.stringify(facts))
  return facts
}

module.exports = { fixtures, runUI }
