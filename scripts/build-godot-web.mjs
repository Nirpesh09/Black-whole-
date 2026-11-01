#!/usr/bin/env node
/**
 * Build a Godot 4 project to a WebGL bundle the site can serve.
 *
 *   node scripts/build-godot-web.mjs games-src/orbit-runner [outDir]
 *
 * Godot binary comes from GODOT_BIN, else `godot` on PATH, else the sandbox
 * install at /app/.agents/tools/godot/Godot_v4.7.2-stable_linux.x86_64.
 * Thread support is off, so no COOP/COEP headers are needed on the host.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const projectDir = resolve(process.argv[2] ?? "");
const outDir = resolve(process.argv[3] ?? join(projectDir, "..", "..", "public", "games", projectDir.split("/").pop()));

const CANDIDATES = [
  process.env.GODOT_BIN,
  "godot",
  "/app/.agents/tools/godot/Godot_v4.7.2-stable_linux.x86_64",
].filter(Boolean);

const bin = CANDIDATES.find((c) => c.includes("/") ? existsSync(c) : true);
if (!bin) throw new Error("Godot binary not found; set GODOT_BIN");

if (!existsSync(join(projectDir, "project.godot"))) {
  throw new Error(`No project.godot in ${projectDir}`);
}
mkdirSync(outDir, { recursive: true });

const run = (args) => execFileSync(bin, args, { stdio: "inherit", cwd: projectDir });

run(["--headless", "--import"]);
run(["--headless", "--export-release", "Web", join(outDir, "index.html")]);

const files = readdirSync(outDir).filter((f) => f.startsWith("index"));
if (!files.some((f) => f.endsWith(".wasm"))) {
  throw new Error("Export finished without index.wasm — check export_presets.cfg has platform=\"Web\"");
}
const total = files.reduce((n, f) => n + statSync(join(outDir, f)).size, 0);
console.log(`\nWeb build ready in ${outDir}`);
for (const f of files.sort()) console.log(`  ${f}  ${(statSync(join(outDir, f)).size / 1e6).toFixed(1)} MB`);
console.log(`Total ${(total / 1e6).toFixed(1)} MB. Serve .wasm as application/wasm.`);
