// Six playable Avengers for Mission 13: AGE OF ULTRON.
// Each character has genuinely distinct movement, primary/secondary attacks, tactical powers, and ultimates.
export const AVENGERS_ROSTER = [
  {
    id: 'ironman',
    name: 'Iron Man',
    alias: 'Tony Stark',
    modelKey: null, // Uses live player Mark 85 / equipped Iron Man armor!
    accent: '#4ae6ff',
    hex: 0x4ae6ff,
    canFly: true,
    flightSource: 'Thruster',
    canLeap: false,
    maxHp: 120,
    runSpeed: 9.5,
    sprintSpeed: 16,
    jumpPower: 14,
    combatStyle: 'Aerial Artillery & High-Speed Flight',
    powers: 'Flight & Hovering · Repulsor Blasts · Shoulder Missiles · Lock-On Targeting',
    specialAttack: 'Unibeam Ultimate — High-output arc reactor laser beam',
    abilities: [
      { key: 'LMB', name: 'Repulsor', desc: 'Rapid palm plasma blasts' },
      { key: 'RMB', name: 'Twin Beam', desc: 'Sustained targeting beams' },
      { key: '1 / Q', name: 'Missiles', desc: 'Homing micro-missile salvo', cd: 4.5 },
      { key: '2 / E', name: 'Repulsor Nova', desc: '360° concussive blast', cd: 5.5 },
      { key: '3 / X', name: 'Unibeam', desc: 'Devastating chest laser ultimate', cd: 12.0 }
    ]
  },
  {
    id: 'thor',
    name: 'Thor',
    alias: 'God of Thunder',
    modelKey: 'thor',
    accent: '#63d8ff',
    hex: 0x63d8ff,
    canFly: true,
    flightSource: 'Mjolnir',
    canLeap: true,
    maxHp: 155,
    runSpeed: 8.8,
    sprintSpeed: 15,
    jumpPower: 16,
    combatStyle: 'Asgardian Bruiser & Aerial Stormcaller',
    powers: 'Mjolnir Combat · Hammer Throw & Return · Aerial Flight · Lightning Bolts',
    specialAttack: 'Lightning Storm Ultimate — Massive sky-to-ground thunder barrage',
    abilities: [
      { key: 'LMB', name: 'Mjolnir Strike', desc: 'Heavy hammer melee & shock arc' },
      { key: 'RMB', name: 'Hammer Throw', desc: 'Throw Mjolnir & summon it back', cd: 1.6 },
      { key: '1 / Q', name: 'Sky Lightning', desc: 'Targeted thunderbolt strike', cd: 4.0 },
      { key: '2 / E', name: 'Thunder Slam', desc: 'Crushing lightning ground slam', cd: 6.0 },
      { key: '3 / X', name: 'Storm Ultimate', desc: 'Multi-bolt Asgardian lightning storm', cd: 13.0 }
    ]
  },
  {
    id: 'cap',
    name: 'Captain America',
    alias: 'Steve Rogers',
    modelKey: 'cap',
    accent: '#4a9eff',
    hex: 0x4a9eff,
    canFly: true,
    flightSource: 'Mjolnir',
    canLeap: true,
    maxHp: 135,
    runSpeed: 11.2,
    sprintSpeed: 18.5,
    jumpPower: 15,
    combatStyle: 'Shield + Mjolnir Dual-Wield & Tactical Aerial Assault',
    powers: 'Vibranium Shield · Mjolnir Flight & Throw · Ricochet · Shield Bash · Lightning Slam',
    specialAttack: 'Vibranium Shockwave Ultimate — Kinetic shield slam & multi-bounce throw',
    abilities: [
      { key: 'LMB', name: 'Shield Bash', desc: 'Fast martial arts & shield combo' },
      { key: 'RMB', name: 'Ricochet Throw', desc: 'Shield bounces up to 4 enemies & returns', cd: 1.8 },
      { key: '1 / Q', name: 'Vibranium Guard', desc: 'Reflects fire & kinetic shockwave', cd: 4.5 },
      { key: '2 / E', name: 'Charging Bash', desc: 'High-speed forward shield ram', cd: 5.0 },
      { key: '3 / X', name: 'Avenger Volley', desc: 'Super-charged 6-target shield ultimate', cd: 11.5 }
    ]
  },
  {
    id: 'hulk',
    name: 'Hulk',
    alias: 'Bruce Banner',
    modelKey: 'hulk',
    accent: '#4eff6e',
    hex: 0x4eff6e,
    canFly: false,
    flightSource: 'None',
    canLeap: true,
    maxHp: 210,
    runSpeed: 10.2,
    sprintSpeed: 19.5,
    jumpPower: 28, // Massive gamma super-leap!
    combatStyle: 'Unstoppable Juggernaut & Area Destruction',
    powers: 'Gamma Super-Leap · Heavy Melee · Grab & Throw · Ground Smash · Rage Mode',
    specialAttack: 'Massive Gamma Slam Ultimate — Seismic shockwave shattering nearby foes',
    abilities: [
      { key: 'LMB', name: 'Gamma Smash', desc: 'Crushing heavy fists & knockback' },
      { key: 'RMB', name: 'Grab & Hurl', desc: 'Hurl seismic boulder / enemy shockwave', cd: 2.2 },
      { key: '1 / Q', name: 'Thunder Clap', desc: 'Cone sonic shockwave blast', cd: 4.8 },
      { key: '2 / E', name: 'Rage Mode', desc: '+50% damage, speed & gamma aura (8s)', cd: 10.0 },
      { key: '3 / X', name: 'Worldbreaker', desc: 'Massive ground slam ultimate', cd: 13.5 }
    ]
  },
  {
    id: 'widow',
    name: 'Black Widow',
    alias: 'Natasha Romanoff',
    modelKey: 'widow',
    accent: '#ff4f5e',
    hex: 0xff4f5e,
    canFly: false,
    flightSource: 'None',
    canLeap: false,
    maxHp: 110,
    runSpeed: 12.0,
    sprintSpeed: 20.5,
    jumpPower: 14,
    combatStyle: 'Acrobatic Assassin & Electro-Tactical Ops',
    powers: 'Dual Pistols · Widow\'s Bite Shock · Acrobatic Dodge · Stealth Takedown',
    specialAttack: 'Widow\'s Bite Overcharge Ultimate — High-voltage chain stun barrage',
    abilities: [
      { key: 'LMB', name: 'Dual Pistols', desc: 'Rapid twin precision shots' },
      { key: 'RMB', name: 'Widow\'s Bite', desc: 'Electric shock stun darts', cd: 1.5 },
      { key: '1 / Q', name: 'Stealth Dash', desc: 'Cloaked ambush takedown strike', cd: 5.0 },
      { key: '2 / E', name: 'Acrobatic Flip', desc: 'Evade & drop electric mines', cd: 4.2 },
      { key: '3 / X', name: 'EMP Barrage', desc: 'Overcharged chain-lightning ultimate', cd: 11.0 }
    ]
  },
  {
    id: 'hawkeye',
    name: 'Hawkeye',
    alias: 'Clint Barton',
    modelKey: 'hawkeye',
    accent: '#b47aff',
    hex: 0xb47aff,
    canFly: false,
    flightSource: 'None',
    canLeap: false,
    maxHp: 115,
    runSpeed: 10.8,
    sprintSpeed: 17.5,
    jumpPower: 14,
    combatStyle: 'Master Marksman & Trick-Arrow Specialist',
    powers: 'Precision Bow · Explosive Arrows · Electric Arrows · Multi-Target Lock',
    specialAttack: 'Rain of Trick Arrows Ultimate — Explosive & shock barrage across battlefield',
    abilities: [
      { key: 'LMB', name: 'Precision Bow', desc: 'High-velocity rapid bow shots' },
      { key: 'RMB', name: 'Explosive Arrow', desc: 'High-impact blast warhead arrow', cd: 2.0 },
      { key: '1 / Q', name: 'Electric Arrow', desc: 'Arc-shock arrow disabling robots', cd: 3.8 },
      { key: '2 / E', name: 'Split Volley', desc: '5 homing arrows hit multiple targets', cd: 5.5 },
      { key: '3 / X', name: 'Arrow Storm', desc: 'Explosive & shock rain ultimate', cd: 12.0 }
    ]
  }
]

export function getAvengerById(id) {
  return AVENGERS_ROSTER.find(h => h.id === id) || AVENGERS_ROSTER[0]
}
