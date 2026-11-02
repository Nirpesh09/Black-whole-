"use client";

import { useEffect, useRef } from "react";

const VERT = `attribute vec2 a_position;
void main() { gl_Position = vec4(a_position, 0.0, 1.0); }`;

const FRAG = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 u_resolution;
uniform float u_time;
uniform float u_scale;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + vec2(17.0, 9.2); a *= 0.5; }
  return v;
}
float bayer4(vec2 p) {
  p = mod(floor(p), 4.0);
  return (p.x == 0.0 ? (p.y == 0.0 ? 0.0 : p.y == 1.0 ? 8.0 : p.y == 2.0 ? 2.0 : 10.0) :
          p.x == 1.0 ? (p.y == 0.0 ? 12.0 : p.y == 1.0 ? 4.0 : p.y == 2.0 ? 14.0 : 6.0) :
          p.x == 2.0 ? (p.y == 0.0 ? 3.0 : p.y == 1.0 ? 11.0 : p.y == 2.0 ? 1.0 : 9.0) :
                       (p.y == 0.0 ? 15.0 : p.y == 1.0 ? 7.0 : p.y == 2.0 ? 13.0 : 5.0)) / 16.0;
}
void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  vec2 p = (gl_FragCoord.xy - 0.5 * u_resolution.xy) / min(u_resolution.x, u_resolution.y);
  float t = u_time * 0.18;
  p += 0.045 * vec2(sin(t * 0.7), cos(t * 0.53));
  float field = fbm(p * (1.7 + u_scale * 2.5) + vec2(t * 0.08, -t * 0.05));
  float threshold = bayer4(gl_FragCoord.xy * 0.5);
  float d = floor(field * 4.0 + threshold) / 4.0;
  vec3 dark = vec3(0.043, 0.043, 0.047);
  vec3 mid = vec3(0.204, 0.227, 0.251);
  vec3 light = vec3(0.678, 0.710, 0.741);
  vec3 col = mix(mix(dark, mid, smoothstep(0.0, 0.56, d)), light, smoothstep(0.56, 1.0, d));
  float vignette = 1.0 - 0.18 * smoothstep(0.35, 1.0, length(uv - 0.5) * 1.414);
  gl_FragColor = vec4(clamp(col * vignette, 0.0, 1.0), 1.0);
}`;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Unable to create WebGL shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) || "Shader compilation failed";
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

export default function ShaderBackground({
  className = "",
  scale = 0.5,
}: {
  className?: string;
  scale?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", { antialias: false, alpha: true });
    if (!gl) return;

    let program: WebGLProgram | null = null;
    let raf = 0;
    let disposed = false;
    let visible = document.visibilityState === "visible";
    const started = performance.now();

    try {
      const vertex = compile(gl, gl.VERTEX_SHADER, VERT);
      const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAG);
      program = gl.createProgram();
      if (!program) throw new Error("Unable to create WebGL program");
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      gl.linkProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) || "Shader link failed");
      }
      gl.useProgram(program);

      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const position = gl.getAttribLocation(program, "a_position");
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
      const resolution = gl.getUniformLocation(program, "u_resolution");
      const time = gl.getUniformLocation(program, "u_time");
      const shaderScale = gl.getUniformLocation(program, "u_scale");

      const resize = () => {
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cap = Math.min(1, Math.sqrt(2000000 / Math.max(1, rect.width * dpr * rect.height * dpr)));
        const width = Math.max(1, Math.round(rect.width * dpr * cap));
        const height = Math.max(1, Math.round(rect.height * dpr * cap));
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
          gl.viewport(0, 0, width, height);
        }
      };
      const render = (now: number) => {
        raf = 0;
        if (disposed || !visible) return;
        resize();
        gl.uniform2f(resolution, canvas.width, canvas.height);
        gl.uniform1f(time, (now - started) / 1000);
        gl.uniform1f(shaderScale, scale);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        raf = requestAnimationFrame(render);
      };
      const schedule = () => { if (!raf && visible) raf = requestAnimationFrame(render); };
      const onResize = () => { resize(); schedule(); };
      const onVisibility = () => {
        visible = document.visibilityState === "visible";
        if (visible) schedule();
        else if (raf) { cancelAnimationFrame(raf); raf = 0; }
      };
      const observer = new ResizeObserver(onResize);
      observer.observe(canvas);
      window.addEventListener("resize", onResize);
      document.addEventListener("visibilitychange", onVisibility);
      resize();
      schedule();
      return () => {
        disposed = true;
        if (raf) cancelAnimationFrame(raf);
        observer.disconnect();
        window.removeEventListener("resize", onResize);
        document.removeEventListener("visibilitychange", onVisibility);
        if (program) gl.deleteProgram(program);
        if (buffer) gl.deleteBuffer(buffer);
      };
    } catch (error) {
      console.error("Shader background failed:", error);
      return () => { if (program) gl.deleteProgram(program); };
    }
  }, [scale]);

  return (
    <canvas
      ref={canvasRef}
      className={`shader-bg block h-full w-full ${className}`}
      aria-hidden="true"
    />
  );
}
