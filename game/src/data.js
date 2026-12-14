// Ember Banner — all content as declarative tables.
// Terrain chars in mission maps:
//   . plain   - road   F forest   H hill   ~ water   = bridge
//   # wall    T fort   V village  B banner (seize point)  S shrine

export const TERRAIN = {
  '.': { name: 'Plain',   cost: 1, def: 0, avoid: 0,  desc: 'Open ground.' },
  '-': { name: 'Road',    cost: 1, def: 0, avoid: 0,  desc: 'A worn road. Fast going.' },
  'F': { name: 'Forest',  cost: 2, def: 1, avoid: 20, desc: '+1 Def, +20 Avoid. Costs 2 to enter.' },
  'H': { name: 'Hill',    cost: 2, def: 1, avoid: 10, atk: 1, desc: '+1 Def, +10 Avoid, +1 Atk. Costs 2 to enter.' },
  '~': { name: 'River',   cost: 99, def: 0, avoid: 0, desc: 'Impassable. Find a bridge.' },
  '=': { name: 'Bridge',  cost: 1, def: 0, avoid: 0,  desc: 'A narrow bridge over the river.' },
  '#': { name: 'Wall',    cost: 99, def: 0, avoid: 0, desc: 'Impassable stone.' },
  'T': { name: 'Fort',    cost: 1, def: 2, avoid: 15, heal: 4, desc: '+2 Def, +15 Avoid. Restores 4 HP each turn.' },
  'V': { name: 'Village', cost: 1, def: 1, avoid: 10, heal: 4, desc: '+1 Def, +10 Avoid. Restores 4 HP each turn.' },
  'B': { name: 'Banner',  cost: 1, def: 1, avoid: 10, desc: 'The enemy banner. Seize it to win.' },
  'S': { name: 'Shrine',  cost: 1, def: 1, avoid: 10, heal: 4, desc: 'An ember shrine. Restores 4 HP each turn.' },
};

// Six hero classes, six enemy classes. range is [min, max] in Manhattan tiles.
export const CLASSES = {
  knight: { name: 'Knight', glyph: 'K', hp: 30, atk: 11, def: 7, move: 4, range: [1, 1], hit: 90, crit: 5,
    weapon: 'Oathblade', ability: 'shieldwall',
    blurb: 'Armoured anchor of the line. Barely feels arrows.' },
  archer: { name: 'Archer', glyph: 'A', hp: 21, atk: 10, def: 3, move: 5, range: [2, 3], hit: 92, crit: 15,
    weapon: 'Yew Longbow', ability: 'volley',
    blurb: 'Strikes from three tiles away, but cannot answer up close.' },
  mage:   { name: 'Mage', glyph: 'M', hp: 19, atk: 13, def: 2, move: 4, range: [1, 2], hit: 88, crit: 10, magic: true,
    weapon: 'Ember Tome', ability: 'fireball',
    blurb: 'Magic ignores half of armour. Fragile — keep her screened.' },
  cleric: { name: 'Cleric', glyph: 'C', hp: 22, atk: 8, def: 4, move: 4, range: [1, 2], hit: 90, crit: 5, magic: true, healer: true,
    weapon: 'Dawn Staff', ability: 'radiance',
    blurb: 'Mends allies from two tiles away; her light also burns.' },
  rider:  { name: 'Lancer', glyph: 'L', hp: 26, atk: 11, def: 5, move: 7, range: [1, 1], hit: 90, crit: 10,
    weapon: 'Ash Lance', ability: 'charge',
    blurb: 'Seven tiles of reach. First into the fray, first out.' },
  rogue:  { name: 'Rogue', glyph: 'R', hp: 22, atk: 10, def: 3, move: 6, range: [1, 1], hit: 95, crit: 30,
    weapon: 'Twin Fangs', ability: 'venom',
    blurb: 'Fast, slippery, and crits nearly one blow in three.' },
  // Enemies
  raider:   { name: 'Raider', glyph: 'r', hp: 24, atk: 9, def: 4, move: 5, range: [1, 1], hit: 88, crit: 8, weapon: 'Notched Axe' },
  crossbow: { name: 'Crossbow', glyph: 'x', hp: 19, atk: 9, def: 3, move: 4, range: [2, 3], hit: 90, crit: 10, weapon: 'Crossbow' },
  cultist:  { name: 'Cultist', glyph: 'c', hp: 18, atk: 11, def: 2, move: 4, range: [1, 2], hit: 86, crit: 8, magic: true, weapon: 'Cinder Hex' },
  brute:    { name: 'Brute', glyph: 'b', hp: 38, atk: 12, def: 6, move: 4, range: [1, 1], hit: 82, crit: 5, weapon: 'Maul' },
  wraith:   { name: 'Wraith', glyph: 'w', hp: 20, atk: 11, def: 3, move: 6, range: [1, 1], hit: 92, crit: 20, weapon: 'Grave Chill' },
  warlord:  { name: 'Warlord', glyph: 'W', hp: 46, atk: 13, def: 8, move: 5, range: [1, 2], hit: 90, crit: 12, weapon: 'Bannerbreaker', boss: true },
};

