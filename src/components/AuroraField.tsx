// UI-SPEC 7.16: the station's living aurora over survey contour lines, leaning toward the pointer. One small
// WebGL2 shader, no library; without WebGL2 the 2D aurora band stands in.

import { useEffect, useRef, useState } from 'react'
import { AuroraBand } from './AuroraBand.tsx'
import styles from './AuroraField.module.css'

// rAF timestamps jitter; without the slack a 60 Hz display would drop to 20 fps.
const MIN_FRAME_MS = 1000 / 30 - 2
const MAX_PIXEL_RATIO = 1.5
const STILL_TIME = 40
const POINTER_EASE = 0.06

const VERTEX = `#version 300 es
in vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }`

const FRAGMENT = `#version 300 es
precision mediump float;
uniform vec2 res;
uniform float time;
uniform vec3 pointer;
uniform vec3 colorA;
uniform vec3 colorB;
uniform vec3 lineColor;
uniform vec2 alphas;
out vec4 color;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }

void main() {
  vec2 uv = gl_FragCoord.xy / res;
  float aspect = res.x / res.y;
  vec2 p = vec2(uv.x * aspect, uv.y);
  float d = distance(p, vec2(pointer.x * aspect, pointer.y));
  float near = exp(-d * d * 7.0) * pointer.z;

  vec2 q = p * 1.5 + vec2(0.0, time * 0.008);
  float height = fbm(q + fbm(q * 1.3 + time * 0.015) * 0.6) + near * 0.16;
  float bands = height * 14.0;
  float edge = min(fract(bands), 1.0 - fract(bands));
  float contour = 1.0 - smoothstep(0.0, fwidth(bands) * 1.4, edge);

  float x = p.x * 1.1 + time * 0.012;
  float crest = 0.66 + 0.11 * sin(x * 2.2 + time * 0.04) + 0.08 * fbm(vec2(x * 1.4, time * 0.02));
  float streaks = fbm(vec2(p.x * 7.0 + time * 0.03, p.y * 0.5));
  float curtain = smoothstep(crest - 0.42, crest, uv.y) * (1.0 - smoothstep(crest, crest + 0.1, uv.y));
  float glow = curtain * (0.4 + 0.6 * streaks) + near * (0.12 + 0.3 * curtain);
  vec3 hue = mix(colorA, colorB, clamp(uv.x * 0.9 + streaks * 0.35 - 0.12, 0.0, 1.0));

  float a = clamp(glow * alphas.x, 0.0, 1.0);
  float l = contour * alphas.y * (0.3 + near * 1.8) * (1.0 - uv.y * 0.35);
  color = vec4(hue * a + lineColor * l * (1.0 - a), a + l * (1.0 - a));
}`

type Rgb = [number, number, number]

const probe = typeof document === 'undefined' ? undefined : document.createElement('canvas').getContext('2d')

/** Any CSS colour as 0 to 1 channels, by letting the browser normalise it. */
function rgb(css: string): Rgb {
  if (!probe) return [0, 0, 0]
  probe.fillStyle = '#000'
  probe.fillStyle = css.trim()
  const value = probe.fillStyle
  if (value.startsWith('#')) return [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16) / 255) as Rgb
  const [r, g, b] = value.match(/[\d.]+/g)!.map(Number)
  return [r / 255, g / 255, b / 255]
}

function compile(gl: WebGL2RenderingContext): WebGLProgram | undefined {
  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)
    if (!shader) return undefined
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return undefined
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : undefined
}

function supportsWebgl2(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2')
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return gl !== null
}

