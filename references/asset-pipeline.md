# Master-Image to Isolated-Layer Asset Pipeline (`S1..S4` Protocol)

Ramotale 3D worlds derive their registration accuracy and studio lighting cohesion from **one master render per act (`S1`, `S2`, `S3`, `S4`)** decomposed into pixel-registered transparent layers, backed by an inpainted clean background plate.

---

## 1. Two-Stage Prompting Workflow

Never ask the user or image generator for 25 loose props upfront without a master composition — loose props have mismatched perspective, mismatched rim lighting, and broken scale.

### Stage A — Master Scene Prompts (`S1` .. `S4`)
Design 3 or 4 `16:9` (`2720×1530` or `1600×900`) master compositions first:
- **`S1` (Hero World):** Full 3D diorama with clear foreground corner framing elements (e.g., pine branches, curtains, arches), mid-ground hero character/object on a floating or grounded pedestal, orbiting accents, and a rich background sky/horizon with clean negative space on the reading side (`right` for RTL Persian, `left` for LTR) for kinetic copy.
- **`S2` (Trajectory / Deconstruction World):** Clean studio daylight or frost backdrop featuring the hero in motion (e.g., riding a vehicle/board or exploding into internal engineering modules) plus 3–4 clearly separated floating hardware/ingredient satellites.
- **`S3` (Full-Stage 3D Lineup):** 3 or 4 distinct 3D architectural/product sculptures arranged cleanly side-by-side on a neutral studio ground with zero overlap so each sculpture extracts cleanly at full resolution for Card-Free Act 3 chapters.
- **`S4` (Living Interior / Finale Room):** Locked `16:9` cozy interior (e.g., candlelit NOC control room, artisan workshop, Yalda studio) with live screens/windows in the background, the hero character seated/standing in the midground, and an atmospheric foreground table/props group.

### Stage B — Per-Layer Isolation Prompts
Once the user approves `S1..S4`, generate (or give the user individual prompts for) each movable layer from its master image:
> `Isolate only the <Exact Element Name> from this image in its exact original position, scale, perspective, and lighting, keeping the rest of the 16:9 canvas completely transparent (or pure solid white #FFFFFF). Do not crop, zoom, or alter lighting.`

**Crucial Rigging Rule:** Whenever a scene features a character/mascot, **always isolate its movable accessories as separate layers too** (e.g., `Lantern`, `Scarf`, `Goggles`, `Hoverboard`, `Office chair`, `Handheld device`). Having clean separate PNGs for the chair, hoverboard, lantern, and scarf allows exact alpha-mask surgical splitting for 60–120 FPS WebGL skeletal mesh animation with zero new renders!

---

## 2. Automated SHA256 Deduplication

Raw export folders frequently contain accidental `(1).png` or `(2).png` duplicates. Before processing, hash every file with SHA256 and delete only **byte-identical** duplicates (never delete by filename pattern alone without verifying identical content hashes). See [`../scripts/prepare-atlas.mjs`](../scripts/prepare-atlas.mjs).

---

## 3. Tight RGBA Extraction & Normalized `atlas.json`

Every isolated layer PNG (`2720×1530`) is scanned for non-transparent pixels (`alpha > 24`):
1. Record its exact normalized percentage bounding box relative to the `16:9` master canvas:
   ```json
   {
     "s1_island": { "x": 11.985, "y": 59.085, "w": 40.037, "h": 34.314, "cx": 32.004, "cy": 76.242, "ratio": 2.0743 }
   }
   ```
2. Crop tightly (`pad = 6..12px`), resize to sensible GPU texture budgets (`maxDim = 760..1100px` via `lanczos3`), and encode as `.webp` (`quality: 90, alphaQuality: 95`).
3. **Zoomed Export Check:** Occasionally an AI isolation tool zooms a small prop (like a single pomegranate `s4_pom_l`) to fill the frame instead of keeping its 16:9 position. Always verify extracted `w%` against the master `S*.jpg`; if an isolated prop was zoomed, keep its high-res WebP crop and supply an explicit coordinate override (`ATLAS_OVERRIDES = { s4_pom_l: { x: 84.0, y: 59.8, w: 7.2 } }`) in `engine.js`.

---

## 4. Clean Background Plate Synthesis (Anisotropic Harmonic Inpainting)

Never move foreground layers over the raw `S1.jpg` or `S4.jpg` master image — moving a layer reveals a frozen duplicate of itself baked into the master JPG, and trying to assemble a room solely from isolated props leaves missing desks, walls, or horizons!

Instead, create `s1_sky_bg.webp` and `s4_room_bg.webp` (`1600×900`) directly from `S1.jpg` / `S4.jpg` by:
1. Building a union mask of all movable foreground layers (dilated by `14–22px`).
2. Running multi-scale **anisotropic Jacobi harmonic diffusion** inside the masked pixels:
   - **Horizontal bias (`wx = 3.5, wy = 1.0`) in upper sky/horizon zones (`y < 0.80`):** Prevents bright bottom snow or floor colors from bleeding upward into a dark night sky while preserving smooth horizontal horizon bands!
   - **Isotropic smoothing (`wx = 1.0, wy = 1.0`) in interior floors/walls:** Smoothly reconstructs tile floors and ambient wall gradients behind swiveling chairs and foreground tables.
3. Add subtle deterministic micro-dither (`±1.5` RGB) to inpainted regions to prevent 8-bit WebP gradient banding.

---

## 5. Surgical Alpha-Mask Splitting for Articulated Character Rigs

When preparing character layers for [`webgl-character-rig.md`](./webgl-character-rig.md):
- **Never cut accessories out of a character body using naive RGB color thresholds alone** (warm candlelight bouncing onto white fur will get sliced off by mistake!).
- Instead, align the **isolated accessory PNG's alpha channel** (`S1/Lantern`, `S2/Lantern`, `S4/Scarf`), dilate its alpha by `3–4px` (`dilateAlpha`), and subtract it smoothly below the hand/collar clasp (`smoothstep` feather over `2.5%` UV).
- **Tucked Shoulder Overlap Cap for Waving Limbs:** When slicing a waving arm/wing (`s4_rig_wing_l.webp`) away from a torso where a collar or scarf sits over the shoulder:
  1. Exclude 100% of collar/scarf pixels using the isolated scarf's dilated alpha mask so zero red/colored fringe leaks onto the wing.
  2. Extend the wing's inner shoulder root `18–22px` inward using the nearest clean fur pixels, fading out smoothly. Because the wing layer is drawn **behind** the torso/scarf layer in WebGL, rotating the wing `+65°` upward to wave hello reveals clean fur tucked seamlessly under the scarf with **zero gap and zero mesh pinching**!
- Always output a visual QA contact sheet (`shots/rig-layers-qa.jpg` and `shots/rig-align-qa.jpg`) and inspect it with `read_file` before wiring WebGL.
