# Ramotale Design System & Scrollytelling Direction

This document defines the visual, typographic, spatial, and choreographic standards of **Ramotale (رامون طالع)** interactive 3D web experiences, supporting both **Persian (RTL)** and **English/International (LTR)** builds.

---

## 1. Core Spatial Philosophy

**One living 3D stage, zero visual clutter, intentional contrast shifts.**
- **Pinned Multi-Act Cinema (`900svh – 1200svh`):** Use `svh` (never `vh`) on `#cinema` and `height: 100svh` on `.pin` (`position: sticky; top: 0; overflow: hidden; contain: layout style paint;`) so mobile browser address bars never resize the stage mid-scroll. Set `overflow-x: clip` (never `overflow: hidden`) on `html, body` so `position: sticky` never breaks.
- **Day / Night Contrast Arc:** Across a 4-act pinned journey, shift the emotional temperature intentionally rather than staying on one flat background for `1100svh`:
  - *Act 1 (`0.00 – 0.25`):* Deep atmospheric nocturnal or studio ink stage (`#060d1c` / `#08050a`) — pure visual arrival, kinetic hero beats, character leap or object awakening.
  - *Act 2 (`0.25 – 0.49`):* Circular GPU portal bloom into crisp daylight paper or frost (`#edf4fa` / `#f2ece1`) — self-drawing route/trajectory + one-by-one sequential technical beats + spring-damped SVG telemetry connector wire.
  - *Act 3 (`0.49 – 0.78`):* **Card-Free Full-Stage 3D Chapters** — 3 to 4 unconstrained 3D architectural/product sculptures occupying half the viewport with bespoke scroll physics & canvas VFX, paired with staggered floating specs.
  - *Act 4 (`0.78 – 1.00`):* Return to an intimate, pixel-locked living 3D room/interior (`16:9` locked aspect container `.roomFrame`) — live animated screens, ambient steam/snow/light, and an interactive character greeting before handing off cleanly into below-the-fold editorial sections.

---

## 2. The Zero-Text Arrival & Beat-by-Beat Kinetic Copy Rule

1. **Never show text walls at `p = 0`:**
   - At `p = 0.00`, `.heroCopy` MUST have `opacity: 0; pointer-events: none;`. Let the artwork, floating layers, ambient particles, and interactive pointer drag breathe completely alone.
   - Show only a delicate bottom pill hint (e.g. `اسکرول کنید یا صحنه را با ماوس بکشید` / `Scroll or drag the scene`) that fades out by `p = 0.05`.
2. **Concise Copy Density:**
   - Hero headline: max 2 lines (`6–10` words total), pairing a crisp primary line with a gradient or italic accent line (`<em>`).
   - Trust row: 3 compact pill badges (`سرور آکبند نسل ۱۰` · `دامنه .ir رایگان` · `بازگشت وجه ۱۴ روزه`).
   - Action row: Primary pill CTA + Secondary ghost pill CTA + Interactive utility pill (e.g., one-click coupon copy with Web Audio ping & toast confirmation).
3. **Sequential Windowed Beats (Never Simultaneous Dump):**
   - Stagger beats across distinct scroll windows (`[0.038, 0.068]`, `[0.064, 0.094]`, `[0.088, 0.118]`) using pure GPU `translate3d(0, Ypx, 0) scale(...)` + `opacity` (**never** per-frame `filter: blur()`).
   - In Act 2 and Act 3, enter **one beat at a time** in the same stage slot (`inA → inB`, hold, `outA → outB`), shifting outgoing beats upward (`-26px`) and incoming beats from below (`+26px`).

---

## 3. Full-Bleed Stage vs. Decoupled Hero Cluster (Zero Edge Gaps)

A classic pitfall on `16:9` layered stages occurs when you shift the entire `.sceneFrame` horizontally at `p = 0` to center a left-aligned hero subject — pulling the background sky and corner foliage away from the viewport edge and leaving an ugly empty strip!

**The Ramotale Decoupling Pattern:**
```html
<div id="act1" class="act active">
  <div class="bgStatic" aria-hidden="true"></div>
  <div class="scene3d" aria-hidden="true">
    <div class="sceneFrame">
      <!-- 1. Full-bleed environment stays centered & covers 112vw edge-to-edge! -->
      <img class="sceneBg" src="s1_sky_bg.webp" alt="" />
      <img class="layer" data-layer="s1_aurora" src="s1_aurora.webp" alt="" />
      <img class="layer" data-layer="s1_moon" src="s1_moon.webp" alt="" />
      <img class="layer" data-layer="s1_mosque" src="s1_mosque.webp" alt="" />

      <!-- 2. ONLY the hero subject + island + orbiting props glide horizontally! -->
      <div class="heroCluster">
        <img class="layer" data-layer="s1_island" src="s1_island.webp" alt="" />
        <canvas class="s1RigCanvas" aria-hidden="true"></canvas>
        <img class="layer" data-layer="s1_crystal_l" src="s1_crystal_l.webp" alt="" />
        <img class="layer" data-layer="s1_crystal_r" src="s1_crystal_r.webp" alt="" />
      </div>

      <!-- 3. Corner lens framing branches stay anchored past viewport corners -->
      <img class="layer" data-layer="s1_pine_top" src="s1_pine_top.webp" alt="" />
      <img class="layer" data-layer="s1_pine_bot" src="s1_pine_bot.webp" alt="" />
    </div>
  </div>
</div>
```
- `.sceneFrame` uses `width: max(112vw, 188svh); aspect-ratio: 16 / 9; left: 50%; top: 50%; transform: translate3d(-50%, -50%, 0);` — giving `6vw` bleed margin on both sides so ±18° pointer drag-tilt never exposes a border.
- `.heroCluster` (`position: absolute; inset: 0;`) translates `translate3d(${(1 - textPhase) * 15.5}%, 0, 0)` on desktop, keeping the character's feet **100.00% locked** to its platform while keeping the sky seamless from pixel `0` to `1920`.
- On mobile portrait (`< 900px`), `.bgStatic` uses a matching vertical sky-to-horizon CSS gradient (never a duplicate copy of `s1_sky_bg.webp`, which would create a ghost duplicate moon/building!) and `.bgFeather` softly blends the top/bottom edges of `.sceneFrame`.

