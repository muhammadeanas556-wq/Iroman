# Mission framework (v37)

Missions are self-contained definitions in `src/missions37-mNN.js`, registered in `registry` inside
`src/missions37.js`. The framework supplies the world, objectives, HUD, rays, damage, explosions,
projectiles, boss bar, waypoints, result card, retry/exit and saved progress (`aegis.missions37`).

A definition provides: `id`, `title`, `location`, `briefing`, `introSeconds`, `origin` (world position of the
mission's own ground, outside the city), `objectives`, `build(w)` returning `{pos,yaw}`, `update(w,dt)`,
`isComplete(w)` and optional `onStart`, `onBlast`, `onKill`, `statRows`, `bossHint`, `outro`.

Building blocks live in `src/missions37-kit.js`: ground, walls, buildings, cover, soldiers (idle, alert,
engage), explosive barrels, depots, a radio tower, breakable doors, APCs and the armored tank boss.
Everything is generated from primitives, so missions add no asset files.

Hooks into the game (all in `src/main.js`): ray/collision (`trace`), aim assist (`externalTarget`), player
damage (`breakAt`), hurt gating (`externalFight`), restart (`reset`), exit (`menu`), and the frame update.
The ±895 m world clamp is skipped while a mission is active.

Test: `node test/missions37.mjs` plays Missions 1, 2, and 3 through their logic without a browser.

## Registered missions

1. **Escape** (`src/missions37-m01.js`) — desert prison breakout, monster garrison, APCs, 3 weapons depots, radio tower bonus, Warlord Tank boss, and north-gate escape.
2. **First Flight** (`src/missions37-m02.js`) — flight-calibration gate course over Aegis Spire HQ, sudden transport assault with HQ defense, hunter drones threatening civilian vehicles, and the multi-phase Valkyrie Gunship boss.
3. **Stolen Arsenal** (`src/missions37-m03.js`) — Redrock Canyon multi-stage raid across 7 weapons caches, 6 AA batteries, evacuating weapons convoys, allied Viper fighter escorts, Syndicate assault gunships, and the Canyon Command Gunship boss.

## Supplied assets (Mission 1)

Optimised with glTF-Transform (webp textures capped at 1024 px, meshopt geometry) and embedded as data URLs
through `src/assets37-urls.js` (build uses esbuild's `.glb` dataurl loader). `src/missions37-assets.js` loads them
once; `missions37-monsters.js` mounts the five skinned monsters (Idle/Walk/Run/Attack/Roar/Die) with their own
AI; `missions37-prison.js` places the prison compound, hides its terrain/trees/gatehouse/centre cell block, and
turns walls, towers, cell blocks, admin/kitchen blocks, water tower, booth and van into collision solids.
Without the assets (Node tests) the mission falls back to the procedural creatures and walls.
