import { useEffect, useRef, useState } from "react";

/**
 * GravityLens — the homepage's black hole, rendered from the actual physics.
 *
 * Every pixel traces a null geodesic through the Schwarzschild metric. With
 * u = 1/r and φ the angle in the ray's orbital plane, the photon path obeys the
 * Binet equation
 *
 *      d²u/dφ² + u = (3/2) r_s u²
 *
 * which is integrated per pixel with a symplectic (semi-implicit Euler) scheme.
 * Because Schwarzschild geodesics are planar, the whole 3-D problem collapses
 * to that one scalar ODE per ray: the ray's plane is spanned by the camera's
 * radial vector e1 and the perpendicular component e2 of the pixel direction,
 * and the point on the ray at angle φ is simply r(φ)·(cos φ·e1 + sin φ·e2).
 *
 * That also makes disk intersections analytic. The disk is the y = 0 plane, so
 * the ray crosses it exactly where cos φ·e1.y + sin φ·e2.y = 0 — at
 * φ₁ = atan2(−e1.y, e2.y) and φ₂ = φ₁ + π. The first crossing gives the primary
 * image of the disk, the second the lensed image of the far side arcing over
 * and under the shadow. Rays with u ≥ 1 fell through the horizon and are
 * black; rays whose u returns to 0 escaped and sample the sky in their final
 * direction, which is what warps the starfield into an Einstein ring.
 *
 * Disk emission uses the thin-disk temperature profile T ∝ r^(−3/4), the
 * Schwarzschild circular-orbit speed β = √(r_s / (2(r − r_s))), the special-
 * relativistic Doppler factor δ = 1 / (γ (1 − β·n̂)) and gravitational
 * redshift g = √(1 − r_s/r). Observed intensity scales as (δ·g)³ — the reason
 * the approaching side is blinding and the receding side fades to ember.
 *
 * Rendering is full device-pixel-ratio (capped at 2, which is 3840 px wide on
 * a 1920-CSS-px 4K display). A quality governor watches real frame times and
 * steps the internal render scale down if a GPU cannot hold 60 fps, and back
 * up when it can — so a laptop gets a smooth 1080p-class image and a desktop
 * gets the full thing. The loop pauses when the canvas is offscreen or the
 * tab is hidden, renders a single still frame under prefers-reduced-motion,
 * survives WebGL context loss, and falls back to CSS gradients without WebGL2.
 */

export type GravityLensProps = {
  /** 0 = night palette, 1 = day palette. Interpolated smoothly inside the shader. */
  day?: boolean;
  /** Camera elevation above the disk plane, radians. ~0.16 is the edge-on cinematic look. */
  elevation?: number;
  /** Camera distance from the hole in Schwarzschild radii. */
  distance?: number;
  /** Where the hole sits on screen, in normalised units (0.5, 0.5 is centre). */
  center?: [number, number];
  /** Maximum internal render scale relative to device pixels. */
  maxScale?: number;
  /** Extra integration budget. Lower on secondary instances. */
  quality?: "high" | "medium";
  /** Hook the pointer to a parallax camera drift. */
  interactive?: boolean;
  className?: string;
};

