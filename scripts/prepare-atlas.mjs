#!/usr/bin/env node
// Ramotale (رامون طالع) — Asset Deduplicator, Tight Atlas Extractor & Anisotropic Background Inpainter
//
// Can be imported as helper functions in a project's prepare.mjs or invoked via CLI:
//   node prepare-atlas.mjs --dedupe <raw-assets-folder>

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

async function loadSharp() {
  const bases = [path.join(process.cwd(), 'package.json'), path.join(process.cwd(), '..', 'package.json'), import.meta.url]
  for (const b of bases) {
    try {
      const mod = await import(pathToFileURL(createRequire(b).resolve('sharp')).href)
      return mod.default ?? mod
    } catch {}
  }
  throw new Error('sharp not found in workspace node_modules.')
}

// 1. Safe SHA256 Byte-Identical Duplicate Cleaner (cleans accidental "(1).png" / "(2).png" exports)
export function dedupeFolder(rootDir, dryRun = false) {
  const seen = new Map()
  const removed = []
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) { walk(full); continue }
      if (!/\.(png|jpg|jpeg|webp)$/i.test(entry.name)) continue
      const hash = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex')
      const key = `${dir}::${hash}`
      if (seen.has(key)) {
        // Prefer keeping the shorter canonical filename without (1)/(2)
        const existing = seen.get(key)
        const kill = existing.length <= full.length ? full : existing
        const keep = kill === full ? existing : full
        seen.set(key, keep)
        if (!dryRun) fs.unlinkSync(kill)
        removed.push({ removed: kill, kept: keep })
      } else {
        seen.set(key, full)
      }
    }
  }
  walk(path.resolve(rootDir))
  return removed
}

// 2. Border-Connected White Background Remover (for isolated renders exported on solid #FFFFFF)
export function removeBorderWhiteMatte(data, w, h, threshold = 242) {
  const visited = new Uint8Array(w * h)
  const queue = new Int32Array(w * h)
  let head = 0, tail = 0
  const isWhite = idx => {
    const r = data[idx], g = data[idx + 1], b = data[idx + 2]
    return r >= threshold && g >= threshold && b >= threshold && (Math.max(r, g, b) - Math.min(r, g, b)) < 16
  }
  const push = (x, y) => {
    const p = y * w + x
    if (visited[p]) return
    if (!isWhite(p * 4)) return
    visited[p] = 1
    queue[tail++] = p
  }
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1) }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y) }

  while (head < tail) {
    const p = queue[head++]
    data[p * 4 + 3] = 0
    const x = p % w, y = (p - x) / w
    if (x > 0) push(x - 1, y)
    if (x < w - 1) push(x + 1, y)
    if (y > 0) push(x, y - 1)
    if (y < h - 1) push(x, y + 1)
  }
}

// 3. Single-Channel Alpha Dilation (for clean surgical cutouts & inpainting masks)
export function dilateMask(mask, w, h, rad) {
  const tmp = new Uint8Array(w * h)
  const out = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let m = 0
      const x0 = Math.max(0, x - rad), x1 = Math.min(w - 1, x + rad)
      for (let xx = x0; xx <= x1; xx++) if (mask[y * w + xx] > m) m = mask[y * w + xx]
      tmp[y * w + x] = m
    }
  }
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - rad), y1 = Math.min(h - 1, y + rad)
    for (let x = 0; x < w; x++) {
      let m = 0
      for (let yy = y0; yy <= y1; yy++) if (tmp[yy * w + x] > m) m = tmp[yy * w + x]
      out[y * w + x] = m
    }
  }
  return out
}

// 4. Tight RGBA WebP Extractor + Normalized Atlas Entry
export async function extractLayerToWebp(filePath, outWebpPath, { maxDim = 960, pad = 8, alphaMin = 24, stripWhite = false } = {}) {
  const sharp = await loadSharp()
  const { data: rawBuf, info } = await sharp(filePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const data = Buffer.from(rawBuf)
  const { width: W, height: H } = info
  if (stripWhite) removeBorderWhiteMatte(data, W, H)

  let l = W, r = 0, t = H, b = 0
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const a = data[(y * W + x) * 4 + 3]
      if (a < 14) { data[(y * W + x) * 4 + 3] = 0; continue }
      if (a > alphaMin) {
        if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y
      }
    }
  }
  const left = Math.max(0, l - pad)
  const top = Math.max(0, t - pad)
  const cw = Math.min(W, r + pad + 1) - left
  const ch = Math.min(H, b + pad + 1) - top

  const scale = Math.min(1, maxDim / Math.max(cw, ch))
  const outW = Math.max(2, Math.round(cw * scale))
  const outH = Math.max(2, Math.round(ch * scale))

  await sharp(data, { raw: { width: W, height: H, channels: 4 } })
    .extract({ left, top, width: cw, height: ch })
    .resize(outW, outH, { kernel: 'lanczos3' })
    .webp({ quality: 90, alphaQuality: 95 })
    .toFile(outWebpPath)

  return {
    x: +(left / W * 100).toFixed(3),
    y: +(top / H * 100).toFixed(3),
    w: +(cw / W * 100).toFixed(3),
    h: +(ch / H * 100).toFixed(3),
    cx: +(((left + cw * 0.5) / W) * 100).toFixed(3),
    cy: +(((top + ch * 0.5) / H) * 100).toFixed(3),
    ratio: +(cw / ch).toFixed(4)
  }
}

