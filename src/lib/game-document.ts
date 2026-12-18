import { THREE_VENDOR_PATH } from "./game-mode";

// Build blob URLs inside the opaque frame. The deployed CSP permits blob
// scripts but rejects data URLs. Never execute game code in the parent.
export function bundleGameEngine(engine: string, core: string) {
  const safe = (source: string) => JSON.stringify(source).replaceAll("<", "\\u003c");
  return `<script>(()=>{
    const moduleUrl=source=>URL.createObjectURL(new Blob([source],{type:"text/javascript"}));
    const core=moduleUrl(${safe(core)});
    const engine=moduleUrl(${safe(engine)}.replaceAll("./three.core.min.js",core));
    const map=document.createElement("script");
    map.type="importmap";
    map.textContent=JSON.stringify({imports:{three:engine,"/vendor/three/three.module.js":engine}});
    document.head.append(map);
  })();</script>`;
}
let bundled: Promise<string> | undefined;
async function asset(path: string) {
  const res = await fetch(path, {
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok || !/javascript|ecmascript/i.test(res.headers.get("content-type") ?? ""))
    throw new Error("Three.js unavailable");
  return res.text();
}
export async function gameDocument(html: string) {
  if (!html.includes(THREE_VENDOR_PATH)) return html;
  bundled ??= Promise.all([asset(THREE_VENDOR_PATH), asset("/vendor/three/three.core.min.js")])
    .then(([engine, core]) => bundleGameEngine(engine, core))
    .catch((error) => {
      bundled = undefined;
      throw error;
    });
  const bootstrap = await bundled;
  // Replace the standard map, preserving custom maps with other dependencies.
  const source = html.replace(
    /<script\s+type=["']importmap["']\s*>\s*\{\s*"imports"\s*:\s*\{\s*"three"\s*:\s*"\/vendor\/three\/three\.module\.js"\s*\}\s*\}\s*<\/script>/gi,
    "",
  );
  const start =
    source.match(/^\s*(?:<!doctype[^>]*>\s*)?(?:<html[^>]*>\s*)?(?:<head[^>]*>)?/i)?.[0].length ??
    0;
  return source.slice(0, start) + bootstrap + source.slice(start);
}
