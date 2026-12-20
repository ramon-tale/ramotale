# 60–120 FPS WebGL2 360° Cylindrical Surface Renderer (Symmetrical Hero Objects)

When the hero subject is a **round or radially symmetrical 3D object** (a pomegranate, perfume bottle, luxury watch case, smart speaker, ceramic vessel, or orb), crossfading 5–9 turntable renders produces ugly double-contour ghosting, while generating a 120-frame video may not be available.

Instead, separate **world-space diffuse illumination** from **high-frequency surface detail** across 5–8 turntable views (`turn.mjs`), unwrap the high-frequency peel onto a seamless cylindrical longitude atlas (`map.webp`), and spin it continuously at **60–120 FPS** in a tiny WebGL2 shader (`surface-gl.js`) while preserving the object's exact crown, contour, and fixed studio key light!

---

## 1. Build-Time Surface Atlas Generator (`turn.mjs`)

Given 5–8 clean turntable PNG views of the object sorted around 360°:
1. Extract and normalize each view to `(width, height)` (e.g., `800×906`).
2. Blur each view (`blur(14)`) to isolate low-frequency studio lighting (`view.light`), and subtract `view.raw - view.light` to extract pure high-frequency surface texture/grain!
3. Measure each scanline's horizontal center and radius `[mid, radius]` (`profile.json`) from view `0`.
4. Project high-frequency detail from all views onto a seamless `2048 × height` longitude strip (`map.webp`), smoothly blending overlapping camera seams (`smoothstep` over `10.5%` longitude).
5. Replace the interior of view `0` with its smooth diffuse lighting envelope (`light.webp`), preserving crisp outer contours and non-rotating crowns/stems!

```js
// turn.mjs — Build-time cylindrical peel & fixed world-light separator
import fs from 'node:fs'
import sharp from 'sharp'

export async function buildCylindricalSurface(viewFiles, outDir = 'src/surface', width = 800, height = 906, around = 2048) {
  fs.mkdirSync(outDir, { recursive: true })
  const views = []

  for (const file of viewFiles) {
    const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    let l = info.width, r = 0, t = info.height, b = 0
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 20) data[i] = 0
      if (data[i] < 65) continue
      const x = (i >> 2) % info.width, y = Math.floor((i >> 2) / info.width)
      if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y
    }
    const pad = 6
    const rect = {
      left: Math.max(0, l - pad),
      top: Math.max(0, t - pad),
      width: Math.min(info.width, r + pad + 1) - Math.max(0, l - pad),
      height: Math.min(info.height, b + pad + 1) - Math.max(0, t - pad)
    }
    const image = sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
      .extract(rect)
      .resize(width, height, { fit: 'fill' })
    const raw = await image.clone().raw().toBuffer()
    const light = await sharp(raw, { raw: { width, height, channels: 4 } }).blur(14).raw().toBuffer()
    views.push({ raw, light })
  }

  const atlas = Buffer.alloc(around * height * 3)
  const { raw, light } = views[0]
  const shape = []

  for (let y = 0; y < height; y++) {
    let l = 0, r = width - 1
    while (l < width && raw[(y * width + l) * 4 + 3] < 180) l++
    while (r > 0 && raw[(y * width + r) * 4 + 3] < 180) r--
    const radius = Math.max(1, (r - l) * 0.5)
    shape.push([Math.round((l + r) * 0.5), Math.round(radius)])

    for (let x = 0; x < around; x++) {
      const longitude = (x / around - 0.5) * views.length
      const nearest = Math.round(longitude)
      const side = longitude - nearest > 0 ? 1 : -1
      const u = Math.max(0, (Math.abs(longitude - nearest) - 0.395) / 0.105)
      const blend = 0.5 * u * u * (3 - 2 * u)
      const dst = (y * around + x) * 3

      for (let c = 0; c < 3; c++) {
        let value = 0
        for (let j = 0; j < 2; j++) {
          if (j && !blend) break
          const cam = (nearest + j * side + views.length) % views.length
          const view = views[cam]
          const phi = ((longitude - (nearest + j * side)) * 2 * Math.PI) / views.length
          const sx = Math.max(0, Math.min(width - 2, shape[y][0] + radius * Math.sin(phi)))
          const k = (y * width + Math.floor(sx)) * 4 + c
          const d0 = view.raw[k] - view.light[k]
          const d1 = view.raw[k + 4] - view.light[k + 4]
          value += (d0 + (d1 - d0) * (sx % 1)) * (j ? blend : 1 - blend)
        }
        atlas[dst + c] = Math.max(0, Math.min(255, Math.round(128 + value * 0.83)))
      }
    }
  }

  await sharp(atlas, { raw: { width: around, height, channels: 3 } }).webp({ quality: 93 }).toFile(`${outDir}/map.webp`)

  // Smooth interior diffuse light map while keeping crown (top) and contour intact
  for (let i = 0; i < raw.length; i += 4) {
    const x = (i / 4) % width, y = Math.floor(i / 4 / width)
    const [mid, r] = shape[y]
    const mask = Math.max(0, Math.min(1, (y - 187) / 96, (height - y) / 58, (r - Math.abs(x - mid)) / 34))
    for (let c = 0; c < 3; c++) raw[i + c] += Math.round((light[i + c] - raw[i + c]) * mask * 0.92)
  }
  await sharp(raw, { raw: { width, height, channels: 4 } }).webp({ quality: 94 }).toFile(`${outDir}/light.webp`)
  fs.writeFileSync(`${outDir}/profile.json`, JSON.stringify(shape))
}
```

