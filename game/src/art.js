// Ember Banner — every figure is a small hand-drawn inline SVG silhouette.
// Player heroes wear ember orange; enemies wear ash violet. A class reads at
// a glance by its weapon: sword+shield, bow, tome, staff, lance, daggers.

const PALETTES = {
  player: { body: '#e8763a', trim: '#ffd9a0', dark: '#7a3410', skin: '#f2c49b' },
  enemy:  { body: '#5d4a7a', trim: '#b8a6d9', dark: '#2c2140', skin: '#c9b8a8' },
  boss:   { body: '#8e2434', trim: '#ffb3a0', dark: '#40101a', skin: '#e8b898' },
};

const WEAPONS = {
  knight: (p) => `<path d="M30 14 L38 6 L40 8 L33 17 Z" fill="#dfe6ee"/><path d="M6 20 Q12 16 17 20 L16 32 Q11 36 7 32 Z" fill="${p.trim}" stroke="${p.dark}" stroke-width="1.5"/>`,
  archer: (p) => `<path d="M32 6 Q42 22 32 38" fill="none" stroke="#8a5a2b" stroke-width="2.5"/><line x1="32" y1="6" x2="32" y2="38" stroke="#e8e0cc" stroke-width="1"/><line x1="20" y1="22" x2="36" y2="22" stroke="#dfe6ee" stroke-width="1.6"/>`,
  mage:   (p) => `<rect x="28" y="18" width="11" height="14" rx="1.5" fill="${p.dark}"/><rect x="30" y="20" width="7" height="10" fill="#ffdf9e"/><circle cx="33.5" cy="25" r="2.4" fill="#ff9a3d"/>`,
  cleric: (p) => `<line x1="34" y1="8" x2="31" y2="38" stroke="#8a5a2b" stroke-width="2.4"/><circle cx="34.5" cy="8" r="4" fill="#ffe9a8" stroke="#e8a33d" stroke-width="1.4"/>`,
  rider:  (p) => `<line x1="14" y1="36" x2="38" y2="6" stroke="#c8a165" stroke-width="2.4"/><path d="M38 6 L33 7 L36 12 Z" fill="#dfe6ee"/><path d="M30 14 L36 18 L31 20 Z" fill="${p.body}"/>`,
  rogue:  (p) => `<path d="M6 30 L15 20 L17 22 L10 33 Z" fill="#dfe6ee"/><path d="M38 30 L29 20 L27 22 L34 33 Z" fill="#dfe6ee"/>`,
  raider: (p) => `<path d="M30 8 Q40 12 38 22 L31 20 Q33 14 30 8Z" fill="#cfd6de"/><line x1="31" y1="18" x2="28" y2="34" stroke="#8a5a2b" stroke-width="2.4"/>`,
  crossbow: (p) => `<path d="M24 16 Q36 12 40 20 M24 28 Q36 32 40 24" fill="none" stroke="#8a5a2b" stroke-width="2.2"/><rect x="22" y="20" width="15" height="4" fill="#6b4423"/>`,
  cultist: (p) => `<circle cx="34" cy="16" r="5" fill="#ff7a3d" opacity="0.9"/><circle cx="34" cy="16" r="2.2" fill="#ffd9a0"/>`,
  brute:  (p) => `<line x1="28" y1="34" x2="36" y2="14" stroke="#8a5a2b" stroke-width="3"/><rect x="31" y="5" width="10" height="10" rx="2" fill="#9aa4ae"/>`,
  wraith: (p) => `<path d="M8 34 Q4 22 10 14 M36 34 Q40 22 34 14" fill="none" stroke="${p.trim}" stroke-width="2" opacity="0.8"/>`,
  warlord: (p) => `<path d="M28 36 L38 8 L41 10 L33 38 Z" fill="#dfe6ee"/><path d="M14 6 L18 2 L22 6 L20 10 L16 10 Z" fill="#f2c14e"/>`,
};

export function unitSvg(cls, side, boss = false) {
  const p = boss ? PALETTES.boss : PALETTES[side];
  const weapon = (WEAPONS[cls] || WEAPONS.raider)(p);
  const hood = (cls === 'mage' || cls === 'cultist' || cls === 'wraith' || cls === 'rogue')
    ? `<path d="M14 16 Q22 4 30 16 L28 20 Q22 13 16 20 Z" fill="${p.dark}"/>`
    : `<path d="M15 13 Q22 7 29 13 L29 16 L15 16 Z" fill="${p.dark}"/>`;
  const cloak = cls === 'wraith'
    ? `<path d="M13 20 Q22 15 31 20 L33 40 L28 36 L23 41 L18 36 L12 40 Z" fill="${p.body}" opacity="0.92"/>`
    : `<path d="M14 19 Q22 15 30 19 L32 39 L12 39 Z" fill="${p.body}"/><path d="M14 19 Q22 15 30 19 L30 24 Q22 20 14 24 Z" fill="${p.trim}"/>`;
  return `<svg viewBox="0 0 44 44" class="unit-art" aria-hidden="true">
    ${cloak}
    <circle cx="22" cy="14" r="6" fill="${p.skin}"/>
    ${hood}
    <circle cx="19.8" cy="14.5" r="1" fill="#26201c"/><circle cx="24.2" cy="14.5" r="1" fill="#26201c"/>
    ${weapon}
  </svg>`;
}

export function bannerSvg(big = false) {
  return `<svg viewBox="0 0 120 160" class="${big ? 'banner-big' : 'banner-art'}" aria-hidden="true">
    <rect x="56" y="4" width="5" height="152" rx="2" fill="#6b4423"/>
    <circle cx="58.5" cy="5" r="5" fill="#f2c14e"/>
    <path d="M61 12 L112 22 L100 44 L112 66 L61 76 Z" fill="#c33d21"/>
    <path d="M61 12 L112 22 L100 44 L112 66 L61 76 Z" fill="none" stroke="#7a1f0e" stroke-width="2"/>
    <path d="M84 26 Q94 38 86 52 Q80 60 74 52 Q68 42 76 32 Q74 44 80 44 Q78 34 84 26Z" fill="#ffd9a0"/>
    <path d="M82 40 Q88 46 84 54 Q78 56 78 48 Q79 42 82 40Z" fill="#ff9a3d"/>
  </svg>`;
}

export const TERRAIN_DECOR = {
  'F': '<span class="decor trees">♣♣</span>',
  'H': '<span class="decor hill">▲</span>',
  '~': '<span class="decor wave">≈≈</span>',
  'T': '<span class="decor fort">♜</span>',
  'V': '<span class="decor village">⌂</span>',
  'B': '<span class="decor flag">⚑</span>',
  'S': '<span class="decor shrine">✦</span>',
  '#': '<span class="decor wall">▦</span>',
  '=': '<span class="decor bridge">≡</span>',
};
