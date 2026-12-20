# Zero-Allocation Canvas VFX, Procedural Web Audio & Particle Wordmark Finale

Every Ramotale landing page layers **live atmospheric physics**, **gesture-gated procedural sound**, and a **particle wordmark closing signature** without adding external audio files or hurting 60 FPS performance.

---

## 1. Zero-Allocation 2D Canvas VFX (`src/canvas-fx.js`)

**Critical GPU Rules:**
- **Never call `ctx.createRadialGradient()` + full-screen `fillRect(0, 0, w, h)` inside `rAF`!** Instead, pre-bake `128×128` offscreen radial glow stamps once at startup (`makeGlowStamp`) and stamp them via `ctx.drawImage(stamp, x - r, y - r, r * 2, r * 2)` in `~0.04ms`.
- **Cap `devicePixelRatio` at `1.25`** on full-screen atmospheric particle overlays (snow, sparks, steam, plasma glows look identical at `1.25x` while cutting pixel fill rate by `2.5x` on Retina displays).
- **Squared-Distance Repulsion:** Test `d2 = dx*dx + dy*dy < 14400` before calling `Math.sqrt(d2)` so 95% of snowflakes skip `sqrt` completely.
- **Lazy Interior Canvas (`dirty` flag):** If Act 4 has an interior room telemetry canvas (live waveforms, blinking rack LEDs, rising tea steam, window snow), ONLY clear and draw it while `act4 > 0.005`, and clear it once (`if (dirty) { clearRect(); dirty = false }`) when leaving Act 4!

```js
export function makeGlowStamp(inner, mid, outer) {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(64, 64, 1, 64, 64, 64)
  grad.addColorStop(0, inner)
  if (mid) grad.addColorStop(0.42, mid)
  grad.addColorStop(1, outer)
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  return c
}

export function stampGlow(ctx, stamp, x, y, radius, alpha) {
  if (alpha <= 0.005) return
  ctx.globalAlpha = Math.min(1, Math.max(0, alpha))
  ctx.drawImage(stamp, x - radius, y - radius, radius * 2, radius * 2)
}
```

### Bespoke Per-Chapter Act 3 VFX Ideas
Give each Card-Free Act 3 3D sculpture its own live canvas aura behind/around the model:
- *Cozy Starter / Cabin:* Warm flickering amber hearth stamp (`0.85 + 0.15 * Math.sin(t * 4.2)`).
- *High-Speed Rocket / Launch:* Ignites as `localP` crosses `0.16 → 0.78`: model vibrates (`Math.sin(t * 58) * 3.4px`) and lifts `-118px` upward, floor `.chapShadow` shrinks & fades (`1 - ign * 0.72`), while `canvas-fx` renders a dual-core cyan/gold plasma flame cone, billowing white launchpad smoke puffs, and ejecting sparks!
- *E-Commerce / High-Throughput:* Expanding concentric Perspective Doppler / Cache ellipse rings (`ctx.ellipse`).
- *Enterprise Citadel / Flagship:* Dual cyan core halo + golden crown beacon + upward crane camera motion.

---

## 2. Gesture-Gated Procedural Web Audio Soundscape (`src/audio.js`)

Zero external `.mp3` files! Synthesize clean, crystalline sound design via Web Audio (`AudioContext` + `DynamicsCompressorNode`), strictly muted by default until the visitor clicks the `.sound` equalizer HUD button (`aria-pressed="false" → "true"`):