---

## 2. Runtime WebGL2 Surface Shader (`src/surface-gl.js`)

Renders a single full-canvas triangle (`3` vertices, `< 0.05ms` GPU cost!) mapping `asin(x / radius)` onto longitude `u + angle`:

```js
export function createGpuSurface(canvas, height = 906, crownTop = 187) {
  const gl = canvas.getContext('webgl2', {
    alpha: true, antialias: false, premultipliedAlpha: false
  })
  if (!gl) return null

  const prog = gl.createProgram()
  const attach = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s))
    gl.attachShader(prog, s)
  }

  attach(gl.VERTEX_SHADER, `#version 300 es
  void main() {
    vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
    gl_Position = vec4(p, 0.0, 1.0);
  }`)

  attach(gl.FRAGMENT_SHADER, `#version 300 es
  precision highp float;
  uniform sampler2D lightMap, peel, rowMap;
  uniform float angle;
  out vec4 pixel;
  void main() {
    vec2 p = vec2(gl_FragCoord.x, ${height.toFixed(1)} - gl_FragCoord.y);
    vec2 profile = texelFetch(rowMap, ivec2(0, int(p.y)), 0).rg;
    float x = p.x - profile.x;
    vec4 light = texelFetch(lightMap, ivec2(p), 0);
    float mask = clamp(min(min((p.y - ${crownTop.toFixed(1)}) / 96.0, (${height.toFixed(1)} - p.y) / 58.0), (profile.y - abs(x)) / 34.0), 0.0, 1.0);
    float u = 0.5 + asin(clamp(x / max(1.0, profile.y), -1.0, 1.0)) / 6.283185307 + angle;
    vec3 detail = textureLod(peel, vec2(u, p.y / ${height.toFixed(1)}), 0.0).rgb - vec3(128.0 / 255.0);
    pixel = vec4(light.rgb + mask * 1.12 * detail, light.a);
  }`)

  gl.linkProgram(prog); gl.useProgram(prog)
  const uAngle = gl.getUniformLocation(prog, 'angle')

  function bind(unit, name, src, isProfile = false) {
    gl.activeTexture(gl.TEXTURE0 + unit)
    const tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, isProfile ? gl.NEAREST : gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, isProfile ? gl.NEAREST : gl.LINEAR)
    if (isProfile) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, 1, height, 0, gl.RG, gl.FLOAT, new Float32Array(src.flat()))
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src)
    }
    gl.uniform1i(gl.getUniformLocation(prog, name), unit)
  }

  return (lightImg, mapImg, profileJson) => {
    bind(0, 'lightMap', lightImg)
    bind(1, 'peel', mapImg)
    bind(2, 'rowMap', profileJson, true)
    return (turnFraction) => {
      gl.uniform1f(uAngle, turnFraction)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
  }
}
```

### Surface Emblem / Badge Rule
Never bake a logo or emblem into the cylindrical peel atlas (`map.webp`) if that skin is also reused for split/interior quarters! Keep any front emblem/badge as a separate DOM/WebGL element projected onto the rotating sphere (`dx = Math.sin(phi) * radius`, `scaleX(Math.cos(phi))`, hidden when `Math.cos(phi) <= 0`), detaching smoothly on scroll when needed.
