// Mission 15 (Cage Match: Helicarrier Assault) dedicated GLB URL map.
// Uses the supplied downloaded assets folder + existing AEGIS assets37 library.
// ZERO procedural replacement models.
import m15Carrier from '../assets37/m15-carrier.glb'
import m15StarshipHangar from '../assets37/m15-starship-hangar.glb'
import m15Dropship from '../assets37/m15-dropship.glb'
import m15Fighter from '../assets37/m15-fighter.glb'
import m15Stealth from '../assets37/m15-stealth.glb'
import m15ReconDrone from '../assets37/m15-recon-drone.glb'
import m15KamikazeDrone from '../assets37/m15-kamikaze-drone.glb'
import m15CombatMech from '../assets37/m15-combat-mech.glb'
import m15TrackedMech from '../assets37/m15-tracked-mech.glb'
import m15Turret from '../assets37/m15-turret.glb'
import m15Sentry from '../assets37/m15-sentry.glb'
import m15FighterPad from '../assets37/m15-fighter-pad.glb'
import m15Hangar from '../assets37/m15-hangar.glb'
import m15Bridge from '../assets37/m15-bridge.glb'
// Existing AEGIS game assets reused for real propulsion engines, sabotage cores & radar arrays
import m15Booster from '../assets37/landing-booster.glb'
import m15ArcReactor from '../assets37/arc-reactor.glb'
import m15CommsSat from '../assets37/comms-satellite.glb'
import m15TeslaTower from '../assets37/struct-tesla-tower.glb'
// Fast non-KTX2 real 3D GLB fallbacks (ensures ZERO primitive boxes/cones ever spawn while KTX2 streams)
import m15AltFighter from '../assets37/multirole-fighter.glb'
import m15AltDrone from '../assets37/m14-drone.glb'
import m15AltMech from '../assets37/m14-mech.glb'

export default {
  m15Carrier,
  m15StarshipHangar,
  m15Dropship,
  m15Fighter,
  m15Stealth,
  m15ReconDrone,
  m15KamikazeDrone,
  m15CombatMech,
  m15TrackedMech,
  m15Turret,
  m15Sentry,
  m15FighterPad,
  m15Hangar,
  m15Bridge,
  m15Booster,
  m15ArcReactor,
  m15CommsSat,
  m15TeslaTower,
  m15AltFighter,
  m15AltDrone,
  m15AltMech
}
