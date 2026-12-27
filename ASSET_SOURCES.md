# ASSET_SOURCES.md — Permanent Project Asset & Library Inventory

> **Asset-First Policy**: Always inspect and reuse existing project assets, Blender sources, GLBs, textures, animations, and verified GitHub libraries documented here before creating any new asset. New procedural or custom geometry may only be created when no suitable existing asset exists, and must match the visual quality and PBR material standards of the existing project.

---

## 1. Upstream & Third-Party GitHub Repositories / Libraries

| Repository / Package | GitHub / Upstream URL | Version / Format | License | Intended Use & Local Location |
|---|---|---|---|---|
| **AEGIS** (Base Game Engine & Procedural/Blender City, Tower, Runway, Combat) | https://github.com/Mnilax/aegis | ES Modules + GLB + Blender | Upstream project base (see `CREDITS.md`) | Core city, Stark Tower, Helicarrier, flight, combat, physics (`src/`, `models/`) |
| **Three.js** | https://github.com/mrdoob/three.js | `three@0.186.1` | MIT | WebGL PBR rendering, GLTFLoader, animation mixer, instancing (`node_modules/three`) |
| **GSAP** | https://github.com/greensock/GSAP | `gsap@^3.12.7` | Standard "No Charge" GSAP License | Timeline sequencing for Suit-Up, Stark Tower vertical deployment, launch doors, and camera transitions (`node_modules/gsap`) |
| **three.quarks** | https://github.com/Alchemist0823/three.quarks | `three.quarks@^0.18.0` | MIT | GPU/CPU particle systems: thrusters, repulsors, sparks, smoke, explosions (`node_modules/three.quarks`, `src/quarks-fx.js`) |
| **glTF-Transform** | https://github.com/donmccurdy/glTF-Transform | `@gltf-transform/core`, `extensions`, `functions@^4.1.0` | MIT | GLB inspection, mesh/texture optimization (`scripts/optimize-models.mjs`) |
| **SL UI Library** | https://github.com/SLtowl/sl-ui-library | Reference UI kit | MIT | HUD and interface design inspiration (see `CREDITS.md`) |
| **Oxanium & Barlow Condensed** | https://github.com/fontsource/fontsource | `@fontsource/oxanium`, `@fontsource/barlow-condensed` | SIL OFL 1.1 | HUD, Hangar nameplates, and Stark Tower telemetry typography |
| **Poly Haven** (Sky & Asphalt Textures) | https://polyhaven.com/ | Equirectangular HDR/JPG & PBR maps | CC0 1.0 | Sky dome, city asphalt surfaces (`src/textures/` / `src/sky*`) |

---

## 2. Character, Suit & Weapon GLB Assets (`src/assets37/`, `src/mark85-url.js`, `src/age-of-ultron/assets-urls.js`)

| Asset Name | File Path | Format | Rigging & Animations | Intended Use |
|---|---|---|---|---|
| **Mark 85** | `src/assets37/mark85.glb` | GLB | Rigged humanoid skeleton; shared procedural + clip animation system (`src/character.js`, `src/motion.js`, `src/suit-assembly.js`) | Playable suit & Hangar display (Suit 2) |
| **Mark 46** | `src/assets37/mark46.glb` | GLB | Rigged humanoid skeleton | Playable suit & Hangar display (Suit 3) |
| **Mark 85 Stormbreaker** | `src/assets37/mark85.glb` + `src/assets37/stormbreaker.glb` | GLB | Rigged humanoid + weapon attachment | Playable suit & Hangar display (Suit 4) |
| **Mark 1** | `src/assets37/mark1.glb` | GLB | Rigged humanoid skeleton | Playable suit & Hangar display (Suit 5) |
| **War Machine (Civil War)** | `src/assets37/warmachine.glb` | GLB | Rigged humanoid skeleton | Playable suit & Hangar display (Suit 6) |
| **Hulkbuster (Mark 44)** | `src/assets37/hulkbuster-orig.glb` | GLB | Heavy rigged skeleton | Playable suit & Hangar display (Suit 7) |
| **Tony Stark** | `src/assets37/tony-stark.glb` | GLB | Rigged humanoid skeleton | Playable civilian Tony & Hangar centerpiece |
| **Arc Reactor & Wristband** | `src/assets37/arc-reactor.glb`, `src/assets37/wristband.glb` | GLB | Static / attachment meshes | Tony Stark suit-up & reactor glow |
| **Titan (Base Suit)** | `models/glb/titan.glb` | GLB (source: `models/Titan.blend`) | Rigged skeleton | Playable suit & Hangar display (Suit 1) |
| **Avengers & Weapons** | `src/assets37/av-thor.glb`, `av-cap.glb`, `av-hulk.glb`, `av-widow.glb`, `av-hawkeye.glb`, `av-loki.glb`, `av-fury.glb`, `mjolnir.glb`, `cap-shield.glb` | GLB | Rigged skeletons & weapon props | Age of Ultron mode & mission allies/bosses |

