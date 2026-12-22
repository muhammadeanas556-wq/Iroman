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

Test: `node test/missions37.mjs` plays all 13 missions through their logic without a browser.

## Registered missions

1. **Escape** (`src/missions37-m01.js`) — desert prison breakout, monster garrison, APCs, 3 weapons depots, radio tower bonus, Warlord Tank boss, and north-gate escape.
2. **First Flight** (`src/missions37-m02.js`) — flight-calibration gate course over Aegis Spire HQ, sudden transport assault with HQ defense, hunter drones threatening civilian vehicles, and the multi-phase Valkyrie Gunship boss.
3. **Stolen Arsenal** (`src/missions37-m03.js`) — Redrock Canyon multi-stage raid across 7 weapons caches, 6 AA batteries, evacuating weapons convoys, allied Viper fighter escorts, Syndicate assault gunships, and the Canyon Command Gunship boss.
4. **Syndicate Factories** (`src/missions37-m04.js`) — alpine valley with 4 weapons factories, strategic perimeter-clearing order, and civilian worker protection.
5. **Fortress Compound** (`src/missions37-m05.js`) — fortified hillside mansion, 10 perimeter defenses, 3 countdown missile silos, enemy battlesuits, and weapons reactor core.
6. **Flying Fortress** (`src/missions37-m06.js`) — high-altitude aerial pursuit of a moving airborne fortress with 6 exterior weak points advancing on a valley town.
7. **Arctic Battle** (`src/missions37-m07.js`) — snow-covered nuclear valley, 10 AA batteries, 3 power reactors shielding the Tatyana siege weapon, and rival boss Cobalt Titan.
8. **Lost Destroyer** (`src/missions37-m08.js`) — frozen Arctic sea, 4 energy-field jammer generators, protectable Allied Destroyer, and experimental Leviathan Submarine boss.
9. **On Defense** (`src/missions37-m09.js`) — urban HQ defense against returning boss Cobalt Titan recharging at 4 protected city power stations.
10. **Reactor Siege** (`src/missions37-m10.js`) — coastal nuclear plant multi-wave siege with hostage rescue and cyan Tesla Shield Gates.
11. **Island Attack** (`src/missions37-m11.js`) — coastal island fortress, 4 power couplings, hostile interceptors, central giant cannon, and Commander Vane boss.
12. **Space Tether** (`src/missions37-m12.js`) — multi-layered dismantling of an orbital canyon tether spire against a final countdown.
13. **Victor Von Doom** (`src/missions37-m13.js`) — final obsidian citadel showdown against Victor Von Doom (200 HP, mystic armor, Aura of Haazareth, Fusion Beam, teleportation, shock nova, eldritch salvo) alongside the fire-breathing Doomfire Dragon and Doombot drone legion.

## Supplied assets (Mission 1)

Optimised with glTF-Transform (webp textures capped at 1024 px, meshopt geometry) and embedded as data URLs
through `src/assets37-urls.js` (build uses esbuild's `.glb` dataurl loader). `src/missions37-assets.js` loads them
once; `missions37-monsters.js` mounts the five skinned monsters (Idle/Walk/Run/Attack/Roar/Die) with their own
AI; `missions37-prison.js` places the prison compound, hides its terrain/trees/gatehouse/centre cell block, and
turns walls, towers, cell blocks, admin/kitchen blocks, water tower, booth and van into collision solids.
Without the assets (Node tests) the mission falls back to the procedural creatures and walls.
