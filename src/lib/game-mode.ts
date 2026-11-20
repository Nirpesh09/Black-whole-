/**
 * Decides whether a game is built in 3D (default) or 2D.
 * Pure module: no React, no three.js, safe on server and client.
 */
export type GameDimension = "3d" | "2d";

const TWO_D = /\b(2d|2-d|two[- ]dimensional|pixel(?:[- ]art)?|8[- ]?bit|16[- ]?bit|retro|side[- ]?scroll(?:er|ing)?|top[- ]?down 2d|flat|sprite|canvas 2d|tetris|snake|pong|breakout|flappy)\b/i;
const THREE_D = /\b(3d|3-d|three[- ]dimensional)\b/i;

export function detectGameDimension(prompt: string, answers: string[] = []): GameDimension {
  const text = [prompt, ...answers].join(" \n ");
  if (THREE_D.test(text)) return "3d";
  if (TWO_D.test(text)) return "2d";
  return "3d";
}

/** Same-origin path of the bundled three.js copy that games import. */
export const THREE_VENDOR_PATH = "/vendor/three/three.module.js";

/** One-time draft handoff between authenticated agent surfaces. */
export const GAME_BRIEF_HANDOFF_KEY = "bw-game-brief-handoff";