// 5. Anisotropic Jacobi Harmonic Diffusion Background Inpainter
// Synthesizes clean object-free 16:9 background plates from master S1/S4 JPGs + foreground alpha masks
export async function inpaintBackgroundAnisotropic(masterPath, maskFiles, outWebpPath, {
  outW = 1600, outH = 900, dilatePx = 16, iterations = 340, skyHorizonY = 0.80, skyHorizontalBias = 3.5
} = {}) {
  const sharp = await loadSharp()
  const workW = 800, workH = 450
  const masterBuf = await sharp(masterPath).resize(workW, workH, { fit: 'fill' }).removeAlpha().raw().toBuffer()

  const unionMask = new Uint8Array(workW * workH)
  for (const mf of maskFiles) {
    const aBuf = await sharp(mf).ensureAlpha().resize(workW, workH, { fit: 'fill' }).extractChannel(3).raw().toBuffer()
    for (let i = 0; i < unionMask.length; i++) if (aBuf[i] > 22) unionMask[i] = 255
  }
  const mask = dilateMask(unionMask, workW, workH, Math.round(dilatePx * (workW / outW)))

  const cur = new Float32Array(workW * workH * 3)
  const nxt = new Float32Array(workW * workH * 3)
  for (let i = 0; i < cur.length; i++) cur[i] = nxt[i] = masterBuf[i]

  // Seed masked interior with horizontal neighbor interpolation first for fast convergence
  for (let y = 0; y < workH; y++) {
    let lastR = cur[(y * workW) * 3], lastG = cur[(y * workW) * 3 + 1], lastB = cur[(y * workW) * 3 + 2]
    for (let x = 0; x < workW; x++) {
      const p = y * workW + x
      if (!mask[p]) {
        lastR = cur[p * 3]; lastG = cur[p * 3 + 1]; lastB = cur[p * 3 + 2]
      } else {
        cur[p * 3] = nxt[p * 3] = lastR
        cur[p * 3 + 1] = nxt[p * 3 + 1] = lastG
        cur[p * 3 + 2] = nxt[p * 3 + 2] = lastB
      }
    }
  }

  for (let it = 0; it < iterations; it++) {
    for (let y = 0; y < workH; y++) {
      const wx = (y / workH) < skyHorizonY ? skyHorizontalBias : 1.0
      const wy = 1.0
      const wSum = 2 * (wx + wy)
      const ym = Math.max(0, y - 1) * workW, yp = Math.min(workH - 1, y + 1) * workW
      const row = y * workW
      for (let x = 0; x < workW; x++) {
        const p = row + x
        if (!mask[p]) continue
        const xm = row + Math.max(0, x - 1), xp = row + Math.min(workW - 1, x + 1)
        const p3 = p * 3, xm3 = xm * 3, xp3 = xp * 3, ym3 = (ym + x) * 3, yp3 = (yp + x) * 3
        nxt[p3]     = (wx * (cur[xm3]     + cur[xp3])     + wy * (cur[ym3]     + cur[yp3]))     / wSum
        nxt[p3 + 1] = (wx * (cur[xm3 + 1] + cur[xp3 + 1]) + wy * (cur[ym3 + 1] + cur[yp3 + 1])) / wSum
        nxt[p3 + 2] = (wx * (cur[xm3 + 2] + cur[xp3 + 2]) + wy * (cur[ym3 + 2] + cur[yp3 + 2])) / wSum
      }
    }
    cur.set(nxt)
  }

  // Upsample clean inpainted patch back onto full outW x outH crisp master image!
  const patchRgb = Buffer.alloc(workW * workH * 3)
  for (let i = 0; i < patchRgb.length; i++) patchRgb[i] = Math.max(0, Math.min(255, Math.round(cur[i])))
  const upPatch = await sharp(patchRgb, { raw: { width: workW, height: workH, channels: 3 } })
    .resize(outW, outH, { kernel: 'cubic' }).raw().toBuffer()
  const upMask = await sharp(Buffer.from(mask), { raw: { width: workW, height: workH, channels: 1 } })
    .resize(outW, outH, { kernel: 'linear' }).blur(6).raw().toBuffer()
  const fullMaster = await sharp(masterPath).resize(outW, outH, { fit: 'fill' }).removeAlpha().raw().toBuffer()

  const finalRgb = Buffer.alloc(outW * outH * 3)
  for (let i = 0; i < outW * outH; i++) {
    const a = upMask[i] / 255
    const dither = a > 0.05 ? (((i * 2654435761) & 255) / 255 - 0.5) * 2.2 * a : 0
    for (let c = 0; c < 3; c++) {
      const val = fullMaster[i * 3 + c] * (1 - a) + upPatch[i * 3 + c] * a + dither
      finalRgb[i * 3 + c] = Math.max(0, Math.min(255, Math.round(val)))
    }
  }
  await sharp(finalRgb, { raw: { width: outW, height: outH, channels: 3 } })
    .webp({ quality: 90 })
    .toFile(outWebpPath)
}

// CLI mode
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
  const idx = process.argv.indexOf('--dedupe')
  if (idx !== -1 && process.argv[idx + 1]) {
    const res = dedupeFolder(process.argv[idx + 1])
    console.log(`Removed ${res.length} byte-identical duplicate files.`, res)
  }
}
