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

Test: `node test/missions37.mjs` plays all 12 pure-combat missions through their logic without a browser.

## Registered missions (No lap/ring courses — 100% pure combat with real 3D environments)

1. **Escape** (`src/missions37-m01.js`, `prison-compound.glb`) — Prison camp breakout, monsters, APCs, weapons depots, Warlord Tank boss.
2. **Stolen Arsenal** (`src/missions37-m03.js`, `desert-outpost.glb`) — Desert Outpost raid across 7 caches, AA batteries, convoys, allied Viper jets, Command Gunship.
3. **Army Base Raid** (`src/missions37-m04.js`, `army-base.glb`) — Army Base Compound assault with 4 command facilities and civilian worker protection.
4. **Jungle Stronghold** (`src/missions37-m05.js`, `jungle-camp.glb`) — Jungle River Camp with 10 perimeter defenses, 3 countdown missile silos, battlesuits, and weapons reactor.
5. **Airfield Fortress** (`src/missions37-m06.js`, `airfield.glb` + `fire-dragon.glb`) — Military Airfield aerial pursuit of the moving Flying Fortress and Fire Dragon.
6. **Arctic Battle** (`src/missions37-m07.js`, `snow-ridge.glb` + `ice-dragon.glb`) — Snow Bunker Ridge, animated Ice Dragon, 3 reactors shielding the Tatyana siege weapon, and Cobalt Titan boss.
7. **Lost Destroyer** (`src/missions37-m08.js`, `dockyard.glb`) — Naval Dockyard with 4 energy-field jammers, Allied Destroyer protection, and Leviathan Submarine boss.
8. **On Defense** (`src/missions37-m09.js`, `urban-block.glb`) — Urban War Block defense against returning boss Cobalt Titan recharging at 4 protected power stations.
9. **Offshore Rig Siege** (`src/missions37-m10.js`, `oil-rig.glb` + `fire-dragon.glb`) — Offshore Oil Rig hostage rescue, animated Fire Dragon, and 3-wave aerial siege.
10. **Island Attack** (`src/missions37-m11.js`, `airfield.glb`) — Island Airbase fortress, 4 power couplings, interceptors, Giant Cannon, and Commander Vane boss.
11. **Secret Lab Tether** (`src/missions37-m12.js`, `secret-lab.glb`) — Secret Lab Compound multi-stage dismantling of the orbital tether spire against a countdown.
12. **Victor Von Doom** (`src/missions37-m13.js`, **Real Free-Flight City** + `doom.glb` + `fire-dragon.glb` + `ice-dragon.glb`) — Final showdown inside the full Free-Flight Metropolis against Victor Von Doom (100 HP), Fire & Ice Dragons, roaming monsters, and aerial Doombots.

## Supplied assets (Mission 1)

Optimised with glTF-Transform (webp textures capped at 1024 px, meshopt geometry) and embedded as data URLs
through `src/assets37-urls.js` (build uses esbuild's `.glb` dataurl loader). `src/missions37-assets.js` loads them
once; `missions37-monsters.js` mounts the five skinned monsters (Idle/Walk/Run/Attack/Roar/Die) with their own
AI; `missions37-prison.js` places the prison compound, hides its terrain/trees/gatehouse/centre cell block, and
turns walls, towers, cell blocks, admin/kitchen blocks, water tower, booth and van into collision solids.
Without the assets (Node tests) the mission falls back to the procedural creatures and walls.
