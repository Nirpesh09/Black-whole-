import { useEffect, useRef } from "react";
import "./space.css";

const vertex = `attribute vec2 position;
void main(){ gl_Position=vec4(position,0.,1.); }`;

const common = `precision highp float;
uniform vec2 screen, pointer;
uniform float time;
mat2 turn(float a){ float c=cos(a),s=sin(a);return mat2(c,s,-s,c); }
float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
    mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
float stars(vec2 p,float frequency){
  vec2 g=p*frequency;
  float a=hash(floor(g));
  vec2 f=fract(g)-.18-.64*vec2(fract(73.5*a),fract(429.3*a));
  return smoothstep(.77,1.,a)*exp(-dot(f,f)*540.)*(.58+.32*sin(time*1.4+a*537.));
}
vec3 fire(float v){
  return vec3(1.-exp(-v*1.8),1.-exp(-v*.79),1.-exp(-v*.31))*
    mix(vec3(1.,.55,.28),vec3(1.08,1.12,1.12),smoothstep(0.,2.6,v));
}
`;

// Project a rotating disk onto the view ray, with a secondary, lensed image
// behind the shadow. Filaments shear with radius instead of spinning as a unit.
const horizon =
  common +
  `
float bands(float r,float angle){
  float a=angle+time*.18/pow(max(.7,r),1.5);
  vec2 p=vec2(r, a+.5*r);
  float w=noise(p*vec2(6.,3.));
  p.x+=w*.035;
  float v=.46*noise(p*vec2(27.,4.))+.31*noise(p*vec2(74.,8.))+
          .17*noise(p*vec2(173.,20.))+.06*noise(p*vec2(301.,33.));
  return (.5+w)*(.16+v*v*3.);
}
void main(){
  vec2 p=(gl_FragCoord.xy-.5*screen)/screen.y;
  p*=3.72;
  vec2 sky=p+.03*pointer;
  p+=.075*pointer;
  p*=turn(.105+.014*sin(time*.32));
  float r=length(p),x=abs(p.x),y=p.y;
  float shadow=smoothstep(.957,.985,r);
  float angle=atan(y,p.x);
  float veil=noise(p*1.45+vec2(.027*time,0.))*.55+.29*noise(p*4.)+.16*noise(p*12.);
  vec3 col=vec3(.027,.028,.038);
  col+=vec3(.2,.13,.092)*veil*veil*exp(-abs(y)*1.4);
  col+=vec3(.93,.89,.78)*(stars(sky,6.)+.57*stars(sky+.02*pointer,12.));
  float tilt=.116+.014*sin(time*.46);
  float h=y+.04/(1.+x*x);
  float depth=-h/tilt;
  float radial=length(vec2(x,depth));
  float front=smoothstep(-.12,.2,depth)*smoothstep(1.14,1.42,radial);
  float back=(1.-smoothstep(-.3,.15,depth))*smoothstep(1.,2.2,x);
  float disk=bands(radial,atan(depth,p.x));
  float brightness=(1.55+.32*p.x/(1.+x))*exp(-max(0.,radial-1.35)*.65);
  float light=disk*brightness*(front+back);
  float edge=1.02+.045*y;
  float arc=max(.0,r-edge);
  float lens=bands(1.+arc*3.,angle)*exp(-arc*6.)*(.55+max(0.,y));
  light+=shadow*(lens*1.9+1.9*exp(-abs(r-edge)*78.)+.26*exp(-arc*2.9));
  light+=exp(-abs(r-.978)*99.)*1.2;
  float equator=abs(y+.15+.002*x*x);
  light+=exp(-equator*18.)*(1.5+veil)*exp(-x*.31);
  light+=exp(-equator*4.)*(.46+veil*veil*1.15)*exp(-x*.31);
  light+=.26*exp(-abs(r-1.)*3.)*veil;
  col*=mix(.16,1.,shadow);
  col+=fire(light)*vec3(1.,.97,.94);
  col+=(hash(gl_FragCoord.xy)-.5)*.034;
  gl_FragColor=vec4(col,1.);
}
`;

