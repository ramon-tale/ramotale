# Full-Source Rebuild Prompts for External AI Builders

When the user asks for a **prompt** to paste into **Cursor, Lovable, Bolt, v0, Windsurf, or Replit** (instead of or after building locally), deliver a **complete, verbatim full-source specification** rather than a vague prose summary. An AI builder given prose invents generic stacked cards; an AI builder given complete working architecture reproduces 60 FPS 3D scrollytelling faithfully.

---

## 1. Workflow

1. **Build and verify first whenever possible:** If local Node/Vite tools are available, build and verify the 60 FPS project first, then generate the handoff prompt directly from the verified source files.
2. **Structure of the Handoff Prompt `.md` File:**
   1. **Project Overview:** 1 crisp paragraph describing the brand, language/direction (`dir="rtl" lang="fa"` or LTR), color arc, and 4-act scroll choreography.
   2. **Load-Bearing Architecture Rules (Do Not Alter):**
      - Single `Lenis` + single `requestAnimationFrame` loop reading `lenis.animatedScroll` directly.
      - Zero layout reads (`getBoundingClientRect`) and zero `left/top/width` or `clip-path/blur` writes inside `rAF`.
      - Zero-text arrival at `p = 0`, decoupled `.heroCluster` over `112vw` full-bleed background, and card-free Act 3 3D chapters.
      - Strict instruction: *"Reproduce every file verbatim. Do not substitute UI component libraries, ScrollTrigger, or generic pricing cards."*
   3. **Exact `package.json`:** Minimal dependencies (`react`, `react-dom`, `lenis`, `@fontsource-variable/vazirmatn` for Persian, `vite`).
   4. **Asset Manifest:** Exact filenames, dimensions, aspect ratios, and `src/atlas.json` / `src/rig-meta.json` coordinates so the user's local `public/` or `media/` files register pixel-perfectly.
   5. **Complete `## File: <path>` Blocks:** Every file (`index.html`, `src/content.js`, `src/style.css`, `src/engine.js`, `src/penguin-rig.js` or `src/surface-gl.js`, `src/canvas-fx.js`, `src/audio.js`, `src/finale.js`, `src/main.jsx`) fenced cleanly with matching opening and closing code fences.

---

## 2. Pre-Delivery Hygiene Checklist

Before delivering any handoff prompt:
- Search the entire prompt text for any forbidden competitor/source brand names or placeholder strings (`Lorem`, `Placeholder`, old reference brands) — **0 matches allowed**.
- Verify every `## File:` block has balanced triple-backtick fences and no truncated `// ... rest of code` elisions.
- Verify font imports in `package.json`, `main.jsx`, and `style.css` agree identically.

---

## 3. Target-Specific Notes to Include for the User

| Target Builder | Note to Give the User |
|---|---|
| **Lovable / Bolt** | Uses Vite + React natively. Upload the `.webp` assets into `public/` (or use the base64 single-file bundler) and keep the *"Do not install shadcn or extra animation packages"* rule at the top. |
| **v0** | Defaults to Next.js App Router — add `'use client'` at the top of the root cinema component and keep the single `startEngine()` `useEffect` inside one client boundary. |
| **Cursor / Windsurf** | Attach the `.md` specification file in an empty folder alongside the `media/` or `public/` assets; the agent can run `npm install && npm run dev` directly. |
