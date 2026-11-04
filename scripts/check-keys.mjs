/**
 * Probe every configured free-API key and prove it actually answers.
 *
 * A key that is present but dead is worse than no key: the router picks it,
 * the request fails, and the user sees an error. This script hits each
 * provider's cheapest real endpoint with the key and prints PASS/FAIL, so the
 * pool only ever receives keys that demonstrably work today.
 *
 * Usage:
 *   node scripts/check-keys.mjs                 # reads keys.json next to it
 *   node scripts/check-keys.mjs path/to/keys.json
 *
 * keys.json shape:
 * [
 *   { "name": "groq", "env": "GROQ_API_KEY",
 *     "test": { "url": "https://api.groq.com/openai/v1/chat/completions",
 *               "method": "POST",
 *               "headers": { "Authorization": "Bearer $KEY", "Content-Type": "application/json" },
 *               "body": { "model": "llama-3.3-70b-versatile",
 *                         "messages": [{ "role": "user", "content": "ping" }],
 *                         "max_tokens": 8 } } }
 * ]
 * `$KEY` is replaced by the key from the env var (or an inline "key" field).
 * For multi-key env vars (comma separated) every key is tested separately.
 */
import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const file = resolve(process.argv[2] ?? resolve(here, "keys.json"));
if (!existsSync(file)) {
  console.error(`No config at ${file}. Copy keys.example.json and fill it.`);
  process.exit(2);
}

const entries = JSON.parse(readFileSync(file, "utf8"));
const results = [];
const TIMEOUT_MS = 25_000;

function fill(value, key) {
  if (typeof value === "string") return value.replaceAll("$KEY", key);
  if (Array.isArray(value)) return value.map((v) => fill(v, key));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fill(v, key)]));
  }
  return value;
}

async function probe(entry, key) {
  const test = fill(entry.test, key);
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(test.url, {
      method: test.method ?? "GET",
      headers: test.headers ?? {},
      body: test.body ? JSON.stringify(test.body) : undefined,
      signal: controller.signal,
    });
    const text = (await res.text()).slice(0, 240).replace(/\s+/g, " ");
    return { ok: res.ok, status: res.status, ms: Date.now() - started, detail: text };
  } catch (err) {
    return { ok: false, status: 0, ms: Date.now() - started, detail: String(err).slice(0, 160) };
  } finally {
    clearTimeout(timer);
  }
}

for (const entry of entries) {
  const raw = (entry.env ? process.env[entry.env] : "") || entry.key || "";
  const keys = String(raw).split(/[,\s]+/).map((k) => k.trim()).filter(Boolean);
  if (!keys.length) {
    results.push({ name: entry.name, index: 0, ok: false, status: 0, ms: 0, detail: "no key configured" });
    continue;
  }
  for (const [i, key] of keys.entries()) {
    const r = await probe(entry, key);
    results.push({ name: entry.name, index: i + 1, ...r });
    const mark = r.ok ? "PASS" : "FAIL";
    console.log(`${mark}  ${entry.name} #${i + 1}  ${r.status || "—"}  ${r.ms}ms  ${r.ok ? "" : r.detail}`);
  }
}

const pass = results.filter((r) => r.ok).length;
console.log(`\n${pass}/${results.length} keys alive.`);
const dead = results.filter((r) => !r.ok).map((r) => `${r.name}#${r.index}`);
if (dead.length) console.log(`Remove or replace: ${dead.join(", ")}`);
process.exit(pass === results.length ? 0 : 1);
