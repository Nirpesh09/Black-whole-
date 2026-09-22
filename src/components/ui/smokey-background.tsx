import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

const vertexSource = `
  attribute vec4 a_position;
  void main() { gl_Position = a_position; }
`;

const fragmentSource = `
  precision mediump float;
  uniform vec2 iResolution;
  uniform float iTime;
  uniform vec2 iMouse;
  uniform vec3 uColor;

  void main() {
    vec2 centered = (2.0 * gl_FragCoord.xy - iResolution.xy) / min(iResolution.x, iResolution.y);
    vec2 pointer = 2.0 * (iMouse / iResolution) - 1.0;
    vec2 flow = centered;
    float time = iTime * 0.42;
    for (float i = 1.0; i < 8.0; i++) {
      flow.x += 0.42 / i * cos(i * 2.0 * flow.y + time + pointer.x * 3.1415);
      flow.y += 0.42 / i * cos(i * 2.0 * flow.x + time + pointer.y * 3.1415);
    }
    float wave = abs(sin(flow.x + flow.y + time));
    float glow = smoothstep(0.92, 0.18, wave);
    float vignette = 1.0 - smoothstep(0.25, 1.45, length(centered));
    gl_FragColor = vec4(uColor * glow * (0.35 + vignette * 0.9), 1.0);
  }
`;

function rgb(hex: string): [number, number, number] {
  const normalized = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : "#f25b2a";
  return [1, 3, 5].map((index) => parseInt(normalized.slice(index, index + 2), 16) / 255) as [number, number, number];
}

export function SmokeyBackground({ color = "#f25b2a", className }: { color?: string; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false });
    if (!gl) return;

    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const vertex = compile(gl.VERTEX_SHADER, vertexSource);
    const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
    if (!vertex || !fragment) return;
    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "a_position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const resolution = gl.getUniformLocation(program, "iResolution");
    const time = gl.getUniformLocation(program, "iTime");
    const mouse = gl.getUniformLocation(program, "iMouse");
    const uniformColor = gl.getUniformLocation(program, "uColor");
    const [r, g, b] = rgb(color);
    gl.uniform3f(uniformColor, r, g, b);

    let frame = 0;
    let pointerX = 0.5;
    let pointerY = 0.5;
    const started = performance.now();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const draw = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.floor(canvas.clientWidth * ratio));
      const height = Math.max(1, Math.floor(canvas.clientHeight * ratio));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      gl.uniform2f(resolution, width, height);
      gl.uniform1f(time, reduced ? 0 : (performance.now() - started) / 1000);
      gl.uniform2f(mouse, pointerX * width, (1 - pointerY) * height);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      if (!reduced) frame = requestAnimationFrame(draw);
    };
    const move = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointerX = (event.clientX - rect.left) / Math.max(rect.width, 1);
      pointerY = (event.clientY - rect.top) / Math.max(rect.height, 1);
    };
    window.addEventListener("pointermove", move, { passive: true });
    draw();
    return () => {
      window.removeEventListener("pointermove", move);
      cancelAnimationFrame(frame);
      gl.deleteProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
      gl.deleteBuffer(buffer);
    };
  }, [color]);

  return <canvas ref={canvasRef} className={cn("h-full w-full", className)} aria-hidden="true" />;
}