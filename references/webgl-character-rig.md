# 60–120 FPS Live2D-Style WebGL Deformable Skeletal Mesh Character Engine

When a scroll act features an expressive 3D/2.5D character or mascot, **never stretch an 8-frame sprite sheet across several seconds of scroll** — 8 discrete poses over 3 seconds plays at ~2.5 FPS and feels choppy regardless of page frame rate.

Instead, build a **real-time WebGL deformable `22×22` triangle mesh rig** directly from the high-resolution studio-master character + isolated accessory PNGs (`Lantern`, `Scarf`, `Hoverboard`, `Chair`, `Wing`). Total GPU cost is **`< 0.15ms` per frame** (`85–115+ FPS`), portable HTML size *shrinks* by ~40% compared to 24 sprite frames, and every motion runs continuously at the display's native refresh rate.

---

## 1. Capabilities of the Ramotale WebGL Mesh Rig

1. **Zero-Allocation Vertex Deformation:** Pre-allocated `Float32Array` UV and position buffers updated via `gl.bufferSubData` with zero per-frame garbage collection.
2. **Real Cheek-Sampled Fragment-Shader Eye Blinking:** Instead of painting a flat colored oval over the eyes, the fragment shader samples the character's **own real feathered/skin pixels directly above each eye** (`eye.y - eye.w * 1.18`) and draws a curved smiling eyelash crease as the lid closes — matching nocturnal, daylight, or neon lighting 100% automatically!
3. **2nd-Order Newtonian Spring-Damper Pendulums:** Hanging props (lanterns, charms, cables) attach directly to the **live deformed hand UV `(hx, hy)`** and integrate real angular acceleration (`-k * angle - d * angVel + handVelX * inertia + wind + scrollTorque`).
4. **Traveling Sine-Wave Cloth Simulation:** Scarves, capes, ribbons, and hair deform with traveling waves (`sin(dist * freq - t * speed)`) whose speed and amplitude scale dynamically with scroll velocity `vel`.
5. **Split-Swivel Furniture + Tucked Articulated Limbs:**
   - Office chairs or pedestals split smoothly across their stem (`smoothstep(0.72, 0.60, v)`): caster wheels at the bottom (`v > 0.72`) stay **100% planted on the floor tiles**, while the upper seat, backrest, and seated character swivel horizontally in 2.5D perspective!
   - Waving arms/wings sliced with an inward shoulder cap (`asset-pipeline.md` §5) render **behind** the collar/scarf and rotate `+65°` upward with quadratic wing-tip rubber-hose follow-through (`tipDist * tipDist`) — zero seam, zero mesh pinching!

---

## 2. Reusable WebGL Mesh Core (`src/character-rig.js`)

```js
const clamp = x => Math.min(1, Math.max(0, x))
const smooth = x => { const t = clamp(x); return t * t * (3 - 2 * t) }
export const smoothstep = (e0, e1, x) => smooth((x - e0) / (e1 - e0))

const VS_SRC = `
attribute vec2 a_pos;
attribute vec2 a_uv;
varying vec2 v_uv;
void main() {
  v_uv = a_uv;
  gl_Position = vec4(a_pos.x * 2.0 - 1.0, 1.0 - a_pos.y * 2.0, 0.0, 1.0);
}
`

const FS_SRC = `
precision mediump float;
uniform sampler2D u_tex;
uniform float u_opacity;
uniform float u_blink;
uniform vec4 u_eye0; // (u, v, rx, ry)
uniform vec4 u_eye1;
uniform float u_glow;
uniform vec3 u_glowCol;
varying vec2 v_uv;