export const ABILITIES = {
  shieldwall: { name: 'Shield Wall', cd: 3, target: 'self',
    desc: 'Rowan and adjacent allies gain +4 Def until your next turn.' },
  volley: { name: 'Rain of Arrows', cd: 3, target: 'enemy', range: [2, 4],
    desc: 'A plunging shot at range 2–4. +3 damage, cannot be countered.' },
  fireball: { name: 'Fireball', cd: 3, target: 'tile', range: [1, 3],
    desc: 'Blasts a tile and its neighbours for magic damage. Cannot be countered.' },
  radiance: { name: 'Radiance', cd: 3, target: 'self',
    desc: 'Heal Rowan—no: heal Elia and every adjacent ally for 10 HP.' },
  charge: { name: 'Ember Charge', cd: 3, target: 'enemy', range: [1, 1],
    desc: 'A couched-lance strike: +5 damage, cannot be countered.' },
  venom: { name: 'Venom Fangs', cd: 3, target: 'enemy', range: [1, 1],
    desc: 'Strike and poison: the victim loses 4 HP at the start of its turns (3 turns).' },
};
// Fix the radiance copy generically (hero names live in ROSTER, not here).
ABILITIES.radiance.desc = 'Heal the cleric and every adjacent ally for 10 HP.';
ABILITIES.shieldwall.desc = 'The knight and adjacent allies gain +4 Def until your next turn.';

export const ROSTER = [
  { id: 'rowan', name: 'Rowan', cls: 'knight', title: 'Banner-Knight of the Ember Court' },
  { id: 'mira',  name: 'Mira',  cls: 'archer', title: 'Warden of the Ashwood' },
  { id: 'soren', name: 'Soren', cls: 'mage',   title: 'Last Embermage' },
  { id: 'elia',  name: 'Elia',  cls: 'cleric', title: 'Sister of the Dawn' },
  { id: 'kael',  name: 'Kael',  cls: 'rider',  title: 'Lancer of the Long Road' },
  { id: 'nyx',   name: 'Nyx',   cls: 'rogue',  title: 'Knife in the Smoke' },
];

export const DIFFICULTIES = {
  story:    { name: 'Story',    enemyHp: -3, enemyAtk: -1, desc: 'A gentler war. Learn the ropes.' },
  standard: { name: 'Standard', enemyHp: 0,  enemyAtk: 0,  desc: 'The war as it was fought.' },
  ashen:    { name: 'Ashen',    enemyHp: 2,  enemyAtk: 1,  desc: 'For tacticians who count every tile.' },
};