```js
export function createAudio(button) {
  let ctx, master, noise, enabled = false, prev = null, lastHover = 0, lastWhoosh = 0
  const ac = new AbortController()
  const opts = { signal: ac.signal }

  function init() {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.gain.value = 0.44
    const comp = ctx.createDynamicsCompressor()
    master.connect(comp).connect(ctx.destination)
    noise = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate)
    const ch = noise.getChannelData(0)
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1
  }

  function tone(f1, f2, gain, dur, delay = 0, type = 'sine', attack = 0.008) {
    if (!ctx) return
    const at = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(f1, at)
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), at + dur)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, at)
    env.gain.exponentialRampToValueAtTime(gain, at + attack)
    env.gain.exponentialRampToValueAtTime(0.0001, at + dur)
    osc.connect(env).connect(master)
    osc.start(at); osc.stop(at + dur + 0.03)
  }

  function noiseSweep(f1, f2, gain, dur, delay = 0, q = 1.5) {
    if (!ctx) return
    const at = ctx.currentTime + delay
    const src = ctx.createBufferSource(); src.buffer = noise
    const filt = ctx.createBiquadFilter(); filt.type = 'bandpass'; filt.Q.value = q
    filt.frequency.setValueAtTime(f1, at)
    filt.frequency.exponentialRampToValueAtTime(Math.max(30, f2), at + dur)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, at)
    env.gain.exponentialRampToValueAtTime(gain, at + 0.08)
    env.gain.exponentialRampToValueAtTime(0.0001, at + dur)
    src.connect(filt).connect(env).connect(master)
    src.start(at); src.stop(at + dur + 0.03)
  }

  const chime = (base = 587) => {
    tone(base, base * 1.003, 0.085, 0.65, 0, 'sine')
    tone(base * 1.5, base * 1.503, 0.045, 0.55, 0.04, 'triangle')
  }

  button?.addEventListener('click', async () => {
    if (!ctx) init()
    if (!enabled) {
      await ctx.resume()
      master.gain.setTargetAtTime(0.44, ctx.currentTime, 0.015)
      enabled = true; chime(659.25)
    } else {
      enabled = false
      master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.015)
    }
    button.setAttribute('aria-pressed', String(enabled))
    const label = button.querySelector('span')
    if (label) label.textContent = enabled ? 'صدای روشن' : 'صدای خاموش'
  }, opts)

  document.addEventListener('pointerover', e => {
    const el = e.target.closest('button,summary')
    if (!enabled || !el || el === button || el.contains(e.relatedTarget) || ctx.currentTime - lastHover < 0.11) return
    lastHover = ctx.currentTime
    tone(780, 960, 0.025, 0.1, 0, 'sine')
  }, opts)

  function sync(p) {
    const old = prev; prev = p
    if (!enabled || old === null || p === old || document.hidden) return
    const crossed = th => (old < th && p >= th) || (old > th && p <= th)
    if (crossed(0.255)) noiseSweep(280, 2400, 0.15, 0.45)
    if (crossed(0.595)) { tone(92, 42, 0.2, 0.9, 0, 'sawtooth', 0.03); noiseSweep(140, 980, 0.25, 1.0, 0.02, 0.8) }
    if (crossed(0.895)) [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, f, 0.05, 0.45, i * 0.075))
  }

  return { sync, ping: (f = 740) => enabled && chime(f), stop: () => { ac.abort(); ctx?.close() } }
}
```

---

## 3. Zero-Reflow Particle Wordmark Signature Finale (`src/finale.js`)

At the bottom of the page (`.signature`), rasterize the brand name (`BRAND.name`) onto an offscreen canvas once `document.fonts.ready` resolves, sample alpha pixels on a `5px` grid into `[x, y, ox, oy, r]` tuples, and swirl them together into the crisp DOM gradient wordmark when scrolled into view!

**Zero-Reflow Rule:** Pass cached `(time, currentScrollY, viewH, sigTop)` from `engine.js` (`sigTop` measured ONLY inside `measure()`), never calling `section.getBoundingClientRect()` per frame, and stop drawing once `t > 2.2s` (`finished = true`):

```js
const clamp = x => Math.min(1, Math.max(0, x))
const smooth = x => x * x * (3 - 2 * x)

export function createFinale(section, brandName, reduced) {
  const canvas = section?.querySelector('canvas')
  if (!canvas) return () => {}
  const ctx = canvas.getContext('2d')
  const W = 1500, H = 460
  const particles = []
  let started = null, finished = false

  if (reduced) {
    section.style.setProperty('--ready', 1)
    return () => {}
  }

  document.fonts.ready.then(() => {
    ctx.clearRect(0, 0, W, H)
    ctx.fillStyle = '#38bdf8'
    ctx.font = '900 156px "Vazirmatn Variable", sans-serif'
    ctx.textAlign = 'center'
    ctx.direction = 'rtl'
    ctx.fillText(brandName, W / 2, 275)
    const data = ctx.getImageData(0, 0, W, H).data
    for (let y = 0; y < H; y += 5) {
      for (let x = 0; x < W; x += 5) {
        if (data[(y * W + x) * 4 + 3] < 120) continue
        const i = particles.length
        particles.push([x, y, Math.sin(i * 13.37) * 680, Math.cos(i * 29.11) * 260, (i * 0.618034) % 1])
      }
    }
    ctx.clearRect(0, 0, W, H)
  })

  return (time, currentScrollY, viewH, sigTop) => {
    if (sigTop - currentScrollY > viewH * 0.94) {
      if (started !== null) {
        started = null; finished = false
        section.style.setProperty('--ready', 0)
        ctx.clearRect(0, 0, W, H)
      }
      return
    }
    if (!particles.length || finished) return
    started ??= time
    const t = (time - started) / 1000
    const ready = smooth(clamp((t - 1.35) / 0.55))
    section.style.setProperty('--ready', ready)
    ctx.clearRect(0, 0, W, H)
    if (t > 2.2) { finished = true; return }

    for (let i = 0; i < particles.length; i++) {
      const [x, y, ox, oy, r] = particles[i]
      const u = smooth(clamp((t - r * 0.42) / 1.12))
      const k = 1 - u
      ctx.fillStyle = r > 0.72 ? '#fbbf24' : r > 0.3 ? '#38bdf8' : '#e0f2fe'
      ctx.globalAlpha = (0.45 + r * 0.55) * (1 - ready)
      const sz = 2.6 + u * 2.2
      ctx.fillRect(x + k * ox + 90 * k * Math.sin(5 * u + r * 6), y + k * oy, sz, sz)
    }
    ctx.globalAlpha = 1
  }
}
```
