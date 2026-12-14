import { useEffect, useRef } from "react";
import { useQuietEffects } from "@/components/global/useQuietEffects";

// Rounded metal plates. The three ray intersections share a nearest-hit distance.
const fragment = `
precision highp float;
varying vec2 uv;
uniform float clock,turn,pitch,spread;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float lobe(float x,float k){return 1./(1.+x*x*k);}
vec3 halfBox=vec3(1.,.207,1.);
vec3 cube(vec3 ro,vec3 rd,float i, inout float limit,vec3 old){
 vec3 o=ro;o.y-=i*(.569+spread*.16);
 float phase=i*(.066*sin(clock*1.24)+spread*.29);
 o.xz=rot(phase)*o.xz;rd.xz=rot(phase)*rd.xz;
 vec3 m=1./rd,n=m*o,k=abs(m)*halfBox;
 vec3 t1=-n-k,t2=-n+k;
 float tn=max(max(t1.x,t1.y),t1.z),tf=min(min(t2.x,t2.y),t2.z);
 if(tn>tf||tf<0.||tn>limit)return old;
 float t=tn;vec3 h;
 for(int j=0;j<6;j++){
 h=o+rd*t;vec3 v=abs(h)-halfBox+.079;
 t+=length(max(v,0.))+min(0.,max(max(v.x,v.y),v.z))-.079;
 }
 h=o+rd*t;
 vec3 d=halfBox-abs(h);
 if(t>limit||t>tf||length(max(.079-d,0.))>.080)return old;
 limit=t;
 vec3 norm=normalize(max(.079-d,0.)*sign(h)+.00001);
 float face=abs(norm.y),f=1.-abs(dot(norm,rd));
 float side=step(abs(norm.z),abs(norm.x));
 float py=h.y/.207;
 float px=h.x+h.z;
 float edge=d.x+d.y+d.z-max(max(d.x,d.y),d.z)-min(min(d.x,d.y),d.z);
 float topEdge=min(d.x,d.z);
 vec3 r=reflect(rd,norm);
 float phase2=clock*.7+1.28*i;
 float u=h.x*.52+h.z*.34;
 float band=u+.52*sin(phase2*.6);
 float noiseValue=fract(sin(dot(floor(vec2(h.x*44.+h.z*42.,h.y*490.+face*h.z*390.)),vec2(71.23,4.17)))*1819.41);
 float lamps=lobe(r.x-.6*r.y+.6*sin(clock*.45),30.)+.82*lobe(r.z-.43,98.);
 float brushed=.04*(noiseValue-.5);
 float metal=.055+.23*side+.10*py+.18*lobe(py-.65,14.)+.22*lobe(py+.76,42.)+.23*lobe(band-.14,21.);
 float plate=.22+.47*lobe(band+.14,5.)+.16*lobe(band-.13,75.)+.09*h.x;
 float base=mix(metal,plate,face)+brushed+.14*lamps+.07*i;
 base+=.53*lobe(edge-.055,7600.)+.3*lobe(edge-.088,6200.)+.19*pow(f,4.);
 base-=.07*lobe(edge-.117,3500.);
 base+=.32*lobe(abs(h.x+h.z)-1.89,140.);
 vec3 col=vec3(1.,.986,.953)*max(.03,base);
 vec3 copper=vec3(1.,.25,.042);
 col+=copper*((1.-face)*.51*lobe(py+.92,28.)*step(-.5,i)+face*.33*lobe(topEdge-.225,40.)*step(i,.5));
 col=mix(col,copper*1.06,(1.-face)*step(.5,i)*.94*lobe(py+.57,190.));
 col+=copper*.38*lobe(h.z-.36,32.)*lobe(h.x+.49,13.)*face*step(i,.5);
 return col;
}
void main(){
 vec3 ro=vec3(0.,0.,6.2),rd=normalize(vec3(uv*1.92,-6.2));
 ro.yz=rot(-pitch)*ro.yz;rd.yz=rot(-pitch)*rd.yz;
 ro.xz=rot(turn)*ro.xz;rd.xz=rot(turn)*rd.xz;
 float dst=20.;
 vec3 c=vec3(0.);
 for(int i=-1;i<2;i++)c=cube(ro,rd,float(i),dst,c);
 gl_FragColor=vec4(c,dst<19.?1.:0.);
}`;
function renderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    premultipliedAlpha: false,
    antialias: true,
  });
  if (!gl) return null;
  const program = gl.createProgram(),
    buffer = gl.createBuffer();
  const dispose = () => {
    gl.useProgram(null);
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
  };
  if (!program || !buffer) {
    dispose();
    return null;
  }
  try {
    for (const [type, source] of [
      [
        gl.VERTEX_SHADER,
        "attribute vec2 coord; varying vec2 uv; void main(){uv=coord;gl_Position=vec4(coord,0.,1.);}",
      ],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type);
      if (!shader) throw Error("WebGL unavailable");
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(program) ?? "WebGL unavailable");
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const id = gl.getAttribLocation(program, "coord");
    gl.enableVertexAttribArray(id);
    gl.vertexAttribPointer(id, 2, gl.FLOAT, false, 0, 0);
    const [clock, angle, pitch, spread] = ["clock", "turn", "pitch", "spread"].map((n) =>
      gl.getUniformLocation(program, n),
    );
    return {
      dispose,
      draw(t: number, yaw: number, tilt: number, open: number) {
        gl.uniform1f(clock, t);
        gl.uniform1f(angle, 0.735 + Math.sin(t * 0.55) * 0.38 + yaw);
        gl.uniform1f(pitch, 0.412 + Math.sin(t * 0.72) * 0.045 + tilt);
        gl.uniform1f(spread, open + 0.13 * Math.sin(t * 1.63));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    };
  } catch {
    dispose();
    return null;
  }
}
function background(ctx: CanvasRenderingContext2D, W: number, H: number, dy: number, s: number) {
  if (!W || !H) return;
  ctx.clearRect(0, 0, W, H);
  const x = W / 2,
    y = H * 0.502,
    cell = W < 550 ? 18 : 23;
  ctx.save();
  ctx.translate(x, y);
  for (let k = -Math.ceil(x / cell); k < x / cell; k++)
    for (let j = -6; j < 7; j++) {
      const a = Math.max(0, 1 - Math.abs(j) / 6) * (1 - (Math.abs(k) * cell) / x);
      if (a <= 0) continue;
      ctx.fillStyle = "rgba(236,225,204," + a * 0.32 + ")";
      ctx.fillRect(k * cell, j * cell, 1.25, 1.25);
    }
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    const start = W < 540 ? 68 : 94,
      span = Math.min(x - start, 430);
    for (let k = 0; k < span; k += W < 540 ? 5 : 6) {
      const t = k / span,
        b = Math.sin(t * 8 - s * 0.8 + 0.5 * side) * 0.5 + 0.5;
      const ht =
        (2 + Math.pow(b, 2) * 34 + 6 * Math.cos(t * 15 + s)) * (1 - t) * (W < 540 ? 0.63 : 1);
      const px = start + k,
        py = 8 * Math.sin(t * 5 + s * 0.75) * (1 - t) + dy * 5;
      ctx.fillStyle = "rgba(214,208,192," + (0.11 + 0.23 * b) * (1 - t) + ")";
      ctx.fillRect(px, py - ht, 1, ht * 2);
      if (k % 3 === 0) {
        ctx.fillStyle = "rgba(255,110,55," + (0.4 + 0.47 * b) * (1 - t) + ")";
        ctx.fillRect(px, py - ht - 2, 1.5, 2);
      }
    }
    ctx.restore();
  }
  ctx.restore();
}

