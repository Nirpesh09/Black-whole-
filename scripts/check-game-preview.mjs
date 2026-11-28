// Exercises the real sandbox and the two self-hosted Three.js modules locally.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { APP_HEADERS, GAME_MODULE_HEADERS } from "../.vite-plugins/security-headers.ts";

const { chromium } = createRequire(import.meta.url)("playwright-core");
let allowModules = false;
const requests = [];
const html = `<!doctype html><html><head><title>Game fixture</title></head><body>
<iframe title="Game fixture" sandbox="allow-scripts allow-pointer-lock" srcdoc="&lt;!doctype html&gt;&lt;html&gt;&lt;head&gt;
&lt;script type='importmap'&gt;{&quot;imports&quot;:{&quot;three&quot;:&quot;/vendor/three/three.module.js&quot;}}&lt;/script&gt;
&lt;/head&gt;&lt;body&gt;&lt;script type='module'&gt;
import * as THREE from 'three';
try {
  const renderer = new THREE.WebGLRenderer({antialias: true});
  renderer.setSize(80, 80);
  document.body.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({color: 0xffaa33})));
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 10);
  camera.position.z = 3;
  renderer.render(scene, camera);
  document.body.dataset.gameReady = '1';
} catch (e) { document.body.dataset.error = e.message; }
&lt;/script&gt;&lt;/body&gt;&lt;/html&gt;"></iframe></body></html>`;

const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  requests.push(path);
  if (path === "/") {
    res.writeHead(200, { ...APP_HEADERS, "Content-Type": "text/html; charset=utf-8" });
    return res.end(html);
  }
  if (path === "/vendor/three/three.module.js" || path === "/vendor/three/three.core.min.js") {
    const bytes = await readFile(new URL(`../public${path}`, import.meta.url));
    res.writeHead(200, {
      "Content-Type": "text/javascript",
      ...(allowModules ? GAME_MODULE_HEADERS : {}),
    });
    return res.end(bytes);
  }
  res.writeHead(404);
  res.end();
});

let browser;
try {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  const page = await browser.newPage();
  const errors = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  const url = `http://127.0.0.1:${server.address().port}`;
  await page.goto(url);
  await page.waitForTimeout(500);
  assert.ok(
    errors.some((error) => /cors|access.control/i.test(error)),
    "Missing CORS reproduces the module failure",
  );
  assert.equal(await page.frameLocator("iframe").locator("canvas").count(), 0);
  allowModules = true;
  errors.length = 0;
  await page.reload();
  const game = page.frameLocator("iframe");
  await game.locator("body[data-game-ready='1']").waitFor({ timeout: 15000 });
  assert.equal(await game.locator("canvas").count(), 1);
  assert.ok(requests.includes("/vendor/three/three.module.js"));
  assert.ok(requests.includes("/vendor/three/three.core.min.js"));
  assert.equal(
    errors.some((error) => /cors|content security policy|failed to load module/i.test(error)),
    false,
  );
  console.log("Sandboxed game passed: 3D module and core loaded with CSP, WebGL rendered a frame.");
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