// An orthographic ray marcher for nested, independently tilted metal hoops.
const engine =
  common +
  `
uniform float spin;
mat2 a,b,c,d;
float hoop(vec3 p,float radius,float tube){
  vec2 q=vec2(length(p.xy)-radius,p.z);
  vec2 bevel=abs(q)-vec2(tube,.032);
  return length(max(bevel,0.))+min(max(bevel.x,bevel.y),0.)-.012;
}
vec2 field(vec3 p){
  p.xy*=a;
  vec3 q=p; q.yz*=b;
  vec3 w=p; w.xz*=c;
  p.xy*=turn(.78);p.yz*=d;
  float outer=hoop(q,.816,.038);
  float mid=hoop(w,.641,.039);
  float inner=hoop(p,.474,.03);
  return vec2(min(outer,min(mid,inner)),outer<mid && outer<inner ? 1. : (mid<inner ? 2. : 3.));
}
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*screen)/screen.y*2.38;
  float r=length(uv),t=spin;
  a=turn(.47*t+.3); b=turn(t*.82+.78);
  c=turn(-t*.68-.91); d=turn(1.26*t+.62);
  float glow=.85+.14*sin(time*3.);
  vec3 col=fire(.17*glow*exp(-3.*r));
  vec3 p=vec3(uv,1.05);
  float nearDist=1.;
  vec2 hit=vec2(0.);
  for(int i=0;i<48;i++){
    hit=field(p);
    nearDist=min(nearDist,hit.x);
    if(hit.x<.002 || p.z< -1.05) break;
    p.z-=hit.x*.95;
  }
  if(hit.x<.002){
    vec2 e=vec2(.003,0.);
    vec3 n=normalize(vec3(field(p+e.xyy).x-field(p-e.xyy).x,
       field(p+e.yxy).x-field(p-e.yxy).x,field(p+e.yyx).x-field(p-e.yyx).x));
    vec3 v=reflect(vec3(0.,0.,-1.),n);
    float line=pow(abs(sin(v.y*6.+v.x*2.+v.z)),12.);
    float rim=pow(1.-max(0.,n.z),3.);
    float shine=pow(max(dot(v,normalize(vec3(-.4,.85,.4))),0.),16.);
    float bright=.08+line*1.35+rim*.84+shine*5.+.38*max(0.,v.y)+max(0.,dot(n,-normalize(p)))*1.7;
    col=pow(fire(bright*1.22),vec3(1.,.65,.72))*vec3(1.,1.12,1.45);
    col+=vec3(1.,.9,.62)*pow(max(0.,cos(atan(p.y,p.x)*3.+t*hit.y)),34.)*.73;
  }else col+=fire(.23*exp(-nearDist*19.));
  if(p.z<0. || hit.x>=.002){
    float theta=atan(uv.y,uv.x);
    float energy=noise(vec2(9.*r-time,theta*2.4+t));
    float core=1.9*exp(-r*r*24.)+exp(-abs(r-.198-.036*energy)*65.)*2.;
    col+=fire(glow*(core+(.56+energy)*exp(-r*4.)))*vec3(1.,1.06,1.46);
  }
  col+=fire(.15*glow*exp(-abs(uv.y)*55.-1.7*r));
  col+=vec3(1.,.73,.36)*stars(uv*turn(.23*t),7.)*smoothstep(.52,1.,r);
  gl_FragColor=vec4(col,1.-smoothstep(.88,1.18,r));
}
`;

function mount(
  canvas: HTMLCanvasElement,
  core: boolean,
  pace: { current: number },
  still: boolean,
) {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    premultipliedAlpha: false,
    depth: false,
  });
  if (!gl) return;
  const program = gl.createProgram();
  if (!program) return;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, core ? engine : horizon],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) {
      gl.deleteProgram(program);
      return;
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return;
  }
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.useProgram(program);
  const pos = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(pos);
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const size = uniform("screen"),
    clock = uniform("time"),
    mouse = uniform("pointer"),
    rotation = uniform("spin");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0,
    visible = true,
    prev = 0,
    time = 0,
    spin = 0,
    x = 0,
    y = 0,
    dx = 0,
    dy = 0;
  const draw = (now: number) => {
    frame = 0;
    if (!visible || document.hidden || gl.isContextLost()) return;
    const animate = !reduced.matches && !still;
    if (animate) frame = requestAnimationFrame(draw);
    if (prev && now - prev < 1000 / 32) return;
    const dt = prev ? Math.min(0.09, (now - prev) / 1000) : 0;
    prev = now;
    time += dt;
    spin += dt * pace.current;
    x += (dx - x) * 0.08;
    y += (dy - y) * 0.08;
    gl.uniform1f(clock, time);
    gl.uniform1f(rotation, spin);
    gl.uniform2f(mouse, x, y);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!canvas.dataset.ready) canvas.dataset.ready = "true";
  };
  const play = () => {
    cancelAnimationFrame(frame);
    prev = 0;
    frame = requestAnimationFrame(draw);
  };
  const resize = () => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    const scale = Math.min(
      devicePixelRatio || 1,
      core ? 2 : 1.6,
      Math.sqrt((core ? 145000 : 780000) / Math.max(1, w * h)),
    );
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(size, canvas.width, canvas.height);
    play();
  };
  const move = (e: PointerEvent) => {
    dx = e.clientX / innerWidth - 0.5;
    dy = 0.5 - e.clientY / innerHeight;
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    play();
  });
  intersection.observe(canvas);
  document.addEventListener("visibilitychange", play);
  reduced.addEventListener("change", play);
  if (!core) window.addEventListener("pointermove", move, { passive: true });
  resize();
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    intersection.disconnect();
    document.removeEventListener("visibilitychange", play);
    reduced.removeEventListener("change", play);
    window.removeEventListener("pointermove", move);
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
    delete canvas.dataset.ready;
  };
}

export function Space({
  core = false,
  kind = "think",
  still = false,
}: {
  core?: boolean;
  kind?: string;
  still?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pace = useRef(1);
  useEffect(() => {
    pace.current = /write|files|build|command/.test(kind)
      ? 1.75
      : /verify|deploy/.test(kind)
        ? 0.53
        : 1;
  }, [kind]);
  useEffect(() => {
    const node = canvas.current!;
    let dispose = mount(node, core, pace, still);
    function lost(e: Event) {
      e.preventDefault();
      dispose?.();
    }
    function restore() {
      dispose = mount(node, core, pace, still);
    }
    node.addEventListener("webglcontextlost", lost);
    node.addEventListener("webglcontextrestored", restore);
    return () => {
      dispose?.();
      node.removeEventListener("webglcontextlost", lost);
      node.removeEventListener("webglcontextrestored", restore);
    };
  }, [core, still]);
  return (
    <span className={core ? "bw-gyro" : "bw-space"} data-paused={still} aria-hidden="true">
      <canvas ref={canvas} />
      <i />
    </span>
  );
}
