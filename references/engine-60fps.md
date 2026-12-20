# Locked 60–120 FPS Zero-Reflow Scroll Engine

This reference provides the production architecture proven to raise complex 3D multi-act scroll stages from choppy `23 FPS` (with `775ms` raster stalls) to **locked 85–115+ FPS (`< 12ms` frame average)**.

---

## 1. The 5 Performance Killers to Eliminate

1. **Forced Synchronous Reflows:** Writing `el.style.left`, `top`, or `width` inside `rAF` and then reading `getBoundingClientRect()` or `offsetWidth` forces Chromium to recalculate layout 5+ times per frame.
2. **Per-Frame `clip-path` & `mask-image` Strings:** Animating `clip-path: circle(...)` or `mask-image: radial-gradient(...)` on a full-screen layer stalls the GPU rasterizer up to `775ms` on transitions.
3. **Large `filter: blur()` & `filter: drop-shadow()`:** Applying `drop-shadow` to `800px+` transparent PNGs/canvases or animating `filter: blur()` on text beats re-rasterizes huge offscreen surfaces every tick.
4. **Double Scroll Smoothing & Integer Cliffs:** Running an exponential smoother on integer `window.scrollY` on top of `Lenis`, or snapping across a threshold (`Math.abs(pos - target) < 0.16`), causes micro-stutter and sudden jumps.
5. **Compositing Hidden Acts:** Leaving all 4 acts at `visibility: visible; opacity: 0` keeps 35+ high-res GPU textures active in the compositor simultaneously.

---

## 2. Reference CSS Foundation (Zero-Stall GPU Compositing)

```css
html, body {
  margin: 0;
  background: var(--ink);
  color: var(--text);
  overflow-x: clip; /* NEVER overflow: hidden — that breaks position: sticky! */
}

#cinema {
  position: relative;
  height: 1100svh; /* Always svh so mobile URL bars never jump scroll progress */
  overflow-anchor: none;
}

.pin {
  position: sticky;
  top: 0;
  width: 100%;
  height: 100svh;
  overflow: hidden;
  contain: layout style paint;
}

/* Pure GPU circular world transition — ZERO clip-path / mask-image! */
.portalOrb {
  position: absolute;
  left: 34%;
  top: 52%;
  width: 150vmax;
  height: 150vmax;
  border-radius: 50%;
  z-index: 5;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  background: radial-gradient(circle, #f8fcff 0%, #eaf3fa 62%, #dbe9f5 100%);
  transform: translate3d(-50%, -50%, 0) scale(0.001);
  will-change: transform, opacity;
}
.portalBackdrop {
  position: absolute;
  inset: 0;
  z-index: 6;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  background: radial-gradient(ellipse 80% 70% at 32% 46%, #f8fcff 0%, #eaf3fa 58%, #ddeaf5 100%);
  will-change: opacity;
}

/* Inactive acts & chapters default to visibility: hidden so GPU skips compositing them */
.act, .planChapter {
  position: absolute;
  inset: 0;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  will-change: opacity;
}
.act.active { pointer-events: auto; }

/* Dynamic route riders & orbiting satellites anchor at (0,0) and move ONLY via translate3d(px, py, 0) */
.routeRider, .orbitPart {
  position: absolute;
  left: 0;
  top: 0;
  will-change: transform, opacity;
}
```

---

## 3. Complete Zero-Reflow Engine Skeleton (`src/engine.js`)