---

## 4. Colour, Ground & Surface Discipline

- **Dark Ground is Tinted Ink, Never `#000000`:** Deep arctic navy (`#060d1c`, `#040914`), midnight pomegranate ink (`#090408`, `#120710`), or obsidian slate (`#050811`). Set `background` on both `html` and `body` in the very first CSS rule to prevent white first-paint flashes.
- **Light Ground is Tinted Frost or Warm Stone, Never `#ffffff`:** Crisp arctic frost (`#edf4fa`, `#dbe9f5`) or warm editorial parchment (`#efe9df`, `#e8dfd1`).
- **Two Coordinated Accents Maximum:** One primary energy hue (e.g., electric cyan `#22d3ee` / `#0284c7` on light) + one warm cultural/seasonal counterpoint (e.g., Yalda lantern amber `#f59e0b` / `#fde68a` or ruby `#e11d48`). Never apply rainbow corner glows across feature cards.
- **Zero Stacked Backdrop-Blur Inside Pinned Stages:** Use `backdrop-filter: blur(12px)` **only** on the floating pill `<header class="glass">`. Inside `.pin`, use crisp semi-opaque tinted surfaces (`rgba(6, 15, 32, 0.80)`) with subtle `1px` borders (`rgba(148, 210, 255, 0.22)`).

---

## 5. Persian (RTL) & International (LTR) Typography

| Role | Persian (RTL) Standard | International (LTR) Standard | Sizing & Metrics |
|---|---|---|---|
| **Primary Variable Font** | `@fontsource-variable/vazirmatn` (`dir="rtl" lang="fa"`) | `Inter` / `Plus Jakarta Sans` + optional display serif (`Instrument Serif` italic) | Self-hosted/bundled; never rely on slow external font CDNs for offline builds |
| **Hero Display (`h1`)** | Weight `900–950`, `line-height: 1.12`, `letter-spacing: -0.025em` | Weight `800–900`, `line-height: 0.98–1.05`, `letter-spacing: -0.035em` | `clamp(32px, 3.8vw, 58px)` (side-by-side) or `clamp(42px, 6.5vw, 88px)` (centered) |
| **Chapter / Price Numbers** | Persian numerals (`۱۷۹`, `۳۹۹`, `۳.۹`) with `font-variant-numeric: tabular-nums` | Tabular numerals with units (`font-variant-numeric: tabular-nums`) | `clamp(40px, 4.4vw, 66px)`, weight `950` |
| **Eyebrows & Telemetry** | Weight `800`, `12.5–13px`, glowing `8px` status dot | Mono uppercase, `11–12px`, `letter-spacing: +0.14em` | Accent color, high contrast |
| **Body & FAQ Prose** | `14–16px`, `line-height: 1.75–1.85`, max-width `680px` | `15–17px`, `line-height: 1.6`, max-width `65ch` | Muted ink (`#a2b8d4` dark / `#465b78` light) |

- **RTL Directionality Rules:** Use logical properties (`inset-inline`, `padding-inline`) where symmetric, and explicit physical coordinates (`left` / `right`) for 3D stage layout so artwork on the left (`left: 4vw`) and Persian copy on the right (`right: 5vw`) never collide. Keep numeric pagination tracks (`۰۱ ۰۲ ۰۳ ۰۴`) visually ordered consistently and set `transform-origin: right center` on RTL top scroll progress meters.

---

## 6. Shapes & Motion Curves

- **Shapes:**
  - Interactive buttons, nav bars, location toggles, and trust chips: `border-radius: 999px` (pills).
  - Below-the-fold editorial feature/comparison cards: `border-radius: 24px – 28px`.
  - Spec badges & data tags: `border-radius: 10px – 12px`.
- **CSS Easing Tokens (for UI hovers, reveals, and header morphs — NEVER on scroll-driven properties!):**
  - `--ease-out: cubic-bezier(0.16, 1, 0.3, 1)` — entrances, reveals, header glass transition.
  - `--ease-pop: cubic-bezier(0.34, 1.56, 0.64, 1)` — button hover lift, coupon copy pop, tab pills.
- **Accessibility & Reduced Motion:**
  - Honor `prefers-reduced-motion: reduce`: disable Lenis smooth wheel, stop ambient sine loops and particle bursts, replace portal animations with clean opacity crossfades, and keep scroll progress mapping active and readable.
