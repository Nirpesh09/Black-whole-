import * as THREE from "three";

/**
 * Dedicated renderer for the dashboard hero background.
 *
 * This is a self-contained ray-traced approximation of gravitational lensing
 * around a Schwarzschild black hole: each pixel's ray is bent by a Newtonian
 * stand-in for the photon-orbit equation (`a = -1.5 * h^2 * p / r^5`, where
 * `h` is the ray's impact parameter), so a thin accretion disk behind the
 * hole reappears as a lensed arc above it and the starfield warps near the
 * photon sphere — the same silhouette as the reference "Optimized Black
 * Hole" shot (grayscale disk, thin bright photon ring, warped background).
 *
 * It intentionally does NOT reuse `src/components/ui/black-hole-utils`,
 * which is a different, narrative/scroll-driven shader used by the
 * homepage's finale animation — changing that would regress the homepage.
 */

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform vec2 uResolution;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  vec3 starfield(vec3 dir) {
    vec2 uv = vec2(atan(dir.z, dir.x), acos(clamp(dir.y, -1.0, 1.0)));
    vec3 bg = mix(vec3(0.006, 0.007, 0.009), vec3(0.012, 0.014, 0.018), dir.y * 0.5 + 0.5);
    float total = 0.0;
    for (float scale = 26.0; scale < 70.0; scale += 22.0) {
      vec2 g = uv * scale;
      vec2 id = floor(g);
      vec2 f = fract(g) - 0.5;
      float n = hash21(id);
      float star = smoothstep(0.05, 0.0, length(f)) * step(0.982, n);
      float tw = 0.55 + 0.45 * sin(uTime * 1.6 + n * 250.0);
      total += star * tw * (0.5 + 0.5 * hash21(id + 7.1));
    }
    return bg + vec3(total);
  }

  // Grayscale accretion-disk shading at a point on the y=0 plane, radius r.
  vec4 diskColor(vec3 p, float r, float diskInner, float diskOuter, float time) {
    float phi = atan(p.z, p.x);
    float beam = 0.5 + 0.5 * cos(phi - time * 0.35 + 1.1);
    float temp = clamp((diskOuter - r) / (diskOuter - diskInner), 0.0, 1.0);
    float streaks = 0.5 + 0.5 * sin(phi * 20.0 + r * 2.4 - time * 0.9);
    float grain = hash21(vec2(floor(phi * 24.0), floor(r * 6.0)));
    float turb = mix(0.78, 1.2, streaks * 0.6 + grain * 0.25);
    float edgeIn = smoothstep(diskInner, diskInner * 1.18, r);
    float edgeOut = 1.0 - smoothstep(diskOuter * 0.82, diskOuter, r);
    float brightness = pow(temp, 1.7) * 2.6 * mix(0.6, 1.4, beam) * turb * edgeIn * edgeOut;
    vec3 base = mix(vec3(0.82, 0.85, 0.9), vec3(1.0, 0.99, 0.97), temp);
    float alpha = clamp(brightness * 0.85, 0.0, 1.0);
    return vec4(base * brightness, alpha);
  }

  void main() {
    vec2 ndc = (vUv - 0.5) * 2.0;
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    ndc.x *= aspect;

    float orbit = uTime * 0.035;
    vec3 camPos = vec3(sin(orbit) * 12.0, 3.1, cos(orbit) * 12.0);
    vec3 target = vec3(0.0);
    vec3 forward = normalize(target - camPos);
    vec3 worldUp = vec3(0.0, 1.0, 0.0);
    vec3 right = normalize(cross(forward, worldUp));
    vec3 up = cross(right, forward);
    float tanHalfFov = tan(radians(30.0));
    vec3 rd = normalize(forward + ndc.x * tanHalfFov * right + ndc.y * tanHalfFov * up);

    const float horizonR = 1.0;
    const float photonSphereR = 1.5;
    const float diskInner = 2.3;
    const float diskOuter = 9.0;
    const float maxR = 40.0;

    vec3 pos = camPos;
    vec3 vel = rd;
    float h = length(cross(pos, vel));

    vec3 diskAccum = vec3(0.0);
    float diskAlpha = 0.0;
    float minR = length(pos);
    bool hitHorizon = false;
    float prevY = pos.y;

    for (int i = 0; i < 72; i++) {
      float r = length(pos);
      minR = min(minR, r);
      if (r < horizonR * 1.002) { hitHorizon = true; break; }
      if (r > maxR) break;

      float dt = clamp(r * 0.06, 0.02, 0.4);
      vec3 accel = -1.5 * h * h * pos / pow(max(r, 0.05), 5.0);
      vel += accel * dt;
      vec3 newPos = pos + vel * dt;

      if (diskAlpha < 0.96 && ((prevY > 0.0 && newPos.y <= 0.0) || (prevY < 0.0 && newPos.y >= 0.0))) {
        float t = prevY / max(prevY - newPos.y, 1e-5);
        vec3 crossPos = mix(pos, newPos, clamp(t, 0.0, 1.0));
        float rc = length(crossPos);
        if (rc > diskInner && rc < diskOuter) {
          vec4 dc = diskColor(crossPos, rc, diskInner, diskOuter, uTime);
          diskAccum += dc.rgb * dc.a * (1.0 - diskAlpha);
          diskAlpha += dc.a * (1.0 - diskAlpha);
        }
      }
      prevY = newPos.y;
      pos = newPos;
    }

    vec3 col = hitHorizon ? vec3(0.0) : starfield(normalize(vel));
    col = col * (1.0 - diskAlpha) + diskAccum;

    float ringGlow = exp(-abs(minR - photonSphereR) * 9.0) * 1.3;
    col += vec3(1.0, 0.99, 0.96) * ringGlow;

    float halo = exp(-max(minR - horizonR, 0.0) * 1.1) * 0.22;
    col += vec3(0.85, 0.9, 1.0) * halo;

    col = col / (1.0 + col);
    col = pow(col, vec3(0.92));

    float vignette = smoothstep(1.25, 0.15, length(ndc) / aspect);
    col *= 0.72 + 0.28 * vignette;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export class BlackHoleRenderer {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private material: THREE.ShaderMaterial;
  private frame = 0;
  private observer: ResizeObserver;
  private reducedMotion: boolean;

  constructor(private canvas: HTMLCanvasElement) {
    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
    // This shader ray-marches per pixel, so the ratio still trades off against
    // phone frame time — but 1.25 was soft enough to look visibly blocky on
    // today's 2-3x-DPI phones. 1.75 is a meaningfully sharper middle ground
    // without the full (2/1.25)² ≈ 2.6x cost jump a full uncapped ratio would add.
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uResolution: { value: new THREE.Vector2(1, 1) },
      },
    });
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material));
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.resize();
    this.render(0);
  }

  private resize() {
    const width = Math.max(1, this.canvas.clientWidth);
    const height = Math.max(1, this.canvas.clientHeight);
    this.renderer.setSize(width, height, false);
    this.material.uniforms.uResolution.value.set(width, height);
  }

  private render = (time: number) => {
    this.material.uniforms.uTime.value = this.reducedMotion ? 0 : time * 0.001;
    this.renderer.render(this.scene, this.camera);
    if (!this.reducedMotion) this.frame = requestAnimationFrame(this.render);
  };

  dispose() {
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) object.geometry.dispose();
    });
    this.material.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
