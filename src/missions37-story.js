// Mission-specific JARVIS storyline briefings, target guides, completion & failure dialogue
// for all 14 campaign operations. Every mission has a unique narrative and clear MAIN TARGET.
export const MISSION_STORY = Object.freeze({
  escape: {
    headline: 'DETENTION WORKSHOP EXIT',
    why: 'Hostile captors sealed the workshop to trap you without full airspace access.',
    how: 'Blast open the steel exit door with repulsors, then clear the exterior guards and reach the extraction point.',
    intro: 'Sir, your suit systems are online inside the detention workshop. The enemy is locking down the perimeter to keep you grounded. Your primary objective is to blast through the steel workshop door—marked with the red pulsing target icon—and fight your way clear. Eliminating the yard guards and enemy servers nearby will weaken their response network.',
    outro: 'You are clear of the compound, Sir. However, intelligence shows our missing weapons are already being distributed across the city.'
  },
  arsenal: {
    headline: 'STOLEN WEAPONS CACHES (7)',
    why: 'Syndicate forces are arming street militias across the district with stolen Stark hardware.',
    how: 'Follow the red target marker to each outdoor weapons cache and destroy all seven crates with repulsor blasts or missiles.',
    intro: 'Sir, we have tracked seven stolen Stark weapons caches across the city block. The Syndicate intends to arm an entire strike force before dawn. Your primary objective is to locate and destroy all seven weapons caches marked in red on your minimap. Watch for enemy tanks and rooftop defenses guarding the crates.',
    outro: 'All seven caches are neutralized, Sir. The stolen blueprints point straight toward a network of Syndicate weapons factories.'
  },
  factories: {
    headline: 'SYNDICATE WEAPONS FACTORIES (4)',
    why: 'These four industrial facilities are mass-producing heavy weapons around the clock.',
    how: 'Destroy each factory’s perimeter AA turret and armored unit FIRST, then demolish the main industrial facility with heavy firepower.',
    intro: 'Sir, four Syndicate factories are operating at full capacity in the industrial district. They are using automated manufacturing to supply the entire invasion force. Your primary objective is to demolish all four factories marked with red target icons. Clear each perimeter defense first so the enemy does not retaliate against the civilian worker transports.',
    outro: 'Syndicate manufacturing is crippled, Sir. Next, we move on their heavily fortified command stronghold.'
  },
  compound: {
    headline: 'MISSILE LAUNCH SILOS & REACTOR',
    why: 'If any launch silo reaches zero, a long-range warhead will devastate civilian sectors.',
    how: 'Destroy the 3 launch silos before liftoff, clear the 10 rooftop/exterior perimeter defenses, defeat the giant champions, then destroy the exposed Weapons Reactor.',
    intro: 'Sir, critical alert at the eastern stronghold. The Syndicate is preparing three long-range missiles aimed at civilian sectors. Your primary objective is to destroy all three launch silos and the Mansion Weapons Reactor—marked with the red objective symbol. Clear the ten perimeter defenses placed on surrounding rooftops and open plazas to shut down their fire support before the countdown expires.',
    outro: 'The launch silos and reactor core are gone, Sir. The Syndicate leadership is retreating to an airborne assault force.'
  },
  'flying-fortress': {
    headline: 'AIRBORNE FORTRESS & DRAGONS',
    why: 'If the airborne assault reaches the city center, civilian districts will suffer catastrophic bombardment.',
    how: 'Engage the giant airborne dragons and airfield monsters with sustained aerial repulsor fire before they reach the perimeter.',
    intro: 'Sir, massive hostile aircraft and winged beasts are approaching from the airfield corridor. They intend to level the downtown sector. Your primary objective is to intercept and destroy the dragons and airfield monsters marked in red. Stay airborne, match their altitude, and use boost turns to dodge their fire breath.',
    outro: 'Air superiority is restored, Sir. Satellite scans now show siege weapons mobilizing in the northern district.'
  },
  'arctic-battle': {
    headline: 'SIEGE WEAPON & AA DEFENSES',
    why: 'The Tatyana Siege Weapon is charging to obliterate the Boreal Nuclear Plant.',
    how: 'Neutralize the 10 outdoor/rooftop AA defenses to strip support fire, protect the nuclear plant, and destroy the siege threat.',
    intro: 'Sir, a massive siege weapon has locked onto the Boreal Nuclear Plant. If it fires, the fallout will cripple the entire region. Your primary objective is to destroy the ten AA defenses and disable the siege weapon before the plant falls. Keep an eye on the plant integrity warning—I will alert you if it takes critical damage.',
    outro: 'The nuclear plant is secure, Sir. Now an allied naval vessel is under ambush at the harbor.'
  },
  'lost-destroyer': {
    headline: 'ENERGY-FIELD JAMMER GENERATORS (4)',
    why: 'The four jammers power an energy shield pinning down the Allied Destroyer under heavy enemy fire.',
    how: 'Follow the red target markers around the harbor, destroy all 4 jammer generators, and intercept incoming threats attacking the ship.',
    intro: 'Sir, an allied destroyer is trapped in the harbor channel by four hostile energy-field jammers. Enemy forces are using the shield to trap the crew while shelling the hull. Your primary objective is to locate and destroy all four jammer generators marked in red. Protect the destroyer—if its hull fails, the mission is lost.',
    outro: 'The destroyer is safe and pulling out of the channel, Sir. Enemy units are now pivoting directly toward downtown.'
  },
  'on-defense': {
    headline: 'INVADING GIANTS & ICE DRAGON',
    why: 'The invaders are smashing the downtown power grid to plunge the city into darkness.',
    how: 'Intercept the giant monsters and aerial Ice Dragon immediately, focusing fire on any enemy targeting the grid pylons.',
    intro: 'Sir, multiple giant monsters and an Ice Dragon are tearing through downtown. Their goal is to collapse the city power grid. Your primary objective is to eliminate the invading giants and the Ice Dragon marked with red target icons before more than two power grid relays go down. Use buildings for cover from incoming projectiles.',
    outro: 'Downtown power is holding, Sir. However, intelligence reports a hostile rig holding hostages offshore.'
  },
  'reactor-siege': {
    headline: 'HOSTAGE LOCKDOWN GENERATOR',
    why: 'The lockdown generator seals the offshore reactor bay and arms the detonation fail-safe.',
    how: 'Target the glowing red Lockdown Generator first to unlock the siege zone, then clear the heavy guards without destroying the reactor.',
    intro: 'Sir, hostile forces have seized the offshore reactor and activated a lockdown generator. If the reactor detonates, the shockwave will reach the coastline. Your primary objective is to destroy the hostage lockdown generator marked in red while keeping the main reactor structure intact.',
    outro: 'The lockdown is broken and the reactor is stable, Sir. A massive island cannon has just powered up in response.'
  },
  'island-attack': {
    headline: 'ISLAND POWER COUPLINGS (4)',
    why: 'The four couplings feed the Island Giant Cannon aimed directly at the mainland city.',
    how: 'Fly to each red target marker, shatter all 4 power couplings before the cannon completes its charge, then clear defending forces.',
    intro: 'Sir, a colossal weapon on the coastal sector is charging for a strike against the mainland. Four outer power couplings are keeping the barrel online. Your primary objective is to destroy all four power couplings marked in red before the firing sequence completes. Eliminate any defending aerial units that try to flank you.',
    outro: 'The giant cannon is permanently offline, Sir. Only the orbital tether network remains standing between us and Doom.'
  },
  'space-tether': {
    headline: 'ENERGY COLLECTORS & TETHER COUPLINGS',
    why: 'The orbital tether is harvesting massive energy to arm Victor Von Doom’s final citadel.',
    how: 'Stage 1: Destroy the 4 outer Energy Collectors. Stage 2: Demolish the 4 Control Centers. Stage 3: Ascend the spire and sever all 5 glowing Couplings before countdown.',
    intro: 'Sir, the orbital tether is drawing catastrophic energy right above midtown. Your primary objective unfolds in three stages: destroy the four outer Energy Collectors marked in red, demolish the unlocked Control Centers, and then climb the central spire to sever all five glowing couplings before the timer hits zero.',
    outro: 'The orbital tether is severed, Sir. Doom’s power supply is completely cut off—time to finish this.'
  },
  showdown: {
    headline: 'VICTOR VON DOOM & ARMORED LEGION',
    why: 'Victor Von Doom is personally leading a giant monster army to claim the city.',
    how: 'Thin out Doom’s giant escorts while staying mobile behind buildings, then unleash full Unibeam and missile barrages against Doom.',
    intro: 'Sir, final threat confirmation: Victor Von Doom has entered the city at the head of a giant monster army. Your primary objective is to defeat Doom and his armored heavy forces marked in red. Use the skyline for cover against his energy blasts and strike hard when he drops his guard.',
    outro: 'Victor Von Doom is defeated, Sir. The city owes you everything—but deep-space sensors just spiked with a new Ultron signal.'
  },
  age_of_ultron: {
    headline: 'ULTRON & CHITAURI INVASION',
    why: 'Chitauri forces and Ultron sentries are attempting to overwhelm Manhattan through synchronized waves.',
    how: 'Follow the red primary marker through each stage, destroy enemy command nodes, and defeat the invading giants and aerial squadrons.',
    intro: 'Sir, Manhattan is under full-scale invasion. Chitauri raiders and giant bio-mechanical beasts are swarming the avenues. Your primary objective is to repel Stage 1 invaders and neutralize the command threats marked in red. Your allied Avengers will assist on the ground while you control the skies.',
    outro: 'The Manhattan breach is sealed, Sir. However, an even larger rogue AI has just hijacked global defense networks.'
  },
  war_of_destruction: {
    headline: 'ARES ROGUE AI & OMEGA PRIME',
    why: 'ARES has taken control of an army of giant war machines to exterminate humanity.',
    how: 'Destroy the robotic attack squad and aerial Iron Drones, dismantle the factory generators and command centers, then defeat OMEGA PRIME.',
    intro: 'Sir, ARES has gone completely rogue and deployed giant robotic war machines across the city. Your primary objective is to eliminate the Phase 1 robotic attack squad and flying Iron Drones marked in red, then track ARES back to its hidden factory and shut down OMEGA PRIME for good.',
    outro: 'OMEGA PRIME is destroyed and ARES is offline, Sir. Humanity is safe—at least until that encrypted signal reaches deep space.'
  },
  cage_match: {
    headline: 'AIRBORNE HELICARRIER ASSAULT',
    why: 'Hostile aircraft, dropships, and an experimental combat mech are seizing an airborne carrier over the Pacific Ocean.',
    how: 'Fly forward to the command deck, intercept enemy aircraft formations, destroy the breach dropship and robots, disable all 3 sabotage devices beneath the carrier, then defeat OVERLORD MK-X.',
    intro: 'Sir, we are receiving an emergency signal from an unidentified airborne aircraft carrier over the Pacific Ocean. Multiple hostile aircraft are closing in and the carrier is losing altitude. Get to the command deck and secure the skies.',
    outro: 'Helicarrier stabilization confirmed, Sir. Next time, let us try staying out of flying aircraft carriers.'
  }
})