vec4 applyEyeBlink(vec4 baseCol, vec2 uv, vec4 eye, float blink) {
  if (blink <= 0.01 || eye.z <= 0.001) return baseCol;
  vec2 d = (uv - eye.xy) / eye.zw;
  float r2 = dot(d, d);
  if (r2 > 1.55) return baseCol;

  float inside = 1.0 - smoothstep(0.78, 1.38, r2);
  float smileCurve = -0.18 + 0.34 * d.x * d.x;
  float lidEdge = mix(-1.25, 0.85, blink) + smileCurve * blink;

  vec2 lidUv = vec2(uv.x, eye.y - eye.w * 1.18);
  vec4 lidSkin = texture2D(u_tex, lidUv);
  lidSkin.rgb *= mix(0.92, 1.04, smoothstep(-1.1, 0.6, d.y));

  float covered = smoothstep(lidEdge + 0.24, lidEdge - 0.16, d.y);
  float crease = exp(-pow((d.y - lidEdge) * 4.8, 2.0))
               * smoothstep(0.18, 0.72, blink)
               * (1.0 - smoothstep(0.65, 1.12, abs(d.x)));
  vec3 outRgb = mix(baseCol.rgb, lidSkin.rgb, covered * inside);
  outRgb = mix(outRgb, vec3(0.08, 0.11, 0.17), crease * inside * 0.82);
  return vec4(outRgb, baseCol.a);
}

void main() {
  vec4 col = texture2D(u_tex, v_uv);
  if (col.a < 0.004) discard;
  col = applyEyeBlink(col, v_uv, u_eye0, u_blink);
  col = applyEyeBlink(col, v_uv, u_eye1, u_blink);
  if (u_glow > 0.005) col.rgb += u_glowCol * u_glow * col.a;
  gl_FragColor = vec4(col.rgb, col.a * u_opacity);
}
`

// Aspect-corrected 2D rotation around pivot (px, py) where ar = width / height
// Note: In screen UV space (+x right, +y down), positive `rad` rotates CLOCKWISE.
export function rotPt(x, y, px, py, rad, ar) {
  const dx = (x - px) * ar
  const dy = y - py
  const c = Math.cos(rad), s = Math.sin(rad)
  return [px + (dx * c - dy * s) / ar, py + (dx * s + dy * c)]
}

// Natural periodic blink with occasional cute double-blink
export function evalBlink(t, offset = 0) {
  const period = 3.9
  const cyc = (t + offset) % period
  const doubleBlink = (Math.floor((t + offset) / period) % 4) === 2
  const pulse = x => (x < 0 || x > 0.17) ? 0 : Math.sin((x / 0.17) * Math.PI) ** 1.35
  return clamp(Math.max(pulse(cyc - 0.35), doubleBlink ? pulse(cyc - 0.62) : 0))
}

export function createMeshRenderer(canvas) {
  const gl = canvas?.getContext('webgl', {
    alpha: true, antialias: true, premultipliedAlpha: false, powerPreference: 'high-performance'
  })
  if (!gl) return null

  const compile = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s
  }
  const prog = gl.createProgram()
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS_SRC))
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS_SRC))
  gl.linkProgram(prog); gl.useProgram(prog)
  gl.enable(gl.BLEND)
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

  const locPos = gl.getAttribLocation(prog, 'a_pos')
  const locUv = gl.getAttribLocation(prog, 'a_uv')
  const uOp = gl.getUniformLocation(prog, 'u_opacity')
  const uBl = gl.getUniformLocation(prog, 'u_blink')
  const uE0 = gl.getUniformLocation(prog, 'u_eye0')
  const uE1 = gl.getUniformLocation(prog, 'u_eye1')
  const uGl = gl.getUniformLocation(prog, 'u_glow')
  const uGc = gl.getUniformLocation(prog, 'u_glowCol')
  gl.uniform1i(gl.getUniformLocation(prog, 'u_tex'), 0)

  function createTexture(img) {
    const tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    const upload = () => {
      if (!img?.complete || !img.naturalWidth) return false
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
      return true
    }
    const obj = { tex, upload, uploaded: upload() }
    if (!obj.uploaded && img) img.addEventListener('load', () => { obj.uploaded = upload() }, { once: true })
    return obj
  }

  function createGrid(nx, ny) {
    const vertCount = (nx + 1) * (ny + 1)
    const uvArr = new Float32Array(vertCount * 2)
    const posArr = new Float32Array(vertCount * 2)
    let k = 0
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        uvArr[k] = posArr[k] = i / nx
        uvArr[k + 1] = posArr[k + 1] = j / ny
        k += 2
      }
    }
    const indices = new Uint16Array(nx * ny * 6)
    let m = 0
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1
        indices[m++] = a; indices[m++] = c; indices[m++] = b
        indices[m++] = b; indices[m++] = c; indices[m++] = d
      }
    }
    const makeBuf = (target, data, usage) => {
      const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, usage); return b
    }
    return {
      vertCount, uvArr, posArr, idxCount: indices.length,
      posBuf: makeBuf(gl.ARRAY_BUFFER, posArr, gl.DYNAMIC_DRAW),
      uvBuf: makeBuf(gl.ARRAY_BUFFER, uvArr, gl.STATIC_DRAW),
      idxBuf: makeBuf(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW)
    }
  }

  function drawGrid(grid, texWrap, { opacity = 1, blink = 0, eyes = null, glow = 0, glowCol = [1, 0.72, 0.25] } = {}) {
    if (!texWrap || opacity <= 0.004) return
    if (!texWrap.uploaded && !(texWrap.uploaded = texWrap.upload())) return
    gl.bindTexture(gl.TEXTURE_2D, texWrap.tex)
    gl.uniform1f(uOp, opacity); gl.uniform1f(uBl, blink)
    if (eyes?.length >= 2) {
      gl.uniform4f(uE0, eyes[0].u, eyes[0].v, eyes[0].rx, eyes[0].ry)
      gl.uniform4f(uE1, eyes[1].u, eyes[1].v, eyes[1].rx, eyes[1].ry)
    } else {
      gl.uniform4f(uE0, 0, 0, 0, 0); gl.uniform4f(uE1, 0, 0, 0, 0)
    }
    gl.uniform1f(uGl, glow); gl.uniform3f(uGc, glowCol[0], glowCol[1], glowCol[2])

    gl.bindBuffer(gl.ARRAY_BUFFER, grid.posBuf)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, grid.posArr)
    gl.enableVertexAttribArray(locPos); gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0)
    gl.bindBuffer(gl.ARRAY_BUFFER, grid.uvBuf)
    gl.enableVertexAttribArray(locUv); gl.vertexAttribPointer(locUv, 2, gl.FLOAT, false, 0, 0)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, grid.idxBuf)
    gl.drawElements(gl.TRIANGLES, grid.idxCount, gl.UNSIGNED_SHORT, 0)
  }

  function resize(cssW, cssH) {
    const dpr = Math.min(devicePixelRatio || 1, 1.5)
    const w = Math.max(2, Math.round(cssW * dpr)), h = Math.max(2, Math.round(cssH * dpr))
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    gl.viewport(0, 0, w, h)
  }

  return { createTexture, createGrid, drawGrid, resize, clear: () => gl.clear(gl.COLOR_BUFFER_BIT) }
}
```

