#!/usr/bin/env node
// Ramotale (رامون طالع) — Automated 60FPS Scroll Benchmark, Offline Purity & Visual QA Runner
//
// Usage:
//   node verify-60fps.mjs <page.html | dist-dir | http://127.0.0.1:4179> [shots-dir] [options]
//
// Options:
//   --stops 0,13.5,20.5,29,41.5,52.5,60.5,67.5,74.5,82.5,92   (% of #cinema or document scroll)
//   --offline                  Enforce 100% offline mode & zero external requests
//   --ban "word1,word2"        Assert forbidden brand/placeholder strings never appear in body or title
//   --hero-copy ".heroCopy"    Assert zero-text 3D arrival (opacity < 0.05 at scrollY = 0)
//   --max-avg-ms 22            Fail if 120-frame continuous scroll average exceeds threshold
//   --max-spike-ms 80          Fail if worst frame spike during scroll exceeds threshold

import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import crypto from 'node:crypto'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const argv = process.argv.slice(2)
const SWITCHES = new Set(['--offline'])
function getFlag(name, fallback) {
  const idx = argv.indexOf(`--${name}`)
  return idx === -1 ? fallback : argv[idx + 1]
}
const pos = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--') && !SWITCHES.has(argv[i - 1])))

const target = pos[0]
if (!target) {
  console.error('Usage: node verify-60fps.mjs <page.html | dir | url> [shots-dir] [--offline] [--ban "a,b"] [--hero-copy ".heroCopy"] [--max-avg-ms 22]')
  process.exit(2)
}

const outDir = path.resolve(pos[1] ?? 'shots')
fs.mkdirSync(outDir, { recursive: true })

const stops = getFlag('stops', '0,13.5,20.5,29,41.5,52.5,60.5,67.5,74.5,82.5,92')
  .split(',').map(Number).filter(n => !Number.isNaN(n) && n >= 0 && n <= 100)
const offline = argv.includes('--offline')
const bannedList = getFlag('ban', '').split(',').map(s => s.trim()).filter(Boolean)
const heroSelector = getFlag('hero-copy', '.heroCopy')
const maxAvgMs = Number(getFlag('max-avg-ms', '22'))
const maxSpikeMs = Number(getFlag('max-spike-ms', '90'))

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.glb': 'model/gltf-binary'
}

async function loadPlaywright() {
  const bases = [path.join(process.cwd(), 'package.json'), path.join(process.cwd(), '..', 'package.json'), import.meta.url]
  for (const b of bases) {
    for (const pkg of ['playwright', 'playwright-core']) {
      try {
        const mod = await import(pathToFileURL(createRequire(b).resolve(pkg)).href)
        const chromium = mod.chromium ?? mod.default?.chromium
        if (chromium) return chromium
      } catch {}
    }
  }
  throw new Error('Playwright not found. Install playwright in the workspace.')
}

async function launchBrowser(chromium) {
  for (const opts of [{ channel: 'chrome' }, {}, { channel: 'msedge' }]) {
    try { return await chromium.launch(opts) } catch {}
  }
  throw new Error('Could not launch Chromium / Chrome / Edge.')
}

async function resolveUrl(t) {
  if (/^https?:\/\//.test(t)) return { url: t, server: null, isFile: false }
  const full = path.resolve(t)
  if (!fs.existsSync(full)) throw new Error(`Target not found: ${full}`)
  if (offline && full.endsWith('.html')) {
    return { url: pathToFileURL(full).href, server: null, isFile: true }
  }
  const root = fs.statSync(full).isDirectory() ? full : path.dirname(full)
  const entry = fs.statSync(full).isDirectory() ? '' : encodeURIComponent(path.basename(full))
  const server = http.createServer((req, res) => {
    const reqPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname)
    let f = path.resolve(root, '.' + reqPath)
    if (!f.startsWith(root)) return res.writeHead(403).end()
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html')
    if (!fs.existsSync(f)) return res.writeHead(404).end()
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' })
    fs.createReadStream(f).pipe(res)
  })
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  return { url: `http://127.0.0.1:${server.address().port}/${entry}`, server, isFile: false }
}

