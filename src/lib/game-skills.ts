import { SPECIALIST_GAME_SKILLS } from "./game-specialist-skills";

/**
 * Professional game-making playbooks the Game Builder agent loads per job.
 * Pure data module.
 */
export type GameSkill = { id: string; title: string; method: string };

export const GAME_SKILLS: GameSkill[] = [
  {
    id: "three_scene_setup",
    title: "3D scene, renderer and lighting",
    method: `Load three.js ONLY via import map: <script type="importmap">{"imports":{"three":"/vendor/three/three.module.js"}}</script> then <script type="module">import * as THREE from "three";</script>. WebGLRenderer({antialias:true}), setPixelRatio(Math.min(devicePixelRatio,2)), outputColorSpace SRGB, toneMapping ACESFilmic, shadowMap PCFSoft. Lights: HemisphereLight (sky/ground) + one DirectionalLight with shadows (tight shadow camera) + optional warm rim light. Add Fog matching the sky colour. Resize on window resize. Never leave the scene dark: grade with colour, not by removing light.`,
  },
  {
    id: "character_design",
    title: "Designing 3D characters from shapes",
    method: `Build each character as a THREE.Group: torso (CapsuleGeometry/rounded Box), head (Sphere), eyes (small white spheres + black pupils), limbs as pivoted Groups so they swing from the shoulder/hip, optional hat/weapon/backpack. Use MeshStandardMaterial with 2-3 harmonious colours per character, roughness 0.6. Animate procedurally: idle = gentle bob + breathing scale; walk = sin(t*speed) limb swing opposite arms/legs; jump = squash on takeoff, stretch in air, squash on land. Enemies get a distinct silhouette and colour. Every character casts shadows. Declare at top of script: const CHARACTERS=[{name,role,colors,abilities}] describing what you designed.`,
  },
  {
    id: "terrain_worldbuilding",
    title: "Procedural 3D mountains and worlds",
    method: `Build terrain from a seeded height function on a segmented PlaneGeometry. Use coherent layers of noise for mountains and gentle slopes, recompute vertex normals, and sample the same height function for player placement and collision. Place landmarks and traversable routes deliberately. Use instancing for repeated trees or rocks, fog for distant transitions, and bounded geometry and shadow budgets for mobile. Make the seed reproducible and ensure restart recreates the same world. Verify walking, falling and boundaries; report if WebGL is unavailable.`,
  },
  {
    id: "camera_rigs",
    title: "Third-person, first-person and top-down cameras",
    method: `Third person: camera follows target with offset behind+above, smooth via position.lerp(desired, 1-Math.exp(-6*dt)), lookAt target head. First person: pointer lock on click, yaw on body, pitch on camera clamped ±85°. Top-down/isometric: fixed angle, follow with damping. Never snap the camera.`,
  },
  {
    id: "camera_relative_controls",
    title: "Camera-relative movement and inputs",
    method: `W moves where the camera looks: forward = camera direction flattened on Y, right = forward×up. Keyboard WASD/arrows + Space jump + Shift sprint; preventDefault on game keys. Touch: left-half virtual joystick, right-side action buttons, shown on touch devices. Gamepad via navigator.getGamepads in the loop. Rotate the character smoothly toward its move direction.`,
  },
  {
    id: "fixed_step_loop",
    title: "Game loop and physics",
    method: `One requestAnimationFrame loop: dt=Math.min(clock.getDelta(),0.05); accumulate and step physics at 1/60. Gravity, ground check, coyote time 0.1s, jump buffer 0.1s. Collisions: AABB/sphere vs world boxes, resolve along smallest overlap axis. Damping v*=Math.exp(-k*dt). Feel constants named at top (ACCEL, MAX_SPEED, JUMP_V, GRAVITY).`,
  },
  {
    id: "enemy_ai",
    title: "Enemy behaviour",
    method: `Small state machine per enemy: patrol → chase (within range, line of sight) → attack (cooldown) → stunned/dead. Steering with separation so enemies don't stack. Telegraph attacks 0.3s before (colour flash / wind-up). Scale count and speed with level.`,
  },
  {
    id: "levels_and_progression",
    title: "Levels, difficulty and scoring",
    method: `At least 3 levels or escalating waves with new layout, colours or enemy type each. Collectibles, score popups, combo multiplier, high score in localStorage (try/catch). Easy first minute, steady ramp, a boss or finale.`,
  },
  {
    id: "game_states_ui",
    title: "Menus, HUD, pause and game over",
    method: `HTML overlay HUD over the canvas (score, health, level, pause, mute). Title screen with controls, Pause on P/Esc, Game Over and Victory screens with Play Again that resets state without reload. Readable, rounded, high-contrast UI. Set document.body.dataset.gameReady="1" after the first frame renders.`,
  },
  {
    id: "juice_and_vfx",
    title: "Game feel, particles and effects",
    method: `Pooled particle bursts (InstancedMesh or Points) on hits and pickups, screen shake with decaying trauma, hit-stop 50ms, emissive flash on damage, coin spin + bob, dust puffs on landing, smooth easing on UI.`,
  },
  {
    id: "procedural_audio",
    title: "Synthesized sound and music",
    method: `WebAudio only, unlock on first gesture. Master gain + mute toggle. SFX: jump glide up, pickup arpeggio, hit noise burst, explosion lowpassed noise. Light looping music from a few oscillators with low gain. Never let audio errors break the game.`,
  },
  {
    id: "mobile_performance",
    title: "Performance on phones",
    method: `Under ~100 draw calls and ~100k triangles. Reuse geometries/materials, InstancedMesh for repeated props, cap pixel ratio at 2, one shadow-casting light, dispose removed objects. Pool bullets/particles.`,
  },
  {
    id: "two_d_games",
    title: "2D games when asked",
    method: `Only when the user asks for 2D/pixel/retro: Canvas 2D with devicePixelRatio scaling, fixed-step loop, AABB collisions, sprite drawing from code, same HUD/states/audio/juice rules.`,
  },
  {
    id: "publish_ready",
    title: "Making the game publish-ready",
    method: `Single self-contained index.html, title tag set to the game name, no console errors, works offline, restart without reload, touch controls on phones, instructions on title screen.`,
  },
  ...SPECIALIST_GAME_SKILLS.map(({ id, title, method }) => ({ id, title, method })),
];

export function getGameSkill(id: string): GameSkill | undefined {
  return GAME_SKILLS.find((s) => s.id === id);
}
