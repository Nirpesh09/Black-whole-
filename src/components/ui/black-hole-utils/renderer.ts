import * as THREE from "three";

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
  uniform vec2 uPointer;
  uniform float uProgress;
  uniform float uFinale;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float stars(vec2 p, float scale) {
    vec2 id = floor(p * scale);
    vec2 gv = fract(p * scale) - .5;
    float n = hash21(id);
    float star = smoothstep(.045, 0.0, length(gv)) * step(.985, n);
    return star * (.45 + .8 * hash21(id + 9.2));
  }

  void main() {
    vec2 uv = vUv - .5;
    uv.x *= uResolution.x / max(uResolution.y, 1.0);
    vec2 drift = (uPointer - .5) * vec2(.10, .07) * (1.0 - uProgress * .65);
    vec2 ambientCenter = vec2(.14, -.015);
    vec2 finaleCenter = vec2(0.0, mix(.24, 0.0, smoothstep(.0, .75, uProgress)));
    vec2 center = mix(ambientCenter, finaleCenter, uFinale);
    vec2 p = uv - center - drift;
    float r = length(p);
    float a = atan(p.y, p.x);
    float expansion = mix(1.0, mix(.62, 1.6, smoothstep(.05, .92, uProgress)), uFinale);
    p /= expansion;
    r = length(p);
    a = atan(p.y, p.x);

    float lens = .028 / max(r, .035);
    vec2 warped = uv + normalize(p + .0001) * lens;
    float starField = stars(warped + uTime * .0008, 44.0) + stars(warped - uTime * .0004, 83.0);

    float tilt = p.x * .30 + p.y;
    float diskRadius = length(vec2(p.x, tilt * 4.6));
    float disk = exp(-abs(diskRadius - .23) * 37.0) * smoothstep(.48, .10, r);
    float innerDisk = exp(-abs(diskRadius - .145) * 48.0) * .65;
    float filaments = sin(a * 31.0 + r * 128.0 - uTime * 1.8) * .5 + .5;
    float streaks = .5 + .32 * sin(a * 20.0 - uTime * 1.05 + r * 76.0) + filaments * .18 * uFinale;
    disk *= streaks;

    float horizon = smoothstep(.13, .115, r);
    float photon = exp(-abs(r - .132) * 95.0);
    float jet = exp(-abs(p.x) * 24.0) * smoothstep(.19, .52, abs(p.y)) * .08;

    vec3 bg = mix(vec3(.004, .007, .009), vec3(.008, .018, .024), smoothstep(.8, .05, length(uv)));
    vec3 cyan = vec3(.12, .82, 1.0);
    vec3 ice = vec3(.78, .96, 1.0);
    vec3 color = bg + starField * vec3(.45, .72, .82);
    color += disk * mix(cyan, ice, smoothstep(.08, .28, r)) * (1.55 + uProgress * uFinale * .5);
    color += innerDisk * cyan * .75 + photon * ice * 1.35 + jet * cyan;
    color += filaments * cyan * exp(-abs(diskRadius - .29) * 26.0) * .18 * uFinale;
    color *= 1.0 - horizon * .94;
    color += cyan * exp(-r * 8.0) * .045;

    float vignette = smoothstep(1.05, .22, length(uv));
    color *= .62 + .38 * vignette;
    gl_FragColor = vec4(color, 1.0);
  }
`;

export class BlackHoleRenderer {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private material: THREE.ShaderMaterial;
  private frame = 0;
  private observer: ResizeObserver;
  private pointer = new THREE.Vector2(0.5, 0.5);
  private targetPointer = new THREE.Vector2(0.5, 0.5);
  private reducedMotion: boolean;

  constructor(private canvas: HTMLCanvasElement, options: { finale?: boolean } = {}) {
    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uPointer: { value: this.pointer },
        uProgress: { value: options.finale ? 0 : 0.35 },
        uFinale: { value: options.finale ? 1 : 0 },
      },
    });
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material));
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    window.addEventListener("pointermove", this.onPointerMove, { passive: true });
    this.resize();
    this.render(0);
  }

  setProgress(value: number) {
    this.material.uniforms.uProgress.value = THREE.MathUtils.clamp(value, 0, 1);
    if (this.reducedMotion) this.render(0);
  }

  private onPointerMove = (event: PointerEvent) => {
    const rect = this.canvas.getBoundingClientRect();
    this.targetPointer.set((event.clientX - rect.left) / rect.width, 1 - (event.clientY - rect.top) / rect.height);
  };

  private resize() {
    const width = Math.max(1, this.canvas.clientWidth);
    const height = Math.max(1, this.canvas.clientHeight);
    this.renderer.setSize(width, height, false);
    this.material.uniforms.uResolution.value.set(width, height);
  }

  private render = (time: number) => {
    this.pointer.lerp(this.targetPointer, 0.035);
    this.material.uniforms.uTime.value = this.reducedMotion ? 0 : time * 0.001;
    this.renderer.render(this.scene, this.camera);
    if (!this.reducedMotion) this.frame = requestAnimationFrame(this.render);
  };

  dispose() {
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    window.removeEventListener("pointermove", this.onPointerMove);
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) object.geometry.dispose();
    });
    this.material.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}