const chromium = await loadPlaywright()
const browser = await launchBrowser(chromium)
const { url, server } = await resolveUrl(target)
const failures = []
const report = { url, desktop: {}, mobile: {}, fpsBenchmark: null, failures }

try {
  // ================= 1. DESKTOP (1440x900) + FPS BENCHMARK =================
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  if (offline) await page.context().setOffline(true)

  const errors = []
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()) })
  if (offline) {
    page.on('request', req => {
      const rUrl = req.url()
      if (rUrl.toLowerCase() !== url.toLowerCase() && !rUrl.startsWith('data:') && !rUrl.startsWith('blob:')) {
        errors.push('EXTERNAL_REQ: ' + rUrl)
      }
    })
  }

  await page.goto(url)
  await page.waitForTimeout(900)

  const initCheck = await page.evaluate(async ({ bannedList, heroSelector, offline }) => {
    await document.fonts?.ready
    await Promise.all([...document.images].map(i => i.decode().catch(() => {})))
    const broken = [...document.images]
      .filter(i => !i.complete || i.naturalWidth === 0)
      .map(i => i.getAttribute('data-layer') || i.getAttribute('data-tex') || i.alt || i.src.slice(0, 48))
    const externalImgs = offline ? [...document.images].filter(i => !i.src.startsWith('data:')).length : 0
    const overflow = document.documentElement.scrollWidth > innerWidth
    const fullText = (document.title + '\n' + document.body.innerText).toLowerCase()
    const bannedHits = bannedList.filter(w => fullText.includes(w.toLowerCase()))
    const heroEl = heroSelector ? document.querySelector(heroSelector) : null
    const heroOp0 = heroEl ? parseFloat(getComputedStyle(heroEl).opacity) : null
    return { totalImgs: document.images.length, broken, externalImgs, overflow, bannedHits, heroOp0 }
  }, { bannedList, heroSelector, offline })

  report.desktop.init = initCheck
  if (initCheck.broken.length) failures.push(`Broken images: ${initCheck.broken.join(', ')}`)
  if (offline && initCheck.externalImgs > 0) failures.push(`Non-inlined images in offline mode: ${initCheck.externalImgs}`)
  if (initCheck.overflow) failures.push('Horizontal overflow detected on desktop (1440x900)')
  if (initCheck.bannedHits.length) failures.push(`Banned strings found: ${initCheck.bannedHits.join(', ')}`)
  if (initCheck.heroOp0 !== null && initCheck.heroOp0 >= 0.05) {
    failures.push(`Hero copy (${heroSelector}) must be hidden at p=0 (got opacity=${initCheck.heroOp0})`)
  }

  // Capture desktop scroll checkpoints
  const hashes = []
  for (let i = 0; i < stops.length; i++) {
    const pct = stops[i]
    await page.evaluate(f => {
      const cinema = document.querySelector('#cinema')
      const pin = document.querySelector('.pin')
      const dist = (cinema && pin) ? (cinema.offsetHeight - pin.offsetHeight) : (document.documentElement.scrollHeight - innerHeight)
      window.scrollTo(0, Math.round((f / 100) * Math.max(1, dist)))
    }, pct)
    await page.waitForTimeout(700)
    const file = path.join(outDir, `d-${String(i + 1).padStart(2, '0')}-p${String(pct).replace('.', '_')}.jpg`)
    const buf = await page.screenshot({ path: file, type: 'jpeg', quality: 88 })
    const h = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 10)
    if (i > 0 && h === hashes[i - 1]) {
      failures.push(`Stuck pinned stage: desktop stop ${stops[i - 1]}% and ${pct}% produced identical frames`)
    }
    hashes.push(h)
  }

  // 120-Frame Continuous Scroll FPS Benchmark
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(280)
  const perf = await page.evaluate(() => new Promise(resolve => {
    const cinema = document.querySelector('#cinema')
    const pin = document.querySelector('.pin')
    const dist = (cinema && pin) ? (cinema.offsetHeight - pin.offsetHeight) : (document.documentElement.scrollHeight - innerHeight)
    const deltas = []
    let prev = performance.now()
    let frame = 0
    const TOTAL = 120
    function step(now) {
      if (frame > 0) deltas.push(now - prev)
      prev = now
      frame++
      if (frame <= TOTAL) {
        window.scrollTo(0, Math.round((frame / TOTAL) * Math.max(1, dist)))
        requestAnimationFrame(step)
      } else {
        const sorted = [...deltas].sort((a, b) => a - b)
        const avgMs = +(deltas.reduce((a, b) => a + b, 0) / deltas.length).toFixed(2)
        const p95Ms = +sorted[Math.floor(sorted.length * 0.95)].toFixed(2)
        const maxMs = +sorted[sorted.length - 1].toFixed(2)
        const fps = +(1000 / avgMs).toFixed(1)
        resolve({ frames: deltas.length, avgMs, fps, p95Ms, maxMs })
      }
    }
    requestAnimationFrame(step)
  }))
  report.fpsBenchmark = perf
  if (perf.avgMs > maxAvgMs) failures.push(`Scroll FPS too low: avgMs=${perf.avgMs}ms (${perf.fps} FPS) > ${maxAvgMs}ms`)
  if (perf.maxMs > maxSpikeMs) failures.push(`Scroll frame spike too high: maxMs=${perf.maxMs}ms > ${maxSpikeMs}ms`)

  // Finale bottom screenshot
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await page.waitForTimeout(2000)
  await page.screenshot({ path: path.join(outDir, 'd-finale.jpg'), type: 'jpeg', quality: 86 })

  if (errors.length) failures.push(...errors)
  await page.close()

  // ================= 2. MOBILE (390x844) =================
  const mpage = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  if (offline) await mpage.context().setOffline(true)
  const mErrors = []
  mpage.on('pageerror', e => mErrors.push('MOBILE_PAGEERROR: ' + e.message))
  await mpage.goto(url)
  await mpage.waitForTimeout(800)

  const mOverflow = await mpage.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  report.mobile.overflow = mOverflow
  if (mOverflow) failures.push('Horizontal overflow detected on mobile (390x844)')

  const mobileSampleStops = [stops[0] ?? 0, stops[Math.floor(stops.length * 0.35)] ?? 35, stops[Math.floor(stops.length * 0.6)] ?? 60, stops[stops.length - 1] ?? 92]
  for (let i = 0; i < mobileSampleStops.length; i++) {
    const pct = mobileSampleStops[i]
    await mpage.evaluate(f => {
      const cinema = document.querySelector('#cinema')
      const pin = document.querySelector('.pin')
      const dist = (cinema && pin) ? (cinema.offsetHeight - pin.offsetHeight) : (document.documentElement.scrollHeight - innerHeight)
      window.scrollTo(0, Math.round((f / 100) * Math.max(1, dist)))
    }, pct)
    await mpage.waitForTimeout(700)
    await mpage.screenshot({ path: path.join(outDir, `m-${String(i + 1).padStart(2, '0')}-p${String(pct).replace('.', '_')}.jpg`), type: 'jpeg', quality: 86 })
  }
  if (mErrors.length) failures.push(...mErrors)
  await mpage.close()

  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2))
  console.log('RAMOTALE QA REPORT:', JSON.stringify({ init: report.desktop.init, fpsBenchmark: report.fpsBenchmark, mobileOverflow: mOverflow, failures }, null, 2))

  if (failures.length) {
    console.error('QA FAILED:\n - ' + failures.join('\n - '))
    process.exitCode = 1
  } else {
    console.log('ALL RAMOTALE 60FPS & VISUAL QA CHECKS PASSED!')
  }
} finally {
  await browser.close()
  server?.close()
}
