# Game Agent Upgrade: 3D-first, NVIDIA-powered, smooth split studio

## What you will get
1. **3D games by default.** Every new game is built in real 3D (lit scenes, camera, shadows, characters). If the prompt says "2D", "pixel", "retro" or "platformer 2D", the agent builds 2D instead.
2. **Asks first, then builds.** The game wizard asks 5 short questions (style, camera, controls, goal, characters). The agent builds only from those answers, and asks again if something important is missing.
3. **Built on the NVIDIA brain only.** Planning, building and edits all run on the NVIDIA key in your backend. If NVIDIA is busy, the agent waits and retries once and tells the user, instead of silently switching to another AI.
4. **Smooth split when ready.** While building, the user sees one screen with the glowing progress steps. When the game is ready, the screen slides apart smoothly: game on the left, "Change with AI" chat on the right. On phones it becomes Game / Chat tabs.
5. **Designs characters.** The agent creates a hero, enemies and props as built 3D characters (head, body, limbs, faces, colors, idle/walk/jump animation), plus a character sheet card in the chat that shows what it designed.
6. **Professional game skills.** A game skills library the agent loads per job: 3D scene and lighting, third-person and first-person cameras, camera-relative controls, touch joystick, physics and collisions, enemy AI, levels and difficulty, scoring and high score, menus/pause/game-over, particles and screen shake, synthesized sound, performance on phones, and 2D equivalents.
7. **Publisher options.** In the studio: Publish, Update, Unpublish, copy share link, cover image (NVIDIA image), title, description, genre, and public/private. Published games play at /play/{id}.
8. **Better Game dashboard.** Gallery redesigned: search, genre filters, sort (recent / most played), cover art cards, status badges (Draft / Building / Live), quick actions (Open, Play, Publish, Delete).

## What I will not promise
- I can't test real NVIDIA builds here if your AI credits are empty; I will test the parts I can (split screen, dashboard, publish buttons, rules).
- Characters are built from shapes in code, not downloaded artist models, because games run offline inside the player.

## Technical details
- **3D engine in the player:** host a pinned copy of three.js on our own site (`public/vendor/three/`) and let the game file load it through an import map. Today the agent is told "no libraries, Canvas 2D only" (build-chat.ts game prompt), which is why games are 2D. Player sandbox already allows same-origin scripts.
- **Mode decision:** new pure module `src/lib/game-mode.ts` (`detectGameDimension(prompt, answers)` returns "3d" | "2d", 3D default) with a check file asserting: "make a racing game" → 3d, "make a 2D pixel platformer" → 2d.
- **Skills:** new `src/lib/game-skills.ts` (playbooks like the existing agent playbooks) + `use_game_skill` tool in build-chat.ts; game system prompt rewritten for 3D output contract, character design rules, fixed-step loop, `data-game-ready` signal.
- **NVIDIA-only:** game runs keep routing via `NVIDIA_GAME_MODEL_ID`; add one retry with wait on 429/5xx and a clear message.
- **Split:** `GameWorkspace.tsx` starts single-pane while building; on first successful build it animates the existing split ratio from 100/0 to the saved ratio (framer-motion, reduced-motion respected); mobile tabs below 768px.
- **Characters:** agent emits a `character_sheet` step (name, role, colors, abilities) rendered as a card in the game chat.
- **Publisher panel:** extend existing `publishGame` with unpublish/update + metadata edit; panel in studio header.
- **Dashboard:** rework `agent.games.tsx` gallery with filters/sort/badges using existing `listGames`.
- Head metadata kept for game routes; AGENTS.md gets one rule on 3D-default + self-hosted engine.