/** Starts drawing on the canvas and returns the stop function; a shader the GPU refuses leaves it empty. */
function start(canvas: HTMLCanvasElement, interactive: boolean): (() => void) | undefined {
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false })
  if (!gl) return undefined
  const program = compile(gl)
  if (!program) return undefined
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const corner = gl.getAttribLocation(program, 'corner')
  gl.enableVertexAttribArray(corner)
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)
  const at = (name: string) => gl.getUniformLocation(program, name)
  const u = { res: at('res'), time: at('time'), pointer: at('pointer'), a: at('colorA'), b: at('colorB'), line: at('lineColor'), alphas: at('alphas') }

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const target = { x: 0.7, y: 0.6, z: 0 }
  const pointer = { ...target }
  let visible = true
  let frame = 0
  let last = -Infinity

  function readColours() {
    const style = getComputedStyle(canvas)
    const bg = rgb(style.getPropertyValue('--bg'))
    const light = bg[0] + bg[1] + bg[2] > 1.5
    gl!.uniform3fv(u.a, rgb(style.getPropertyValue('--aurora-a')))
    gl!.uniform3fv(u.b, rgb(style.getPropertyValue('--aurora-b')))
    gl!.uniform3fv(u.line, rgb(style.getPropertyValue('--line-strong')))
    gl!.uniform2f(u.alphas, light ? 0.3 : 0.55, light ? 0.75 : 0.6)
  }

  function draw(ms: number) {
    const ratio = Math.min(devicePixelRatio, MAX_PIXEL_RATIO)
    const width = Math.round(canvas.clientWidth * ratio)
    const height = Math.round(canvas.clientHeight * ratio)
    if (!width || !height) return
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    pointer.x += (target.x - pointer.x) * POINTER_EASE
    pointer.y += (target.y - pointer.y) * POINTER_EASE
    pointer.z += (target.z - pointer.z) * POINTER_EASE
    gl!.viewport(0, 0, width, height)
    gl!.uniform2f(u.res, width, height)
    gl!.uniform1f(u.time, ms / 1000)
    gl!.uniform3f(u.pointer, pointer.x, pointer.y, pointer.z)
    gl!.drawArrays(gl!.TRIANGLES, 0, 3)
  }

  const drawStill = () => draw(STILL_TIME * 1000)
  function tick(now: number) {
    frame = requestAnimationFrame(tick)
    if (now - last < MIN_FRAME_MS) return
    last = now
    draw(now)
  }
  function resume() {
    cancelAnimationFrame(frame)
    if (still) drawStill()
    else if (visible && !document.hidden) frame = requestAnimationFrame(tick)
  }

  function onPointer(event: PointerEvent) {
    const box = canvas.getBoundingClientRect()
    target.x = (event.clientX - box.left) / box.width
    target.y = 1 - (event.clientY - box.top) / box.height
    target.z = event.pointerType === 'mouse' ? 1 : 0.6
  }
  const onLeave = () => (target.z = 0)

  readColours()
  const onTheme = () => {
    readColours()
    if (still) drawStill()
  }
  const themes = new MutationObserver(onTheme)
  themes.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  const scheme = matchMedia('(prefers-color-scheme: light)')
  scheme.addEventListener('change', onTheme)
  const seen = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    resume()
  })
  seen.observe(canvas)
  const resized = new ResizeObserver(() => still && drawStill())
  resized.observe(canvas)
  document.addEventListener('visibilitychange', resume)
  if (interactive && !still) {
    addEventListener('pointermove', onPointer)
    document.documentElement.addEventListener('pointerleave', onLeave)
  }
  resume()

  return () => {
    cancelAnimationFrame(frame)
    themes.disconnect()
    scheme.removeEventListener('change', onTheme)
    seen.disconnect()
    resized.disconnect()
    document.removeEventListener('visibilitychange', resume)
    removeEventListener('pointermove', onPointer)
    document.documentElement.removeEventListener('pointerleave', onLeave)
  }
}

/** The aurora field, filling its positioned parent. `interactive` makes it lean toward the pointer. */
export function AuroraField({ interactive = false, className }: { interactive?: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [webgl2] = useState(supportsWebgl2)

  useEffect(() => {
    if (webgl2) return start(ref.current!, interactive)
  }, [interactive, webgl2])

  if (!webgl2) return <AuroraBand className={className} />
  return <canvas ref={ref} aria-hidden="true" className={[styles.field, className].filter(Boolean).join(' ')} />
}
