# Scroll Patterns & Portable Single-File Offline HTML Bundler

Additional scroll-driven building blocks and the single-file offline packaging pipeline used across **Ramotale** projects.

---

## 1. Portable 100% Offline Single-File HTML Bundler (`share.mjs`)

Every Ramotale delivery can be compiled into **one self-contained `.html` file (`2.5–4.8 MB`)** that runs offline from `file://` or any browser tab with zero external requests, zero CORS errors, embedded variable Persian/Latin fonts, and embedded base64 WebP textures!

**Important Inlining Invariants in `src/main.jsx`:**
Use these exact three `src` JSX patterns so the pre-transform plugin catches 100% of `.webp` images:
1. Static string: `src="s1_sky_bg.webp"`
2. Template literal: `` src={`${plan.img}.webp`} ``
3. Mapped variable: `src={src}` (including hidden `.rigBank` `<img data-tex={src} src={src} alt="" />` for WebGL textures!)

```js
// share.mjs — Bundles Vite + React + Fonts + WebP textures into one offline .html file
import { build } from 'vite'
import fs from 'node:fs'
import path from 'node:path'

const dest = '../Deliverable-Share'
const outFileName = 'Landing-3D.html'
fs.mkdirSync(dest, { recursive: true })

// Exclude unused scratch/legacy frames so file size stays lean
const assets = Object.fromEntries(
  fs.readdirSync('media')
    .filter(f => f.endsWith('.webp') && !f.startsWith('unused_'))
    .map(f => [f, 'data:image/webp;base64,' + fs.readFileSync(path.join('media', f), 'base64')])
)

const result = await build({
  configFile: false,
  publicDir: false,
  base: './',
  plugins: [
    {
      name: 'ramotale-portable-inline',
      enforce: 'pre',
      transform(code, id) {
        if (id.replace(/\\/g, '/').endsWith('/src/main.jsx')) {
          let out = 'const __EMBEDDED = ' + JSON.stringify(assets) + ';\n' + code
          out = out.replace(/src="([^"]+\.webp)"/g, (_, file) => `src={__EMBEDDED[${JSON.stringify(file)}]}`)
          out = out.replace(/src=\{`\$\{([^}]+)\}\.webp`\}/g, (_, expr) => `src={__EMBEDDED[(${expr}) + ".webp"]}`)
          out = out.replace(/src=\{src\}/g, 'src={__EMBEDDED[src] || src}')
          return out
        }
      }
    }
  ],
  build: {
    write: false,
    assetsInlineLimit: 25000000,
    chunkSizeWarningLimit: 10000
  }
})

const outputs = Array.isArray(result) ? result[0].output : result.output
const findExt = ext => outputs.find(x => x.fileName.endsWith(ext))
const css = findExt('.css').source
const js = findExt('.js').code

let html = findExt('.html').source
  .replace(/<script type="module"[^>]+><\/script>/, '')
  .replace(/<link rel="stylesheet"[^>]+>/, () => `<style>${css}</style>`)
  .replace('</body>', () => `<script type="module">${js.replaceAll('</script>', '<\\/script>')}</script></body>`)

const outHtml = path.join(dest, outFileName)
fs.writeFileSync(outHtml, html)
console.log(`Built offline single-file HTML: ${outHtml} (${(fs.statSync(outHtml).size / 1024 / 1024).toFixed(2)} MB)`)
```

---

## 2. Scroll-Scrubbed High-FPS Video Frame Sequences (60–240+ Frames)

When the user supplies an AI-generated or 3D-rendered video clip (`4–12s`) to be scrubbed by the scrollbar:
1. **Never scrub `<video>.currentTime` on scroll** — async browser keyframe decoding stutters badly during fast scrolling.
2. Extract **24–30 FPS WebP frames** via FFmpeg in both landscape (`d/`, `1600w`) and mobile portrait (`m/`, `720w`) cuts:
   ```bash
   ffmpeg -i scene.mp4 -vf "fps=24,scale=1600:-2" -c:v libwebp -quality 75 -compression_level 6 -f image2 public/frames/d/f%03d.webp
   ffmpeg -i scene.mp4 -vf "fps=24,crop=ih*9/16:ih:(iw-ih*9/16)*0.5:0,scale=720:-2" -c:v libwebp -quality 72 -compression_level 6 -f image2 public/frames/m/f%03d.webp
   ```
3. **Coarse-to-Fine Progressive Loader:** Load frame `0` first, then stride `32, 16, 8, 4, 2, 1` with 6 parallel workers using `HTMLImageElement` (not `ImageBitmap`, which pins uncompressed RAM and crashes mobile tabs on 300+ frames!). Always paint the nearest loaded neighbor if an intermediate frame is still streaming.
4. **Fritsch–Carlson Monotone Cubic Speed Ramp:** Map scroll progress `p ∈ [0, 1]` to film time via `[progress, filmSeconds]` control points so the film **holds still** while a specification beat is read (`[0.28, 4.2], [0.40, 4.2]`) and **accelerates smoothly** between beats without ever reversing direction:

```js
export function createMonotoneRamp(points) {
  const n = points.length
  const xs = points.map(p => p[0]), ys = points.map(p => p[1])
  const d = []
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]))
  const m = new Array(n)
  m[0] = d[0]; m[n - 1] = d[n - 2]
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) * 0.5
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i] }
  }
  return u => {
    const x = Math.min(xs[n - 1], Math.max(xs[0], u))
    let i = 0
    while (i < n - 2 && x > xs[i + 1]) i++
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i]
         + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1]
  }
}
```

---

## 3. Cubic Bézier Route Evaluation + Spring-Damped Telemetry Wire

For an Act 2 self-drawing trajectory (`M x0 y0 C x1 y1 x2 y2 x3 y3`):
1. Evaluate position `(x, y)` and tangent angle `atan2(dy, dx)` analytically from the 4 cubic Bézier control points in `O(1)` math (faster and zero-reflow compared to `svgPath.getPointAtLength()`!).
2. Position the rider canvas (`left: 0; top: 0`) purely via `translate3d(sxPx, syPx, 0) translate3d(-50%, -50%, 0)` using cached `stageBox.w` and `stageBox.h`.
3. Connect the currently active 3D hardware/process satellite to the active specification beat on the opposite side with a dashed SVG cubic curve (`M x1 y1 C mid y1 mid y2 x2 y2`), **spring-interpolating `(x1, y1)`** (`wirePt.x += (target.x - wirePt.x) * springEase`) so when `activeBeat` advances from `0 → 1 → 2 → 3`, the connector wire *glides fluidly* from module to module instead of snapping!

---

## 4. Sideways Pinned Focus Reel & Below-the-Fold Reveals

- **Sideways Focus Reel (`320–380svh`):** Cache card widths and `offsetLeft` inside `measure()`, translate the track horizontally via `translate3d(Xpx, 0, 0)` (positive `+X` for RTL tracks scrolling leftward items into view, negative `-X` for LTR), and compute each card's distance from the focus line (`vw * 0.62`) purely arithmetically without calling `getBoundingClientRect()` per frame.
- **Below-the-Fold Editorial Reveals:** Never leave editorial sections blank if JS is slow or reduced-motion is active. Observe `.reveal` elements with a single `IntersectionObserver({ threshold: 0.12 })` that adds `.seen` once (`opacity: 0; translate3d(0, 22px, 0)` → `opacity: 1; transform: none;`), and bypass hiding under `@media (prefers-reduced-motion: reduce)`.