// deploy: hero start tiles (roster order, first N healthy heroes deploy).
// enemies: [class, x, y, optional name]. objective: rout | boss | seize.
export const MISSIONS = [
  {
    id: 'm1', name: 'Smoke over Millbrook', place: 'Millbrook Ford',
    objective: 'rout', objectiveText: 'Rout the raiders — defeat every enemy.',
    intro: 'Raiders torched the mill at dawn and are looting the ford. Rowan plants the Ember Banner on the near bank: nobody crosses while it stands.',
    outro: 'The ford is quiet again. A captured raider spits one word before he runs: “Vharok.” The warlord is real, and he is marching south.',
    map: [
      '....FF......',
      '..V....~~.F.',
      '....F..~~...',
      '.H.....==.F.',
      '......F.~~..',
      '..F.....~~H.',
      '....T...~~..',
      '.F......~~.V',
      '....FF......',
    ],
    deploy: [[1, 4], [0, 3], [0, 5], [1, 6]],
    enemies: [
      ['raider', 9, 3], ['raider', 10, 5], ['crossbow', 11, 4],
      ['raider', 10, 6], ['cultist', 11, 2],
    ],
  },
  {
    id: 'm2', name: 'The Banner on the Hill', place: 'Cinderhill',
    objective: 'seize', objectiveText: 'Seize the banner (B) on the hill — or rout the guard.',
    intro: 'Vharok’s vanguard seized Cinderhill and raised his black banner over the shrine. Take it down. Forests and the fort will cover your climb; the crossbows will not forgive open ground.',
    outro: 'The black banner burns. From the hill you can see cook-fires stretching to the horizon — an army, not a raiding party. The villages must be warned.',
    map: [
      '....FF..H...',
      '.F......HHB.',
      '...F..H..#..',
      '..T...FF....',
      '.....F...F..',
      '.F....HH....',
      '...V......F.',
      '..F...F..T..',
      '....FF......',
    ],
    deploy: [[0, 7], [1, 8], [0, 5], [1, 6], [2, 8]],
    enemies: [
      ['raider', 8, 2], ['crossbow', 10, 0], ['raider', 9, 4],
      ['cultist', 11, 3], ['crossbow', 7, 5], ['raider', 10, 6],
    ],
  },
  {
    id: 'm3', name: 'Captain of the Ashen Company', place: 'Greymarket Ruins',
    objective: 'boss', objectiveText: 'Defeat Captain Marrow, the Ashen Company’s commander.',
    intro: 'Greymarket is a ruin of stalls and ash. Captain Marrow holds the market cross with wraiths at his back. Break him and the Company scatters.',
    outro: 'Marrow’s company melts into the smoke. In his strongbox: orders sealed with Vharok’s mark — the Ember Court itself is the final target.',
    map: [
      '.F...##...F.',
      '....F....V..',
      '..##....##..',
      '.F..T..T..F.',
      '....F..F....',
      '..H......H..',
      '.V...SS...F.',
      '....F..F....',
      '..F......F..',
    ],
    deploy: [[5, 8], [4, 8], [6, 8], [5, 7], [3, 8], [7, 8]],
    enemies: [
      ['brute', 5, 3, 'Captain Marrow'], ['wraith', 4, 2], ['wraith', 6, 2],
      ['crossbow', 2, 3], ['crossbow', 8, 3], ['cultist', 5, 1],
      ['raider', 3, 5], ['raider', 7, 5],
    ],
    bossName: 'Captain Marrow',
  },
  {
    id: 'm4', name: 'Ambush at the Long Bridge', place: 'The Long Bridge',
    objective: 'rout', objectiveText: 'Survive the ambush — rout every attacker.',
    intro: 'Halfway across the Long Bridge the mist stands up and draws steel. Wraiths on both banks, crossbows in the towers. Hold the bridge, or the army crosses behind you.',
    outro: 'The mist thins. The bridge holds — barely. Beyond it, the Ember Court’s towers are already lit with warning fires. One battle remains.',
    map: [
      'FF..~~..FF..',
      '.T..~~..T.F.',
      '....~~......',
      'F...==...F..',
      '....==......',
      '..F.==..F...',
      '....~~......',
      '.V..~~...V..',
      'FF..~~..FF..',
    ],
    deploy: [[4, 4], [5, 3], [4, 5], [5, 5], [3, 4], [6, 4]],
    enemies: [
      ['wraith', 2, 3], ['wraith', 9, 4], ['crossbow', 1, 1],
      ['crossbow', 8, 1], ['raider', 2, 6], ['raider', 10, 6],
      ['cultist', 10, 3], ['brute', 10, 5],
    ],
  },
  {
    id: 'm5', name: 'The Ember Banner', place: 'Court of Embers',
    objective: 'boss', objectiveText: 'Defeat Warlord Vharok and save the Ember Court.',
    intro: 'Vharok stands before the throne with the Bannerbreaker in his hands. Everything — the ford, the hill, the bridge — was for this. Plant the Ember Banner. End the war.',
    outro: 'The Bannerbreaker falls. Dawn comes up over a court that still stands, and six names are sung in the hall that night. The Ember Banner flies — and it is yours.',
    map: [
      '.F..#....#F.',
      '....#..T.#..',
      '..F...FF....',
      '.H...F...H..',
      '....T..T....',
      '..F......F..',
      '.V...SS...V.',
      '....F..F....',
      '..F......F..',
    ],
    deploy: [[5, 8], [4, 8], [6, 8], [5, 7], [3, 8], [7, 8]],
    enemies: [
      ['warlord', 5, 2, 'Warlord Vharok'], ['brute', 4, 3], ['brute', 6, 3],
      ['cultist', 3, 1], ['cultist', 7, 1], ['crossbow', 1, 4],
      ['crossbow', 9, 4], ['wraith', 2, 6], ['wraith', 8, 6],
    ],
    bossName: 'Warlord Vharok',
  },
];
