import { detectGameDimension } from "./game-mode";

const cases: Array<[string, string[], "3d" | "2d"]> = [
  ["make a racing game", [], "3d"],
  ["make a 2D pixel platformer", [], "2d"],
  ["a retro snake game", [], "2d"],
  ["a retro style but in 3D", [], "3d"],
  ["zombie shooter", ["Pixel art"], "2d"],
];
let failed = 0;
for (const [p, a, want] of cases) {
  const got = detectGameDimension(p, a);
  if (got !== want) { failed++; console.error(`FAIL "${p}" → ${got}, want ${want}`); }
}
if (failed) process.exit(1);
console.log(`game-mode: ${cases.length} cases passed`);