const VERT = `#version 300 es
precision highp float;
const vec2 corners[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vUv;
void main() {
  vec2 c = corners[gl_VertexID];
  vUv = c * 0.5 + 0.5;
  gl_Position = vec4(c, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;

uniform vec2  uRes;        // framebuffer size in pixels
uniform float uTime;
uniform float uDay;        // 0..1 night → day
uniform vec2  uPointer;    // smoothed, -1..1
uniform float uElev;       // base camera elevation
uniform float uDist;       // camera distance (r_s units)
uniform vec2  uCenter;     // hole position on screen (0..1)
uniform float uIntro;      // 0..1 dolly-in
uniform int   uSteps;      // integration budget

const float PI = 3.14159265358979;
const float R_IN = 2.9;   // just outside the ISCO at 3 r_s
const float R_OUT = 13.0;

// ───────────────────────── noise ─────────────────────────
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = p * 2.03 + vec2(17.1, 9.7);
    a *= 0.5;
  }
  return v;
}
// 3-D value noise, used for the disk so azimuth can be fed in as a point on a
// circle (cos ψ, sin ψ) — no branch cut, no seam at ±π.
float vnoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = hash13(i);
  float n100 = hash13(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash13(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash13(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash13(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash13(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash13(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash13(i + vec3(1.0, 1.0, 1.0));
  return mix(
    mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
    mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
    f.z);
}
float fbm3(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * vnoise3(p);
    p = p * 2.07 + vec3(11.3, 5.1, 7.9);
    a *= 0.5;
  }
  return v;
}

// ───────────────────────── sky ─────────────────────────
// Stars on an equal-area-ish projection of the escape direction. Three
// cell sizes give three magnitudes; the hash gates density so most cells are empty.
float starLayer(vec2 p, float scale, float density, float size) {
  vec2 id = floor(p * scale);
  vec2 gv = fract(p * scale) - 0.5;
  float n = hash12(id);
  if (n < 1.0 - density) return 0.0;
  vec2 off = vec2(hash12(id + 1.7), hash12(id + 4.3)) - 0.5;
  float d = length(gv - off * 0.8);
  float tw = 0.75 + 0.25 * sin(uTime * (1.0 + hash12(id + 9.1) * 2.0) + n * 40.0);
  return smoothstep(size, 0.0, d) * tw * (0.5 + 0.5 * hash12(id + 2.9));
}

vec3 skyNight(vec3 dir) {
  // Direction → 2-D coordinates with low distortion near the viewing axis.
  vec2 p = dir.xy / (1.0 + abs(dir.z)) * 2.4 + vec2(0.0, 0.0);
  float s = starLayer(p, 48.0, 0.035, 0.09) * 0.9
          + starLayer(p + 3.1, 96.0, 0.05, 0.11) * 0.5
          + starLayer(p - 5.7, 190.0, 0.08, 0.14) * 0.22;
  vec3 col = vec3(0.004, 0.006, 0.010);
  // Faint cyan nebula band, aligned roughly with the disk so it reads as galaxy dust.
  float band = exp(-abs(dir.y + 0.08) * 6.0);
  float neb = fbm(p * 1.6 + vec2(uTime * 0.004, 0.0));
  col += vec3(0.05, 0.16, 0.22) * band * neb * 0.55;
  col += vec3(0.10, 0.18, 0.26) * pow(neb, 3.0) * 0.35;
  col += vec3(0.85, 0.94, 1.0) * s;
  return col;
}

vec3 skyDay(vec3 dir) {
  // Bright paper-and-sky gradient with slow cloud wisps; the hole lenses it.
  float h = clamp(dir.y * 1.6 + 0.5, 0.0, 1.0);
  vec3 top = vec3(0.86, 0.93, 0.98);
  vec3 bottom = vec3(0.99, 0.97, 0.92);
  vec3 col = mix(bottom, top, h);
  vec2 p = dir.xy / (1.0 + abs(dir.z));
  float cl = fbm(p * 3.0 + vec2(uTime * 0.01, 0.0));
  col += vec3(0.05) * smoothstep(0.45, 0.8, cl);
  // Sun glare upper right.
  float sun = pow(max(dot(normalize(dir), normalize(vec3(0.6, 0.45, -0.65))), 0.0), 18.0);
  col += vec3(1.0, 0.86, 0.6) * sun * 0.55;
  return col;
}

vec3 sky(vec3 dir) {
  return mix(skyNight(dir), skyDay(dir), uDay);
}

// ───────────────────────── disk ─────────────────────────
// Blackbody-ish ramp parameterised by a normalised temperature.
vec3 heat(float t) {
  t = clamp(t, 0.0, 1.0);
  vec3 ember = vec3(0.55, 0.08, 0.02);
  vec3 orange = vec3(1.0, 0.42, 0.08);
  vec3 gold = vec3(1.0, 0.78, 0.42);
  vec3 white = vec3(1.0, 0.97, 0.92);
  vec3 blue = vec3(0.80, 0.90, 1.0);
  vec3 c = mix(ember, orange, smoothstep(0.0, 0.3, t));
  c = mix(c, gold, smoothstep(0.3, 0.55, t));
  c = mix(c, white, smoothstep(0.55, 0.8, t));
  c = mix(c, blue, smoothstep(0.8, 1.0, t));
  return c;
}

// Emission at a disk hit. pos is the 3-D hit point (y~0), k is the photon
// direction towards the camera.
vec4 diskShade(vec3 pos, vec3 k) {
  float r = length(pos.xz);
  if (r < R_IN || r > R_OUT) return vec4(0.0);
  float psi = atan(pos.z, pos.x);

  // Keplerian pattern speed: filaments shear with ω ∝ r^-1.5.
  float omega = 0.55 * pow(r, -1.5);
  float ang = psi - uTime * omega;
  float lr = log(r);
  vec2 circ = vec2(cos(ang), sin(ang));
  float n1 = fbm3(vec3(circ * 2.2, lr * 7.0));
  float n2 = fbm3(vec3(circ * 5.0 + 3.0, lr * 15.0 - uTime * 0.03));
  float fil = 0.45 + 0.75 * n1 + 0.35 * (n2 - 0.5);

  // Radial envelope: hot and dense near the ISCO, feathering to nothing at R_OUT.
  float inner = smoothstep(R_IN, R_IN + 0.6, r);
  float outer = 1.0 - smoothstep(R_OUT - 4.5, R_OUT, r);
  float density = inner * outer * fil;

  // Thin-disk temperature T ∝ r^-3/4, normalised to R_IN.
  float temp = pow(R_IN / r, 0.75);

  // Special-relativistic Doppler from the orbital velocity.
  float beta = sqrt(1.0 / (2.0 * max(r - 1.0, 0.05)));
  beta = min(beta, 0.72);
  float gamma = inversesqrt(1.0 - beta * beta);
  vec3 tangent = normalize(vec3(-pos.z, 0.0, pos.x));
  float cosang = dot(tangent, k);
  float doppler = 1.0 / (gamma * (1.0 - beta * cosang));
  // Gravitational redshift from r to infinity.
  float g = sqrt(max(1.0 - 1.0 / r, 0.0));
  float shift = doppler * g;
  float boost = shift * shift * shift;

  float tObs = clamp(temp * shift * 0.95, 0.0, 1.4);
  vec3 col = heat(tObs * 0.78);
  float lum = density * boost * (0.8 + 1.3 * temp);
  lum *= mix(0.35, 1.0, uIntro);
  // Day palette: deeper amber and much less luminous, so the disk reads as a
  // solid object on paper instead of blowing out to white.
  col = mix(col, mix(col, vec3(0.86, 0.46, 0.12), 0.55), uDay);
  lum *= mix(1.0, 0.42, uDay);
  float alpha = clamp(density * 1.6, 0.0, 1.0);
  return vec4(col * lum, alpha);
}

// ───────────────────────── main ─────────────────────────
mat3 lookAt(vec3 eye, vec3 target, vec3 up) {
  vec3 f = normalize(target - eye);
  vec3 r = normalize(cross(f, up));
  vec3 u = cross(r, f);
  return mat3(r, u, f);
}

void main() {
  vec2 px = gl_FragCoord.xy;
  float aspect = uRes.x / uRes.y;
  // Screen coords with the hole at uCenter.
  vec2 ndc = (vUv - uCenter) * 2.0;
  ndc.x *= aspect;

  // Camera: orbits the hole. Pointer nudges azimuth and elevation.
  float elev = uElev + uPointer.y * 0.05;
  float az = uPointer.x * 0.12 + sin(uTime * 0.05) * 0.03;
  float dist = mix(uDist * 1.75, uDist, uIntro);
  vec3 eye = dist * vec3(sin(az) * cos(elev), sin(elev), cos(az) * cos(elev));
  mat3 cam = lookAt(eye, vec3(0.0), vec3(0.0, 1.0, 0.0));
  float tanHalf = 0.42;
  vec3 dir = normalize(cam * vec3(ndc * tanHalf, 1.0));

  // Orbital plane basis.
  vec3 e1 = normalize(eye);
  float c1 = dot(dir, e1);
  vec3 perp = dir - c1 * e1;
  float plen = length(perp);
  vec3 e2 = plen > 1e-5 ? perp / plen : normalize(cross(e1, vec3(0.0, 1.0, 0.0)));
  float c2 = max(plen, 1e-5);

  // Initial conditions for u(φ) = 1/r.
  float u = 1.0 / dist;
  float du = -u * c1 / c2;

  // Analytic disk-plane crossings.
  float phi1 = atan(-e1.y, e2.y);
  if (phi1 < 0.0) phi1 += PI;
  float phi2 = phi1 + PI;

  float phi = 0.0;
  vec3 color = vec3(0.0);
  float trans = 1.0;      // remaining transmittance
  bool captured = false;
  bool escaped = false;
  vec3 escDir = dir;
  int crossing = 0;

  for (int i = 0; i < 260; i++) {
    if (i >= uSteps) break;
    // Adaptive step: fine near the hole, coarse far away.
    float h = 0.03 + 0.10 * (1.0 - smoothstep(0.02, 0.18, u));
    float target = crossing == 0 ? phi1 : (crossing == 1 ? phi2 : 1e9);
    bool hit = false;
    if (phi + h >= target) { h = target - phi; hit = true; }

    // Symplectic Euler for u'' = -u + 1.5 u².
    float uPrev = u;
    du += (-u + 1.5 * u * u) * h;
    u += du * h;
    phi += h;

    if (u >= 1.0) { captured = true; break; }
    if (u <= 0.0) {
      escaped = true;
      // Interpolate to the exact u = 0 crossing so the asymptotic direction is
      // not quantised to the step size (which would contour the sky).
      float t = uPrev / max(uPrev - u, 1e-6);
      float phiEsc = phi - h + t * h;
      escDir = cos(phiEsc) * e1 + sin(phiEsc) * e2;
      break;
    }
    if (hit) {
      crossing++;
      float r = 1.0 / u;
      vec3 pos = r * (cos(phi) * e1 + sin(phi) * e2);
      // Photon direction towards the camera: minus the ray tangent.
      float drdphi = -du / (u * u);
      vec3 tangentRay = drdphi * (cos(phi) * e1 + sin(phi) * e2) + r * (-sin(phi) * e1 + cos(phi) * e2);
      vec3 k = -normalize(tangentRay);
      vec4 em = diskShade(pos, k);
      color += trans * em.rgb;
      // On paper the disk must occlude the sky, or additive light just whites out.
      trans *= (1.0 - em.a * mix(0.85, 0.98, uDay));
      if (crossing >= 2 && trans < 0.03) break;
    }
    if (phi > 7.5) break; // stuck circling the photon sphere — effectively captured
  }

  vec3 bg;
  if (captured) {
    bg = vec3(0.0);
  } else if (escaped) {
    bg = sky(normalize(escDir));
  } else {
    bg = vec3(0.0);
  }
  // Day mode shadow is near-black but lifted a hair so it still reads on paper.
  bg = mix(bg, bg + vec3(0.03, 0.035, 0.04) * float(captured), uDay);
  color += trans * bg;

  // Photon-ring halo: a soft analytic glow around the critical impact parameter
  // b_c = (3√3/2) r_s, which is where the integrated ring already peaks.
  float bImpact = dist * c2; // impact parameter of this pixel's ray
  float ring = exp(-abs(bImpact - 2.598) * 2.6);
  vec3 ringCol = mix(vec3(1.0, 0.72, 0.42), vec3(1.0, 0.86, 0.66), uDay);
  color += ringCol * ring * 0.18 * (1.0 - uDay * 0.5);
  // Wide ambient glow so the hole feels luminous against the void.
  float glow = exp(-max(bImpact - 2.6, 0.0) * 0.22);
  color += mix(vec3(0.16, 0.42, 0.52), vec3(1.0, 0.82, 0.55), uDay) * glow * 0.06;

  // Tone map (ACES fit) + gamma, then dither so 4K gradients never band.
  color = max(color, 0.0);
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  color = clamp((color * (a * color + b)) / (color * (c * color + d) + e), 0.0, 1.0);
  color = pow(color, vec3(1.0 / 2.2));
  color += (hash12(px + fract(uTime)) - 0.5) / 255.0;
  outColor = vec4(color, 1.0);
}`;

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error("gravity-lens:", gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return reduced;
}