---

## 3. Offline Single-File Image Inlining Pattern for WebGL Textures

To ensure WebGL rig textures work 100% offline from `file://` in a single-file `.html` bundle without `fetch()` CORS failures:
1. Render a hidden `<div className="rigBank" hidden aria-hidden="true">` in JSX containing `<img key={src} data-tex={src} src={src} alt="" />` for each rig WebP.
2. `share.mjs` automatically rewrites `src={src}` to base64 `data:image/webp;base64,...` URIs.
3. Pass `document.querySelector(\`.rigBank img[data-tex="\${name}"]\`)` directly into `createTexture(img)`.

---

## 4. Joint & Landmark Calibration Checklist

Never guess UV bone pivots blindly:
1. Render a `10×10` cyan/yellow UV coordinate grid (`0.1 .. 0.9`) directly over the cropped character PNG (`shots/rig-uv-grid.jpg`) and read exact eye centers `(u, v, rx, ry)`, neck pivot, shoulder pivots, hand clasp UV, and chair stem UV visually.
2. Leave `8–12%` transparent padding inside the WebGL canvas box (`box = { x0: 0.10, y0: 0.08, w: 0.82, h: 0.86 }`) so raised arms, swinging pendulums, and leap stretch never clip against the canvas border.
3. Verify Newtonian pendulum signs in screen coordinates (`+y` is down): moving the hand rightward (`handVelX > 0`) accelerates `pendAng > 0` (`+ handVelX * inertia`), lagging the hanging weight leftward (`dx' = -dy * sin(rad) < 0`).