export function DashboardOrbit() {
  const plate = useRef<HTMLCanvasElement>(null),
    wave = useRef<HTMLCanvasElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  const quiet = useQuietEffects();
  useEffect(() => {
    const canvas = plate.current,
      sky = wave.current,
      button = trigger.current;
    if (!canvas || !sky || !button) return;
    const ctx = sky.getContext("2d");
    let model = renderer(canvas);
    canvas.classList.toggle("bwd-fallback", !model);
    let time = 0,
      last = 0,
      frame = 0,
      visible = true,
      yaw = 0,
      target = 0,
      dx = 0,
      dy = 0,
      tilt = 0,
      held = false,
      prev = 0,
      drag = 0;
    let expanded = button.getAttribute("aria-pressed") === "true" ? 1 : 0,
      open = expanded;
    function request() {
      if (!frame && visible && !document.hidden) frame = requestAnimationFrame(draw);
    }
    function draw(now: number) {
      frame = 0;
      if (!visible || document.hidden || !button || !canvas || !sky) return;
      if (!quiet && last && now - last < 32) {
        request();
        return;
      }
      if (!quiet) time += Math.min(60, now - last) / 1000;
      last = now;
      const ease = quiet ? 1 : 0.15;
      yaw += (target - yaw) * ease;
      open += (expanded - open) * ease;
      tilt += (dy * 0.119 - tilt) * ease;
      if (model) model.draw(time, yaw + dx * 0.25, tilt, open);
      else canvas.style.transform = "rotate(" + yaw * 52 + "deg) scale(" + (1 + open * 0.13) + ")";
      if (ctx) background(ctx, sky.clientWidth, sky.clientHeight, dy, time);
      if (!quiet) request();
    }
    function resize() {
      if (!sky) return;
      const scale = Math.min(window.devicePixelRatio || 1, 1.45);
      sky.width = sky.clientWidth * scale;
      sky.height = sky.clientHeight * scale;
      ctx?.setTransform(scale, 0, 0, scale, 0, 0);
      last = 0;
      request();
    }
    const bounds = new ResizeObserver(resize);
    bounds.observe(sky);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      request();
    });
    observer.observe(button);
    const ctl = new AbortController(),
      opts = { signal: ctl.signal };
    button.addEventListener(
      "pointerdown",
      (e) => {
        held = true;
        button.setPointerCapture(e.pointerId);
        prev = e.clientX;
        drag = 0;
      },
      opts,
    );
    button.addEventListener(
      "lostpointercapture",
      () => {
        held = false;
      },
      opts,
    );
    button.addEventListener(
      "pointermove",
      (e) => {
        if (!held) return;
        const diff = e.clientX - prev;
        prev = e.clientX;
        target += diff * 0.016;
        drag += Math.abs(diff);
        request();
      },
      opts,
    );
    button.addEventListener(
      "click",
      (e) => {
        if (drag > 5 && e.detail) return;
        expanded = 1 - expanded;
        target += Math.PI * 0.5;
        button.setAttribute("aria-pressed", String(!!expanded));
        request();
      },
      opts,
    );
    if (!quiet)
      window.addEventListener(
        "pointermove",
        (e) => {
          if (!held && e.pointerType !== "touch") {
            dx = e.clientX / window.innerWidth - 0.5;
            dy = e.clientY / window.innerHeight - 0.5;
          }
        },
        opts,
      );
    document.addEventListener("visibilitychange", request, opts);
    canvas.addEventListener(
      "webglcontextlost",
      (e) => {
        e.preventDefault();
        model = null;
        canvas.classList.add("bwd-fallback");
      },
      opts,
    );
    canvas.addEventListener(
      "webglcontextrestored",
      () => {
        model = renderer(canvas);
        canvas.classList.toggle("bwd-fallback", !model);
        request();
      },
      opts,
    );
    resize();
    return () => {
      ctl.abort();
      bounds.disconnect();
      observer.disconnect();
      cancelAnimationFrame(frame);
      model?.dispose();
    };
  }, [quiet]);
  return (
    <div className="bwd-orbit">
      <canvas ref={wave} aria-hidden="true" />
      <button
        type="button"
        title="Drag to rotate or tap to expand"
        aria-pressed="false"
        aria-label="Expand 3D model"
        ref={trigger}
      >
        <canvas width={360} height={360} ref={plate} aria-hidden="true" />
      </button>
    </div>
  );
}