---

## 3. Mission Vehicles, Robots, Monsters & Structures (`src/assets37/`, `src/assets37-urls.js`)

| Category | Asset Files | Format | Rigging & Animations | Intended Use |
|---|---|---|---|---|
| **Military Vehicles** | `veh-vtol-jet.glb`, `veh-stealth-jet.glb`, `veh-scout-tank.glb`, `veh-heavy-tank.glb`, `veh-rocket-truck.glb` | GLB | Multi-part / turret transforms | Enemy vehicles & patrol units (`missions37-kit.js`) |
| **M14 Robots & Drones** | `m14-sentry-drone.glb`, `m14-scout-drone.glb`, `m14-cyber-drone.glb`, `m14-mech-crawler.glb`, `m14-spider-mech.glb`, `m14-combat-mech.glb`, `m14-assault-bot.glb`, `m14-heavy-titan.glb`, `m14-mecha-trooper.glb` | GLB | Embedded animation clips / articulated rigs | Mission enemy units (`missions37-kit.js`) |
| **Monsters & Bosses** | `fire-dragon.glb`, `ice-dragon.glb`, `void-nemesis.glb`, `abyssal-warden.glb`, `aetherion.glb`, `inferno-rex.glb`, `chrono-titan.glb`, `shadow-stalker.glb`, `kurogane-oni.glb` + 12 more in `src/assets37-urls.js` | GLB | Embedded GLTF animation clips (`AnimationMixer`) | Mission bosses, dragons, and kaiju encounters |
| **Structures** | `struct-shield-tower.glb`, `struct-comms-array.glb`, `struct-reactor-core.glb` | GLB | Static PBR structures | Mission objectives & industrial props (`missions37-env.js`) |

---

## 4. City, Stark Tower, Vehicles & Environment Models (`models/glb/`, `models/blender/`)

| Asset Name | File Path | Format | Notes | Intended Use |
|---|---|---|---|---|
| **Stark Tower Kit** | `models/glb/tower.glb` | GLB (source: `models/tower.blend`) | Multi-part architectural kit (`Vault`, `Pier`, `Fin`, `Mast`, `Lobby`, `Rib`) with `LED` and `Shadow` materials | Stark Tower exterior & launch bay integration (`src/tower20.js`) |
| **Stark Tower Launch Runway** | `src/runway.js` | Procedural Geometry + PBR | Paired trusses, flared tunnel (`z=174..16.5`, `y=176`), chords, beacon strips | Upper launch corridor (`runway.x=-156, z=144`) |
| **City Districts & Streets** | `models/glb/architecture21.glb`, `astoria.glb`, `district20.glb`, `street.glb`, `forge20.glb` | GLB | Modular city blocks & industrial props | Shared city environment |
| **City Vehicles & Vessels** | `models/glb/vehicles21.glb`, `src/harbor.js` | GLB + Procedural Hulls | Cars, boats (`shipyard()`), harbor vessels | Traffic and City Harbor / River Channel |
| **Character & Rig Sources** | `models/glb/people21.glb`, `wardrobe.glb`, `rig23.glb` | GLB (source: `Aegis-22.blend`, `Aegis-23.blend`, `People.blend`) | Pedestrian and armor base rigs | City crowd & suit rig references |

---

## 5. Gap Analysis (Assets Verified Missing from Existing Inventory)

1. **Dedicated Submarine / Underwater Exploration Vehicle GLB**:
   - Searched `src/assets37-urls.js`, `models/manifest.json`, and `models/glb/`. No submarine or underwater exploration vehicle GLB exists in the repository (`submarineBoss` in `src/missions37-kit2.js:414` currently uses 3 primitive boxes/cylinders).
   - **Action**: Engineer a realistic, multi-component mechanical submarine / underwater exploration vehicle (`src/submarine-mesh.js` + `src/underwater.js` / `missions37-kit2.js`) with proper tapered hydrodynamic hull, conning tower, dive planes, shrouded counter-rotating propeller, articulated sensor array, floodlights, ballast vents, and PBR metallic/painted materials — no primitive box placeholders.
2. **Stark Tower Internal Vertical Launch Bay & Elevator Mechanism**:
   - `src/tower20.js` (`Vault`, `Pier`) and `src/runway.js` define the upper deck (`y=176`) and flared runway tunnel, but lack an enclosed mechanical launch chamber, vertical armour deployment elevator platform, mechanical locking clamps, and animated blast doors inside the tower vault.
   - **Action**: Build `src/launch-bay.js` integrated directly into Stark Tower at `runway.x = -156, top = 176, spawnZ = 166`, reusing the existing `runway.js` color/material palette (`navy`, `silver`, `gold`, `blue`, `amber`) and `tower.glb` architectural proportions, sequenced with **GSAP** (`gsap`) and **three.quarks** (`src/quarks-fx.js`).
