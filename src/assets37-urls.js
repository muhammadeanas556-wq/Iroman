// Optimised mission character, monster, vehicle & boss assets (lazy-loaded per mission).
// Release builds emit these as external binary .glb files under dist/assets/ with CDN caching.
import demon from './assets37/horned-demon.glb'
import cyclops from './assets37/cyclops.glb'
import gargoyle from './assets37/gargoyle.glb'
import lurker from './assets37/deep-lurker.glb'
import brute from './assets37/lava-brute.glb'
import doom from './assets37/doom.glb'
import fireDragon from './assets37/fire-dragon.glb'
import iceDragon from './assets37/ice-dragon.glb'
// 14 newly integrated monster & boss GLBs (decimated & normalized to 2.0m height, feet at y=0)
import nyxarion from './assets37/mon-nyxarion.glb'
import doomreaver from './assets37/mon-doomreaver.glb'
import voidNemesis from './assets37/mon-void.glb'
import auric from './assets37/mon-auric.glb'
import hellforged from './assets37/mon-hellforged.glb'
import ironvex from './assets37/mon-ironvex.glb'
import umbraxon from './assets37/mon-umbraxon.glb'
import malgorath from './assets37/mon-malgorath.glb'
import protector from './assets37/mon-protector.glb'
import rhaum from './assets37/mon-rhaum.glb'
import forestGolem from './assets37/mon-forest-golem.glb'
import ignaroth from './assets37/mon-ignaroth.glb'
import aetherion from './assets37/mon-aetherion.glb'
import flameBull from './assets37/mon-flame-bull.glb'
// 5 newly integrated real 3D vehicle & fighter jet GLBs
import vtolJet from './assets37/veh-vtol-jet.glb'
import stealthJet from './assets37/veh-stealth-jet.glb'
import scoutTank from './assets37/veh-scout-tank.glb'
import heavyTank from './assets37/veh-heavy-tank.glb'
import rocketTruck from './assets37/veh-rocket-truck.glb'
// 3 newly supplied real 3D destructible military/server infrastructure GLBs
import mortarTower from './assets37/struct-mortar-tower.glb'
import teslaTower from './assets37/struct-tesla-tower.glb'
import spawnPortal from './assets37/struct-spawn-portal.glb'
// Mission 14 (War of Destruction) real 3D robot, drone, mech, turret & golem GLBs (NO android humanoids!)
import m14Drone from './assets37/m14-drone.glb'
import m14Cyber from './assets37/m14-cyber.glb'
import m14Mech from './assets37/m14-mech.glb'
import m14Spider from './assets37/m14-spider.glb'
import m14Hunter from './assets37/m14-hunter.glb'
import m14BombBot from './assets37/m14-bombbot.glb'
import m14Wolf from './assets37/m14-wolf.glb'
import m14Turret from './assets37/m14-turret.glb'
import m14Golem from './assets37/m14-golem.glb'
// Real supplied industrial / compound GLB models for factory & facility replacements
import oilRig from './assets37/oil-rig.glb'
import secretLab from './assets37/secret-lab.glb'
import dockyard from './assets37/dockyard.glb'
import prisonCompound from './assets37/prison-compound.glb'
import armyBase from './assets37/army-base.glb'
// Newly supplied spaceships, alien craft, fighter aircraft & antenna/server terminal GLBs
import battleCruiser from './assets37/battle-cruiser.glb'
import cargoHauler from './assets37/cargo-hauler.glb'
import crescentShip from './assets37/crescent-ship.glb'
import scoutSaucer from './assets37/scout-saucer.glb'
import multiroleFighter from './assets37/multirole-fighter.glb'
import commsSatellite from './assets37/comms-satellite.glb'
import spaceTelescope from './assets37/space-telescope.glb'
import landingBooster from './assets37/landing-booster.glb'
export default {
 demon,cyclops,gargoyle,lurker,brute,doom,fireDragon,iceDragon,
 nyxarion,doomreaver,voidNemesis,auric,hellforged,ironvex,umbraxon,
 malgorath,protector,rhaum,forestGolem,ignaroth,aetherion,flameBull,
 vtolJet,stealthJet,scoutTank,heavyTank,rocketTruck,
 mortarTower,teslaTower,spawnPortal,
 m14Drone,m14Cyber,m14Mech,m14Spider,m14Hunter,m14BombBot,m14Wolf,m14Turret,m14Golem,
 oilRig,secretLab,dockyard,prisonCompound,armyBase,
 battleCruiser,cargoHauler,crescentShip,scoutSaucer,multiroleFighter,
 commsSatellite,spaceTelescope,landingBooster
}
