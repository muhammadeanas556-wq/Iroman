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

Test: `node test/missions37.mjs` plays Mission 1 through its logic without a browser.
