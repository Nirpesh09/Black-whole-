/**
 * Focused browser-game methods. Keywords select the techniques likely to help
 * a request; they do not imply that a feature or tool was executed.
 */
export type SpecialistGameSkill = {
  id: string;
  title: string;
  match: RegExp;
  method: string;
};

export const SPECIALIST_GAME_SKILLS: SpecialistGameSkill[] = [
  {
    id: "terrain_navigation",
    title: "Traversable terrain",
    match: /\b(mountain|terrain|landscape|hills?|cliff|valley)\b/i,
    method:
      "Use seeded terrain with a shared height sampler for rendering, collision and object placement. Limit slope and step height, reserve reachable routes, prevent spawning inside terrain, and test edge and steep-slope movement.",
  },
  {
    id: "world_streaming",
    title: "Large world management",
    match: /\b(open world|large world|infinite world|streaming world|exploration)\b/i,
    method:
      "Divide the world into deterministic cells around the player. Reuse geometry and materials, load and unload in bounded batches, preserve persistent state by cell ID, and test crossings, rapid travel and restart. Avoid unbounded scene objects.",
  },
  {
    id: "procedural_environment",
    title: "Procedural environment art",
    match: /\b(forest|trees?|desert|jungle|island|cave|nature|rocks?)\b/i,
    method:
      "Create a readable biome palette and distinctive silhouettes from procedural meshes. Scatter deterministically with exclusion zones for paths and spawns. Instance repeated props and verify that scenery does not block required navigation.",
  },
  {
    id: "city_level_design",
    title: "City and interior levels",
    match: /\b(city|town|street|building|indoor|interior|house|room)\b/i,
    method:
      "Assemble reusable building and room modules with clear paths, landmarks and collision proxies. Keep camera clearance, entrance reachability and light/dark contrast in mind; reuse meshes and materials.",
  },
  {
    id: "character_rigging",
    title: "Procedural character rigs",
    match: /\b(character|avatar|hero|player model|npc|creature)\b/i,
    method:
      "Create a Three.js group hierarchy with separate joint pivots for head, torso and limbs. Give characters readable silhouettes and a scale reference. Blend time-based idle, movement and action poses and reset transforms on restart.",
  },
  {
    id: "third_person_camera",
    title: "Third-person camera collision",
    match: /\b(third.person|over.the.shoulder|follow camera)\b/i,
    method:
      "Keep independent yaw and clamped pitch, smooth follow by delta time, and raycast from target toward desired camera position to avoid passing through walls. Maintain the target's visibility and test at corners and mobile input.",
  },
  {
    id: "first_person_camera",
    title: "First-person controls",
    match: /\b(first.person|fps|pointer lock)\b/i,
    method:
      "Request pointer lock only on a user gesture, provide an accessible start control, clamp pitch and pause when lock is lost. Support keyboard and touch alternatives and restore focus on exit.",
  },
  {
    id: "platforming_feel",
    title: "Platforming movement",
    match: /\b(platformer|platforming|jump|parkour|obstacle course)\b/i,
    method:
      "Use fixed-step gravity, grounded checks, coyote time and jump buffering, with tunable acceleration and terminal speed. Test landing at different frame rates, jump edges, moving platforms and restart.",
  },
  {
    id: "racing_handling",
    title: "Racing and vehicles",
    match: /\b(rac(?:e|er|ing)|vehicle|car|kart|driv(?:e|ing)|track)\b/i,
    method:
      "Separate acceleration, braking, lateral grip and steering response. Use checkpoints in order, reset to the last safe pose, keep HUD and timer consistent, and verify touch steering and reverse recovery.",
  },
  {
    id: "flight_handling",
    title: "Flight controls",
    match: /\b(flight|fly|flying|aircraft|airplane|spaceship)\b/i,
    method:
      "Use frame-rate-independent steering and speed limits with explicit pitch, yaw and roll. Keep camera horizon and controls readable; provide a reset and touch controls, and test stall and boundary behavior.",
  },
  {
    id: "combat_feedback",
    title: "Responsive combat",
    match: /\b(combat|fight|weapon|sword|attack|melee|shooter|shooting)\b/i,
    method:
      "Separate attack input, wind-up, active hit window and recovery. Apply each hit once, show readable telegraphs and feedback, and test cooldown, invulnerability, multiple targets and restart.",
  },
  {
    id: "projectiles",
    title: "Projectiles and aiming",
    match: /\b(bullet|projectile|shoot|laser|archer|arrow|aim)\b/i,
    method:
      "Pool projectiles with bounded lifetimes, collision sweeps for fast movement and clear ownership. Verify aim origin, wall occlusion, friendly-fire rules, cooldown and touch input.",
  },
  {
    id: "enemy_pathfinding",
    title: "Enemy navigation",
    match: /\b(enemy|enemies|monster|zombie|npc|pathfind)\b/i,
    method:
      "Use simple grid-based navigation or steering appropriate to the level. Rate-limit path updates, handle unreachable goals and dynamic obstacles, avoid enemy overlap, and test stuck recovery.",
  },
  {
    id: "boss_encounters",
    title: "Boss encounters",
    match: /\b(boss|finale|raid)\b/i,
    method:
      "Use a finite-state encounter with readable attack telegraphs, cooldowns, a fair damage window and a resettable victory condition. Test each state transition and avoid unavoidable attacks.",
  },
  {
    id: "puzzle_design",
    title: "Puzzle state and hints",
    match: /\b(puzzle|riddle|escape room|logic|switch|maze)\b/i,
    method:
      "Represent puzzle state explicitly, ensure the solution is reachable, give a readable hint without revealing the answer, and provide reset. Test incorrect sequences, repeated actions and completion exactly once.",
  },
  {
    id: "inventory_system",
    title: "Inventory and items",
    match: /\b(inventory|item|equipment|loot|crafting)\b/i,
    method:
      "Assign stable item IDs and a bounded inventory. Validate pickup, consume, equip and discard transitions; update UI from state and guard against duplicate pickup or loss during restart.",
  },
  {
    id: "quests_dialogue",
    title: "Quests and dialogue",
    match: /\b(quest|dialogue|dialog|story|narrative|mission)\b/i,
    method:
      "Model quest stages and dialogue choices as data with explicit prerequisites and completion. Support keyboard focus, avoid advancing twice, and verify the objective can be completed and resumed.",
  },
  {
    id: "wave_spawning",
    title: "Wave and spawn balancing",
    match: /\b(waves?|arena|survival|horde|spawn)\b/i,
    method:
      "Use a bounded spawn budget and safe spawn zones outside the player collider. Telegraph the next wave, increase difficulty gradually, and verify completion even if an entity leaves bounds.",
  },
  {
    id: "strategy_systems",
    title: "Strategy and turn-based rules",
    match: /\b(strategy|turn.based|tactics|board|chess|tower defense)\b/i,
    method:
      "Keep turns and legal actions in a single authoritative state, highlight valid moves, reject invalid input, and resolve victory or stalemate once. Test rapid input and restart from each phase.",
  },
  {
    id: "sports_gameplay",
    title: "Sports game rules",
    match: /\b(sports?|football|soccer|basketball|cricket|tennis|golf)\b/i,
    method:
      "Implement a clear scoring rule, boundaries, match timer or rounds, and consistent restart. Make contact and possession visible; test touch input, score transitions and end-of-match state.",
  },
  {
    id: "simulation_economy",
    title: "Simulation and economy",
    match: /\b(simulator|simulation|tycoon|farm|management|economy)\b/i,
    method:
      "Define resources, costs and production rates in data. Apply purchases atomically, prevent negative balances, cap offline progression, and surface clear feedback when an action is unavailable.",
  },
  {
    id: "animation_state_machine",
    title: "Character animation states",
    match: /\b(animat(?:ion|ed|e)|walk|run|idle|jump|dance)\b/i,
    method:
      "Separate locomotion and action states, interpolate poses by elapsed time, and reset joints to a known bind pose. Handle rapid state changes and pause/resume without accumulating rotations.",
  },
  {
    id: "lighting_atmosphere",
    title: "Lighting and atmosphere",
    match: /\b(lighting|shadows?|atmosphere|sunset|night|mood|realistic)\b/i,
    method:
      "Choose a coherent lighting direction and exposure, preserve contrast between player, hazards and background, and use one bounded shadow-casting light when needed. Check visibility on small screens.",
  },
  {
    id: "weather_cycle",
    title: "Weather and time of day",
    match: /\b(weather|rain|snow|fog|day.night|sunrise)\b/i,
    method:
      "Use pooled particles and a bounded time-based lighting cycle. Pause simulation cleanly, support a reduced-effects option, and keep gameplay hazards distinguishable in every weather state.",
  },
  {
    id: "ui_accessibility",
    title: "Accessible game UI",
    match: /\b(accessib|keyboard|screen reader|colorblind|colourblind|high.contrast)\b/i,
    method:
      "Use semantic HTML for menus, labeled controls and visible focus. Provide keyboard operation, readable contrast, non-color cues, reduced-motion settings and avoid trapping focus in overlays.",
  },
  {
    id: "touch_gestures",
    title: "Touch controls",
    match: /\b(touch|mobile|phone|tablet|joystick)\b/i,
    method:
      "Use pointer events with pointer capture and independent pointers for movement and action. Size controls for thumbs, prevent unintended scrolling only during play, handle cancel and resize, and test a two-finger interaction.",
  },
  {
    id: "audio_mixing",
    title: "Audio controls",
    match: /\b(audio|sound|music|mute|sfx)\b/i,
    method:
      "Unlock Web Audio from a user gesture; use a shared master gain and separate music/effects gains. Limit concurrent voices, stop oscillators, handle rejected resume, and make mute state accessible.",
  },
  {
    id: "save_restore",
    title: "Save and restore",
    match: /\b(save|persist|checkpoint|continue|progress)\b/i,
    method:
      "Serialize versioned, minimal game state and validate it before restoration. Catch storage errors in sandboxed iframes, avoid saving secrets, and test corrupted, missing and old saves.",
  },
  {
    id: "performance_profiling",
    title: "Browser performance",
    match: /\b(performance|optim(?:ize|ise)|lag|fps|stutter|slow)\b/i,
    method:
      "Measure frame time and renderer.info where available; reuse resources, pool transient objects and cap pixel ratio. Dispose geometry, materials and listeners on teardown. Report measured results separately from estimates.",
  },
  {
    id: "game_regression",
    title: "Game regression testing",
    match: /\b(test|debug|bug|broken|crash|fix|verify)\b/i,
    method:
      "Reproduce the reported issue, inspect relevant code before editing, preserve unrelated game mechanics, and exercise the affected interaction plus start, pause and restart. Report actual checks and any untested behavior.",
  },
  {
    id: "multiplayer_boundaries",
    title: "Multiplayer architecture",
    match: /\b(multiplayer|online|co.op|cooperative|networked|leaderboard)\b/i,
    method:
      "Distinguish local play from networked play. Use an authorized backend for rooms, state, disconnect and score validation when available; if unavailable describe the limitation and never claim remote play works.",
  },
  {
    id: "user_assets",
    title: "User-supplied assets",
    match: /\b(upload|image|picture|asset|model|texture|glb|gltf)\b/i,
    method:
      "Inspect the supplied asset and actual supported formats before use. Preserve its durable URL when permitted, handle load errors and origins, and never claim an image was converted into a 3D mesh without a real conversion service.",
  },
];

export function selectSpecialistGameSkills(
  prompt: string,
  limit = 6,
  projectContext = "",
): SpecialistGameSkill[] {
  const query = prompt.slice(0, 16_000);
  const context = projectContext.slice(0, 16_000);
  const current = SPECIALIST_GAME_SKILLS.filter((skill) => skill.match.test(query));
  const related = SPECIALIST_GAME_SKILLS.filter(
    (skill) => !skill.match.test(query) && skill.match.test(context),
  );
  return [...current, ...related].slice(0, Math.max(0, limit));
}