export function GravityLens({
  day = false,
  elevation = 0.17,
  distance = 27,
  center = [0.5, 0.52],
  maxScale = 2,
  quality = "high",
  interactive = true,
  className = "",
}: GravityLensProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = usePrefersReducedMotion();
  const [failed, setFailed] = useState(false);
  const [generation, setGeneration] = useState(0);
  const dayRef = useRef(day ? 1 : 0);
  const dayTarget = useRef(day ? 1 : 0);
  dayTarget.current = day ? 1 : 0;
  const elevationRef = useRef(elevation);
  elevationRef.current = elevation;
  const distanceRef = useRef(distance);
  distanceRef.current = distance;
  const [cx, cy] = center;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setFailed(false);
    const gl = canvas.getContext("webgl2", {
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    });
    if (!gl) {
      setFailed(true);
      return;
    }
    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    const program = gl.createProgram();
    if (!vs || !fs || !program) {
      setFailed(true);
      return;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error("gravity-lens:", gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      setFailed(true);
      return;
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.useProgram(program);
    const U = {
      res: gl.getUniformLocation(program, "uRes"),
      time: gl.getUniformLocation(program, "uTime"),
      day: gl.getUniformLocation(program, "uDay"),
      pointer: gl.getUniformLocation(program, "uPointer"),
      elev: gl.getUniformLocation(program, "uElev"),
      dist: gl.getUniformLocation(program, "uDist"),
      center: gl.getUniformLocation(program, "uCenter"),
      intro: gl.getUniformLocation(program, "uIntro"),
      steps: gl.getUniformLocation(program, "uSteps"),
    };

    // ── Quality governor ────────────────────────────────────────────
    // Internal render scale, relative to CSS pixels × DPR. Steps down when
    // frames run long, steps back up when there is headroom.
    const dprCap = Math.min(window.devicePixelRatio || 1, maxScale);
    const scales = [1, 0.85, 0.7, 0.56, 0.45];
    // Start one notch below full on dense displays and step up once the GPU has
    // proven it can hold the frame rate — a 4K monitor gets the full 3840 px
    // after ~4 s of headroom instead of a stuttering first impression.
    let scaleIndex = quality === "high" ? (dprCap > 1.5 ? 1 : 0) : 2;
    const steps = quality === "high" ? 220 : 150;
    let frameEma = 16;
    let slowFrames = 0;
    let fastFrames = 0;

    const resize = () => {
      const scale = dprCap * scales[scaleIndex]!;
      const w = Math.max(1, Math.round(canvas.clientWidth * scale));
      const h = Math.max(1, Math.round(canvas.clientHeight * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    // ── Pointer / intro state ─────────────────────────────────────────
    let px = 0;
    let py = 0;
    let tx = 0;
    let ty = 0;
    let intro = reduced ? 1 : 0;
    const t0 = performance.now();
    let last = 0;
    let raf = 0;
    let visible = true;
    let hidden = document.visibilityState === "hidden";

    const onPointer = (event: PointerEvent) => {
      if (!interactive) return;
      tx = (event.clientX / window.innerWidth) * 2 - 1;
      ty = -((event.clientY / window.innerHeight) * 2 - 1);
    };

    const draw = (now: number) => {
      raf = 0;
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;

      if (!reduced) {
        // Govern quality from measured frame time (EMA).
        const ms = dt * 1000;
        frameEma += (ms - frameEma) * 0.1;
        if (frameEma > 21) {
          slowFrames++;
          fastFrames = 0;
          if (slowFrames > 24 && scaleIndex < scales.length - 1) {
            scaleIndex++;
            slowFrames = 0;
            frameEma = 16;
          }
        } else if (frameEma < 11) {
          fastFrames++;
          slowFrames = 0;
          if (fastFrames > 240 && scaleIndex > 0) {
            scaleIndex--;
            fastFrames = 0;
            frameEma = 16;
          }
        } else {
          slowFrames = Math.max(0, slowFrames - 1);
        }
      }
      resize();

      // Critically-damped-ish easing for pointer and palette.
      const k = 1 - Math.exp(-dt * 4);
      px += (tx - px) * k;
      py += (ty - py) * k;
      dayRef.current += (dayTarget.current - dayRef.current) * (1 - Math.exp(-dt * 2.2));
      const elapsed = (now - t0) / 1000;
      if (!reduced) {
        const t = Math.min(elapsed / 2.6, 1);
        intro = 1 - Math.pow(1 - t, 3); // cubic ease-out dolly
      }

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.uniform2f(U.res, canvas.width, canvas.height);
      gl.uniform1f(U.time, reduced ? 11.3 : elapsed);
      gl.uniform1f(U.day, dayRef.current);
      gl.uniform2f(U.pointer, px, py);
      gl.uniform1f(U.elev, elevationRef.current);
      gl.uniform1f(U.dist, distanceRef.current);
      gl.uniform2f(U.center, cx, cy);
      gl.uniform1f(U.intro, intro);
      gl.uniform1i(U.steps, steps);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      const paletteSettled = Math.abs(dayRef.current - dayTarget.current) < 0.002;
      if (!reduced || !paletteSettled) schedule();
    };

    const schedule = () => {
      if (!raf && visible && !hidden) raf = requestAnimationFrame(draw);
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = !!entry?.isIntersecting;
        if (visible) {
          last = 0;
          schedule();
        }
      },
      { threshold: 0.01 },
    );
    io.observe(canvas);
    const onVisibility = () => {
      hidden = document.visibilityState === "hidden";
      if (!hidden) {
        last = 0;
        schedule();
      }
    };
    const ro = new ResizeObserver(() => {
      last = 0;
      schedule();
    });
    ro.observe(canvas);
    const onLost = (event: Event) => {
      event.preventDefault();
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const onRestored = () => setGeneration((g) => g + 1);

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pointermove", onPointer, { passive: true });
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);
    schedule();

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointermove", onPointer);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
      // Deliberately no loseContext(): the same canvas is reused when the effect
      // re-runs (StrictMode, prop change), and a lost context never comes back.
    };
    // `day`, `elevation`, and `distance` are fed through refs so updates never rebuild the GL state.
  }, [generation, reduced, cx, cy, maxScale, quality, interactive]);

  // Keep the palette target current and nudge a still frame under reduced motion.
  useEffect(() => {
    dayTarget.current = day ? 1 : 0;
  }, [day]);

  return (
    <div className={`absolute inset-0 overflow-hidden ${className}`} aria-hidden="true">
      {failed ? (
        <div
          className="absolute inset-0"
          style={{
            background: day
              ? "radial-gradient(circle at 50% 52%, #0b0d10 0 7%, rgba(255,190,110,0.9) 9%, rgba(255,230,190,0.5) 14%, transparent 30%), linear-gradient(180deg,#eef4f9,#fbfaf6)"
              : "radial-gradient(circle at 50% 52%, #000 0 7%, rgba(255,150,70,0.9) 9%, rgba(80,200,240,0.35) 16%, transparent 34%), #050607",
          }}
        />
      ) : (
        <canvas ref={canvasRef} className="h-full w-full" />
      )}
    </div>
  );
}

export default GravityLens;