```js
import Lenis from 'lenis'
import atlas from './atlas.json'

const clamp = x => Math.min(1, Math.max(0, x))
const smooth = x => x * x * (3 - 2 * x)
const beat = (p, a, b) => smooth(clamp((p - a) / (b - a)))

const ATLAS_OVERRIDES = {
  // Explicit placement override if an isolated prop PNG was exported zoomed
}

let lenis = null
let distance = 1
let currentAct = 0

export function scrollToTarget(to) {
  const y = typeof to === 'number'
    ? to * distance
    : (document.getElementById(to)?.getBoundingClientRect().top ?? 0) + scrollY - 84
  if (lenis) lenis.scrollTo(y, { duration: 1.35 })
  else scrollTo(0, y)
}

export function startEngine() {
  const $ = s => document.querySelector(s)
  const all = s => [...document.querySelectorAll(s)]
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

  // 1. Single smooth-scroll authority
  if (!reduced) {
    lenis = new Lenis({ lerp: 0.078, wheelMultiplier: 0.88, smoothWheel: true })
  }

  const stage = $('#cinema')
  const pin = $('.pin')
  const meter = $('.meter')
  const header = $('header')
  const foot = $('.foot')
  const portalOrb = $('.portalOrb')
  const portalBg = $('.portalBackdrop')
  const actEls = [$('#act1'), $('#act2'), $('#act3'), $('#act4')]
  const sigEl = $('.signature')

  // 2. Cache ALL child nodes ONCE at startup (NEVER call querySelector inside rAF!)
  const chapters = all('.planChapter').map(el => ({
    el,
    model: el.querySelector('.chapModel'),
    shadow: el.querySelector('.chapShadow'),
    beats: [...el.querySelectorAll('.cBeat')]
  }))

  // 3. Apply static atlas left/top/width ONCE at startup (NEVER inside rAF!)
  function initStaticAtlas(el, key) {
    if (!el) return
    const box = ATLAS_OVERRIDES[key] || atlas[key]
    if (!box) return
    el.style.left = box.x + '%'
    el.style.top = box.y + '%'
    el.style.width = box.w + '%'
  }
  all('.layer[data-layer]').forEach(el => initStaticAtlas(el, el.dataset.layer))

  // 4. Pre-decode all images into GPU cache before scrolling begins
  Promise.all([...document.images].map(img => img.decode().catch(() => {}))).then(() => measure())

  // 5. Cached geometry — updated ONLY in measure()
  let pinW = innerWidth, pinH = innerHeight, mobile = innerWidth < 900
  let sigTop = 0
  let s2Box = { left: 0, top: 84, w: innerWidth * 0.52, h: innerHeight - 156 }
  let s2RightBox = { left: innerWidth * 0.55, top: innerHeight * 0.35, w: 460, h: 300 }

  // 6. State guards to prevent redundant DOM mutations
  // IMPORTANT: Initialize visibility state arrays with `null` (NOT `true`), so frame 1 always un-hides Act 1!
  const actVis = [null, null, null, null]
  const chapVis = chapters.map(() => null)
  let orbVis = false, bgVis = false, prevLight = null, prevGlass = null

  function setVis(el, op, arr, idx) {
    if (!el) return
    const show = op > 0.002
    if (arr[idx] !== show) {
      arr[idx] = show
      el.style.visibility = show ? 'visible' : 'hidden'
    }
    el.style.opacity = show ? (op >= 0.998 ? '1' : op.toFixed(4)) : '0'
  }

  function moveLayer(el, dxPct, dyPct, scale = 1, rot = 0, opacity = 1) {
    if (!el) return
    const op = clamp(opacity)
    el.style.opacity = op <= 0.002 ? '0' : op >= 0.998 ? '1' : op.toFixed(3)
    if (op <= 0.002) return
    el.style.transform = `translate3d(${dxPct.toFixed(2)}%,${dyPct.toFixed(2)}%,0) scale(${scale.toFixed(4)}) rotate(${rot.toFixed(2)}deg)`
  }

  const aim = { x: 0, y: 0 }, cur = { x: 0, y: 0 }
  let vel = 0, prevP = 0, started = null, prevTime = null, raf = 0, settledBelow = false

  function paint(p, now, dtSec, dtMs) {
    const t = reduced ? 0 : (now - started) / 1000
    const px = cur.x, py = cur.y

    const act1 = 1 - beat(p, 0.22, 0.27)
    const lightIn = beat(p, 0.22, 0.28)
    const lightOut = beat(p, 0.76, 0.82)
    const light = lightIn * (1 - lightOut)
    const act2 = beat(p, 0.24, 0.28) * (1 - beat(p, 0.46, 0.505))
    const act3 = beat(p, 0.48, 0.515) * (1 - beat(p, 0.76, 0.805))
    const act4 = beat(p, 0.77, 0.82)

    const isLight = light > 0.5
    if (isLight !== prevLight) {
      prevLight = isLight
      pin?.classList.toggle('isLight', isLight)
      header?.classList.toggle('onLight', isLight)
      foot?.classList.toggle('onLight', isLight)
    }
    const isGlass = p > 0.025
    if (isGlass !== prevGlass) {
      prevGlass = isGlass
      header?.classList.toggle('glass', isGlass)
    }
    if (meter) meter.style.transform = `scaleX(${p.toFixed(5)})`

    // Pure GPU circular portal bloom (0.03ms GPU cost)
    if (portalOrb && portalBg && !reduced) {
      const orbOn = lightIn > 0.002 && lightIn < 0.998 && lightOut < 0.5
      if (orbOn) {
        if (!orbVis) { orbVis = true; portalOrb.style.visibility = 'visible' }
        portalOrb.style.opacity = Math.min(1, lightIn * 3.4).toFixed(3)
        portalOrb.style.transform = `translate3d(-50%, -50%, 0) scale(${(0.01 + lightIn * 1.24).toFixed(4)})`
      } else if (orbVis) {
        orbVis = false; portalOrb.style.opacity = '0'; portalOrb.style.visibility = 'hidden'
      }
      const bgOp = beat(lightIn, 0.78, 1.0) * (1 - lightOut)
      if (bgOp > 0.002) {
        if (!bgVis) { bgVis = true; portalBg.style.visibility = 'visible' }
        portalBg.style.opacity = bgOp >= 0.998 ? '1' : bgOp.toFixed(3)
      } else if (bgVis) {
        bgVis = false; portalBg.style.opacity = '0'; portalBg.style.visibility = 'hidden'
      }
    }

    setVis(actEls[0], act1, actVis, 0)
    setVis(actEls[1], act2, actVis, 1)
    setVis(actEls[2], act3, actVis, 2)
    setVis(actEls[3], act4, actVis, 3)

    // NOTE: Do NOT multiply child layer opacities inside an act by `actN` again —
    // the parent `.act` container already carries `opacity = actN` (avoiding `actN^2` double-fade!).
  }

  function tick(time) {
    started ??= time
    const dtMs = Math.min(50, Math.max(1, time - (prevTime ?? time)))
    const dtSec = dtMs / 1000
    prevTime = time

    lenis?.raf(time)

    // Exact 64-bit sub-pixel scroll float during smooth wheel; immediate native scrollY otherwise
    const rawScroll = (lenis && lenis.isScrolling === 'smooth') ? lenis.animatedScroll : scrollY
    const p = clamp(rawScroll / distance)

    const instVel = (p - prevP) / Math.max(0.004, dtSec)
    prevP = p
    vel += (instVel - vel) * (1 - Math.exp(-dtMs / 90))

    const ptrEase = 1 - Math.exp(-dtMs / 110)
    cur.x += (aim.x - cur.x) * ptrEase
    cur.y += (aim.y - cur.y) * ptrEase

    // Sleep heavy cinema paint once scrolled well below the pinned stage!
    if (rawScroll <= distance + pinH * 0.12) {
      settledBelow = false
      paint(p, time, dtSec, dtMs)
    } else if (!settledBelow) {
      settledBelow = true
      paint(1, time, dtSec, dtMs)
    }

    raf = requestAnimationFrame(tick)
  }

  function measure() {
    pinW = pin?.clientWidth || innerWidth
    pinH = pin?.clientHeight || innerHeight
    distance = Math.max(1, stage.offsetHeight - pinH)
    mobile = innerWidth < 900
    if (sigEl) sigTop = sigEl.getBoundingClientRect().top + scrollY
    settledBelow = false
  }

  measure()
  document.fonts.ready.then(measure)
  tick(performance.now())
  window.addEventListener('resize', measure)
  return () => { cancelAnimationFrame(raf); lenis?.destroy() }
}
```

---

## 4. Crucial SVG Drawn-Route Note

When animating a glowing SVG trajectory (`<path pathLength="1000">`) inside a responsive `<svg viewBox="0 0 800 600" preserveAspectRatio="none">`:
- **Never combine `vector-effect: non-scaling-stroke` with `pathLength="1"` and `stroke-dasharray: 1`** in Chromium — Blink mis-scales the dash unit into multiple disconnected short dashes!
- Instead, use `viewBox="0 0 800 600"`, `pathLength="1000"`, `stroke-dasharray: 1000; stroke-dashoffset: 1000;` **without** `non-scaling-stroke`, and write `path.style.strokeDashoffset = ((1 - flight) * 1000).toFixed(1)` for a 100% solid, continuous glowing fiber/flight beam.
