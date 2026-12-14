// Ember Banner — browser UI. All rules live in engine.js; this file renders
// state, translates clicks/keys into engine calls, and animates the events
// the engine returns.
import {
  newCampaign, startMission, reachable, targetsFrom, forecast, moveUnit,
  attack, healAlly, wait, useAbility, abilityOf, endPlayerTurn,
  startPlayerTurn, enemyAct, enemyPhaseDone, completeMission, dangerTiles,
  unitAt, byId, alive, terrainAt, key, dist, bannerTile,
  MISSIONS, CLASSES, DIFFICULTIES,
} from './engine.js';
import { unitSvg, bannerSvg, TERRAIN_DECOR } from './art.js';
import { sfx, isMuted, toggleMute } from './audio.js';

const app = document.getElementById('app');
const SAVE_KEY = 'ember-banner-save-v1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let screen = 'title';           // title | campaign | briefing | battle
let campaign = null;
let battle = null;
let chosenDiff = 'standard';
let showHelp = false;
let endSummary = null;          // lines from completeMission, shown once
let ui = freshUi();

function freshUi() {
  return {
    selected: null, inspect: null, mode: 'idle', // idle|move|menu|attack|ability|heal|forecast
    reach: null, origin: null, forecastTarget: null,
    cursor: { x: 0, y: 0 }, danger: false, busy: false,
    recorded: false, banner: null,
  };
}

function save() {
  try { if (campaign) localStorage.setItem(SAVE_KEY, JSON.stringify(campaign)); } catch { /* ignore */ }
}
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const c = JSON.parse(raw);
    return c && Array.isArray(c.heroes) ? c : null;
  } catch { return null; }
}

// ------------------------------------------------------------- ember backdrop
(function embers() {
  const canvas = document.getElementById('embers');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let w, h, parts = [];
  const resize = () => {
    w = canvas.width = innerWidth; h = canvas.height = innerHeight;
    parts = Array.from({ length: 70 }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      r: 0.8 + Math.random() * 2.2, v: 0.15 + Math.random() * 0.5,
      sway: Math.random() * Math.PI * 2,
    }));
  };
  resize(); addEventListener('resize', resize);
  (function tick(t) {
    ctx.clearRect(0, 0, w, h);
    for (const p of parts) {
      p.y -= p.v; p.sway += 0.01; p.x += Math.sin(p.sway) * 0.3;
      if (p.y < -4) { p.y = h + 4; p.x = Math.random() * w; }
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,${140 + Math.floor(60 * Math.sin(t / 900 + p.sway))},60,0.55)`;
      ctx.fill();
    }
    requestAnimationFrame(tick);
  })(0);
})();

// ------------------------------------------------------------------- helpers
const sel = () => (ui.selected ? byId(battle, ui.selected) : null);
const inspected = () => {
  const u = ui.inspect ? byId(battle, ui.inspect) : sel();
  if (u && u.alive) return u;
  return unitAt(battle, ui.cursor.x, ui.cursor.y);
};

function hpBar(u, big = false) {
  const pct = Math.max(0, Math.round((u.hp / u.maxHp) * 100));
  const cls = pct > 55 ? 'hp-good' : pct > 28 ? 'hp-mid' : 'hp-low';
  return `<div class="hpbar ${big ? 'big' : ''}"><div class="hpfill ${cls}" style="width:${pct}%"></div></div>`;
}

function unitCard(u) {
  if (!u) {
    const t = terrainAt(battle, ui.cursor.x, ui.cursor.y);
    return `<div class="card terrain-card"><h3>${t.name}</h3><p>${t.desc}</p>
      <p class="dim">Select a hero to move. Click an enemy to see its reach.
      <b>V</b> shows the whole danger zone.</p></div>`;
  }
  const c = CLASSES[u.cls];
  const ab = abilityOf(u);
  const t = terrainAt(battle, u.x, u.y);
  const status = [
    u.poison ? `<span class="pip poison">poison ${u.poison}</span>` : '',
    u.shield ? `<span class="pip shield">shield +${u.shield}</span>` : '',
    u.boss ? '<span class="pip boss">★ commander</span>' : '',
    u.acted && u.side === 'player' ? '<span class="pip done">acted</span>' : '',
  ].join('');
  return `<div class="card unit-card ${u.side}">
    <div class="uc-head">${unitSvg(u.cls, u.side, u.boss)}
      <div><h3>${esc(u.name)} <span class="dim">Lv ${u.level} ${c.name}</span></h3>
      <div class="uc-hp">${u.hp} / ${u.maxHp} HP ${hpBar(u, true)}</div></div></div>
    <div class="stat-grid">
      <span>Atk <b>${u.atk}</b></span><span>Def <b>${u.def}</b></span>
      <span>Move <b>${u.move}</b></span><span>Range <b>${u.range[0]}–${u.range[1]}</b></span>
      <span>Hit <b>${u.hit}</b></span><span>Crit <b>${u.crit}%</b></span>
    </div>
    <p class="dim">${c.weapon}${u.magic ? ' · magic (halves armour)' : ''} · on ${t.name.toLowerCase()}${t.def ? ` (+${t.def} Def)` : ''}${t.avoid ? ` (+${t.avoid} Avoid)` : ''}</p>
    ${u.side === 'player' ? `<div class="xpbar" title="Experience"><div style="width:${u.xp}%"></div></div>
      <p class="dim">XP ${u.xp}/100${ab ? ` · <b>${ab.name}</b>${u.cd ? ` (ready in ${u.cd})` : ' ready'} — ${ab.desc}` : ''}</p>`
      : `<p class="dim">${c.blurb || 'Vharok’s soldier. Expect no mercy.'}</p>`}
    ${status ? `<div class="pips">${status}</div>` : ''}
  </div>`;
}

function forecastHtml(att, def) {
  const f = forecast(battle, att, def);
  const side = (u, dmg, hit, crit, label) => `
    <div class="fc-side ${u.side}">${unitSvg(u.cls, u.side, u.boss)}
      <div class="fc-name">${esc(u.name)}</div>
      <div class="fc-hp">${u.hp}/${u.maxHp} HP</div>${hpBar(u)}
      <div class="fc-nums">${label}<br><b>${dmg}</b> dmg · <b>${hit}%</b> hit · <b>${crit}%</b> crit</div>
    </div>`;
  return `<div class="card forecast">
    <h3>Forecast</h3>
    <div class="fc-row">
      ${side(att, f.dmg, f.hit, f.crit, 'attacks')}
      <div class="fc-vs">⚔</div>
      ${side(def, f.counter?.dmg ?? '—', f.counter?.hit ?? '—', f.counter?.crit ?? '—', f.counter ? 'counters' : 'no counter')}
    </div>
    ${f.kills ? '<p class="fc-kill">A clean hit defeats ' + esc(def.name) + '.</p>' : ''}
    <div class="btn-row">
      <button class="btn primary" data-act="confirm-attack">⚔ Attack!</button>
      <button class="btn" data-act="cancel">Back</button>
    </div></div>`;
}

function actionMenuHtml(u) {
  const ab = abilityOf(u);
  const targets = targetsFrom(battle, u, u);
  const healTargets = u.healer
    ? alive(battle, 'player').filter((a) => a.uid !== u.uid && a.hp < a.maxHp && dist(u, a) >= 1 && dist(u, a) <= 2)
    : [];
  const onBanner = battle.grid[u.y][u.x] === 'B' && battle.mission.objective === 'seize';
  const hint = {
    menu: `${u.name} — choose an action.`,
    attack: 'Choose a target (red).',
    ability: ab ? `${ab.name}: choose a target (gold).` : '',
    heal: 'Choose an ally to mend (green).',
  }[ui.mode] || '';
  return `<div class="card actions"><h3>${esc(u.name)}'s turn</h3><p class="dim">${hint}</p>
    <div class="btn-col">
      <button class="btn ${ui.mode === 'attack' ? 'primary' : ''}" data-act="mode-attack" ${targets.length ? '' : 'disabled'}>
        ⚔ Attack ${targets.length ? `(${targets.length} in range)` : '(none in range)'}</button>
      ${u.healer ? `<button class="btn ${ui.mode === 'heal' ? 'primary' : ''}" data-act="mode-heal" ${healTargets.length ? '' : 'disabled'}>
        ✚ Mend ally ${healTargets.length ? `(${healTargets.length} hurt)` : '(none hurt nearby)'}</button>` : ''}
      ${ab ? `<button class="btn ${ui.mode === 'ability' ? 'primary' : ''}" data-act="mode-ability" ${u.cd ? 'disabled' : ''} title="${esc(ab.desc)}">
        ✦ ${ab.name}${u.cd ? ` (ready in ${u.cd} turns)` : ''}</button>` : ''}
      <button class="btn ${onBanner ? 'primary' : ''}" data-act="wait">${onBanner ? '⚑ Seize the banner!' : '⏳ Wait'}</button>
      ${ui.origin && (ui.origin.x !== u.x || ui.origin.y !== u.y)
        ? '<button class="btn ghost" data-act="undo">↩ Undo move</button>' : ''}
    </div></div>`;
}

// -------------------------------------------------------------------- screens
function helpHtml() {
  if (!showHelp) return '';
  return `<div class="overlay" data-act="close-help"><div class="modal" role="dialog" aria-label="How to play">
    <h2>How to play</h2>
    <div class="help-cols">
      <div><h3>The battle</h3>
        <p>Each turn, every hero may <b>move</b> (blue tiles) then take one action:
        attack, mend, use an ability, or wait. Click a hero, click a blue tile,
        then pick an action. Clicking a red enemy shows a <b>forecast</b> —
        damage, hit chance, crit chance, and whether they counter.</p>
        <p>Defenders counter if you end inside their range. Archers (range 2–3)
        cannot answer adjacent attacks — get in their face.</p>
        <h3>Terrain</h3>
        <p>♣ Forest +1 Def/+20 Avoid · ▲ Hill +1 Def/+1 Atk · ♜ Fort and ⌂ Village
        heal 4/turn · ✦ Shrine heals 4 · ≈ River and ▦ Wall block movement;
        bridges are chokepoints worth holding.</p></div>
      <div><h3>The company</h3>
        <p>Six heroes, six callings: Knight (Shield Wall), Archer (Rain of Arrows),
        Mage (Fireball), Cleric (mend + Radiance), Lancer (Ember Charge),
        Rogue (Venom Fangs). Abilities recharge over 3 turns.</p>
        <p>A fallen hero is <b>wounded</b>, not dead: they miss the next battle,
        then return. Heroes gain XP, level up, and keep it all campaign long. From turn 26 an <b>ember storm</b> burns everyone each turn, harder and harder — no camping forever.</p>
        <h3>Keys</h3>
        <p><b>Arrows/WASD</b> cursor · <b>Enter</b> confirm · <b>Tab</b> next hero ·
        <b>E</b> end turn · <b>V</b> danger zone · <b>U</b> undo move ·
        <b>Esc</b> cancel · <b>M</b> sound · <b>H</b> help</p></div>
    </div>
    <button class="btn primary" data-act="close-help">To battle</button>
  </div></div>`;
}

function renderTitle() {
  const saved = loadSave();
  app.innerHTML = `<section class="title-screen">
    <div class="title-banner">${bannerSvg(true)}</div>
    <h1>Ember <span>Banner</span></h1>
    <p class="tagline">Six heroes. Five battles. One banner that must not fall.<br>
    A turn-based tactics campaign of grids, terrain, counterattacks and last stands.</p>
    <div class="diff-row" role="radiogroup" aria-label="Difficulty">
      ${Object.entries(DIFFICULTIES).map(([id, d]) => `
        <button class="diff ${chosenDiff === id ? 'on' : ''}" data-diff="${id}" title="${d.desc}">
          <b>${d.name}</b><small>${d.desc}</small></button>`).join('')}
    </div>
    <div class="btn-row center">
      <button class="btn primary big" data-act="new">⚑ New campaign</button>
      ${saved ? `<button class="btn big" data-act="continue">Continue — battle ${Math.min(saved.missionIdx + 1, MISSIONS.length)} of ${MISSIONS.length}</button>` : ''}
      <button class="btn big" data-act="help">How to play</button>
    </div>
    <div class="title-heroes">
      ${campaignPreviewHeroes()}
    </div>
    <p class="dim small">Mouse or keyboard · sound on <b>M</b> · progress saves in your browser</p>
  </section>${helpHtml()}`;
}

function campaignPreviewHeroes() {
  const c = campaign || newCampaign();
  return c.heroes.map((h) => `<figure class="hero-chip" title="${esc(h.title)}">
    ${unitSvg(h.cls, 'player')}<figcaption><b>${h.name}</b><small>${CLASSES[h.cls].name}</small></figcaption></figure>`).join('');
}

function renderCampaign() {
  const idx = campaign.missionIdx;
  app.innerHTML = `<section class="campaign-screen">
    <header class="screen-head"><h1>The Campaign</h1>
      <p>${campaign.done
        ? 'The war is won. The Ember Banner flies over a court that still stands.'
        : `Battle ${idx + 1} of ${MISSIONS.length} · ${DIFFICULTIES[campaign.difficulty].name}`}</p></header>
    <ol class="mission-path">
      ${MISSIONS.map((m, i) => `<li class="mission-node ${i < idx ? 'done' : i === idx ? 'next' : 'locked'}">
        <div class="node-dot">${i < idx ? '✓' : i === idx ? '⚑' : i + 1}</div>
        <div class="node-body"><b>${m.name}</b><small>${m.place} · ${m.objectiveText}</small></div>
      </li>`).join('')}
    </ol>
    <h2 class="roster-head">The Company</h2>
    <div class="roster">
      ${campaign.heroes.map((h) => `<div class="roster-card ${h.wounded ? 'wounded' : ''}">
        ${unitSvg(h.cls, 'player')}
        <div><b>${h.name}</b> <span class="dim">Lv ${h.level} ${CLASSES[h.cls].name}</span>
        <small>${esc(h.title)}</small>
        <small>${h.wounded ? '🩹 Wounded — misses the next battle' : `${h.hp}/${h.maxHp} HP · Atk ${h.atk} · Def ${h.def} · ${h.kills} victories`}</small>
        ${hpBar(h)}</div></div>`).join('')}
    </div>
    <div class="btn-row center">
      ${campaign.done
        ? '<button class="btn primary big" data-act="new">⚑ Play again</button>'
        : `<button class="btn primary big" data-act="briefing">To ${MISSIONS[idx].place} →</button>`}
      <button class="btn" data-act="help">How to play</button>
      <button class="btn ghost" data-act="title">Title</button>
    </div>
  </section>${helpHtml()}`;
}

function renderBriefing() {
  const m = MISSIONS[campaign.missionIdx];
  const deploying = campaign.heroes.filter((h) => !h.wounded).slice(0, m.deploy.length);
  app.innerHTML = `<section class="briefing-screen">
    <p class="dim">Battle ${campaign.missionIdx + 1} · ${m.place}</p>
    <h1>${m.name}</h1>
    <p class="story">${m.intro}</p>
    <div class="card objective-card"><h3>Objective</h3><p>⚑ ${m.objectiveText}</p>
      <p class="dim">${m.enemies.length} enemies await. Deploying: ${deploying.map((h) => h.name).join(', ')}.
      ${campaign.heroes.some((h) => h.wounded) ? 'The wounded rest behind the lines.' : ''}</p></div>
    <div class="btn-row center">
      <button class="btn primary big" data-act="begin">⚔ Begin battle</button>
      <button class="btn" data-act="campaign">Back to campaign</button>
    </div>
  </section>${helpHtml()}`;
}

// --------------------------------------------------------------------- battle
function highlightSets() {
  const sets = { move: new Set(), attack: new Set(), ability: new Set(), heal: new Set(), danger: new Set(), inspectRange: new Set() };
  const u = sel();
  if (ui.danger) sets.danger = dangerTiles(battle, 'enemy');
  if (ui.inspect) {
    const foe = byId(battle, ui.inspect);
    if (foe?.alive) {
      for (const node of reachable(battle, foe).values()) {
        for (let dx = -foe.range[1]; dx <= foe.range[1]; dx++)
          for (let dy = -foe.range[1]; dy <= foe.range[1]; dy++) {
            const d = Math.abs(dx) + Math.abs(dy);
            if (d >= foe.range[0] && d <= foe.range[1] && battle.grid[node.y + dy]?.[node.x + dx] !== undefined)
              sets.inspectRange.add(key(node.x + dx, node.y + dy));
          }
      }
    }
  }
  if (!u || battle.phase !== 'player' || ui.busy) return sets;
  if (ui.mode === 'move') {
    for (const node of ui.reach.values()) sets.move.add(key(node.x, node.y));
    for (const t of targetsFrom(battle, u, u)) sets.attack.add(key(t.x, t.y));
  } else if (ui.mode === 'menu' || ui.mode === 'attack') {
    for (const t of targetsFrom(battle, u, u)) sets.attack.add(key(t.x, t.y));
  } else if (ui.mode === 'heal') {
    for (const a of alive(battle, 'player'))
      if (a.uid !== u.uid && a.hp < a.maxHp && dist(u, a) >= 1 && dist(u, a) <= 2) sets.heal.add(key(a.x, a.y));
  } else if (ui.mode === 'ability') {
    const ab = abilityOf(u);
    if (ab?.target === 'enemy') {
      for (const t of targetsFrom(battle, u, u, ab.range)) sets.ability.add(key(t.x, t.y));
    } else if (ab?.target === 'tile') {
      for (let x = 0; x < battle.w; x++) for (let y = 0; y < battle.h; y++) {
        const d = dist(u, { x, y });
        if (d >= ab.range[0] && d <= ab.range[1]) sets.ability.add(key(x, y));
      }
    }
  }
  return sets;
}

function renderBattle() {
  const s = battle;
  const sets = highlightSets();
  const u = sel();
  const tiles = [];
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    const ch = s.grid[y][x];
    const occ = unitAt(s, x, y);
    const cls = ['tile', `t-${ch === '.' ? 'plain' : ch === '-' ? 'road' : ch}`];
    if ((x + y) % 2) cls.push('alt');
    if (sets.danger.has(key(x, y))) cls.push('danger');
    if (sets.inspectRange.has(key(x, y))) cls.push('inspect-range');
    if (sets.move.has(key(x, y))) cls.push('move');
    if (sets.attack.has(key(x, y))) cls.push('attack');
    if (sets.ability.has(key(x, y))) cls.push('ability');
    if (sets.heal.has(key(x, y))) cls.push('heal');
    if (ui.cursor.x === x && ui.cursor.y === y) cls.push('cursor');
    if (u && u.x === x && u.y === y) cls.push('selected');
    tiles.push(`<button class="${cls.join(' ')}" data-x="${x}" data-y="${y}"
      aria-label="${terrainAt(s, x, y).name}${occ ? ', ' + esc(occ.name) : ''}">
      ${TERRAIN_DECOR[ch] || ''}
      ${occ ? `<span class="unit ${occ.side} ${occ.acted ? 'acted' : ''} ${occ.boss ? 'boss' : ''}" data-uid="${occ.uid}">
        ${unitSvg(occ.cls, occ.side, occ.boss)}
        ${occ.boss ? '<span class="boss-star">★</span>' : ''}
        ${occ.poison ? '<span class="status-dot poison" title="Poisoned"></span>' : ''}
        ${occ.shield ? '<span class="status-dot shield" title="Shielded"></span>' : ''}
        <span class="unit-hp">${hpBar(occ)}<small>${occ.hp}</small></span>
      </span>` : ''}
    </button>`);
  }
  const heroesLeft = alive(s, 'player').filter((h) => !h.acted).length;
  const sidebar = ui.mode === 'forecast' && u && ui.forecastTarget
    ? forecastHtml(u, byId(s, ui.forecastTarget))
    : (['menu', 'attack', 'ability', 'heal'].includes(ui.mode) && u ? actionMenuHtml(u) : '')
      + unitCard(inspected());
  app.innerHTML = `<section class="battle-screen">
    <header class="battle-head">
      <div class="bh-title"><h1>${s.mission.name}</h1>
        <p>⚑ ${s.mission.objectiveText}</p></div>
      <div class="bh-meta">
        <span class="turn-badge ${s.phase}">Turn ${s.turn} · ${s.phase === 'player' ? 'Your move' : 'Enemy phase'}</span>
        <span class="dim">${alive(s, 'enemy').length} enemies · ${heroesLeft} heroes ready</span>
      </div>
      <div class="bh-btns">
        <button class="btn small ${ui.danger ? 'primary' : ''}" data-act="danger" title="Danger zone (V)">⚠ Danger</button>
        <button class="btn small" data-act="help" title="Help (H)">? Help</button>
        <button class="btn small" data-act="mute" title="Sound (M)">${isMuted() ? '🔇' : '🔊'}</button>
        <button class="btn small ghost" data-act="retreat">Retreat</button>
        <button class="btn primary" data-act="end-turn" ${s.phase !== 'player' || ui.busy || s.over ? 'disabled' : ''}>End turn ⏎</button>
      </div>
    </header>
    <div class="battle-body">
      <div class="board-wrap">
        <div class="board" style="--cols:${s.w};--rows:${s.h}">${tiles.join('')}</div>
        ${ui.banner ? `<div class="phase-banner ${ui.banner.cls}">${ui.banner.text}</div>` : ''}
        <div class="float-layer"></div>
      </div>
      <aside class="sidebar">
        ${sidebar}
        <div class="card company"><h3>The Company</h3>
          ${alive(s, 'player').concat(s.units.filter((x) => x.side === 'player' && !x.alive)).map((h) => `
            <button class="company-row ${h.acted || !h.alive ? 'done' : ''}" data-hero="${h.uid}" ${!h.alive ? 'disabled' : ''}>
              ${unitSvg(h.cls, 'player')}<span><b>${h.name}</b> <small>${h.alive ? `${h.hp}/${h.maxHp} HP${h.acted ? ' · acted' : ''}` : 'fallen'}</small></span>
            </button>`).join('')}
        </div>
        <div class="card log"><h3>Battle log</h3>
          ${s.log.slice(-5).reverse().map((l) => `<p>${esc(l)}</p>`).join('')}
        </div>
      </aside>
    </div>
    ${s.over ? endOverlayHtml() : ''}
  </section>${helpHtml()}`;
}

function endOverlayHtml() {
  const won = battle.result === 'victory';
  const last = battle.missionIdx >= MISSIONS.length - 1;
  return `<div class="overlay"><div class="modal end-modal">
    <div class="end-banner">${bannerSvg()}</div>
    <h2 class="${won ? 'won' : 'lost'}">${won ? 'Victory!' : 'Defeat'}</h2>
    <p class="story">${won ? battle.mission.outro : 'The banner falls in the smoke… but the company carries its wounded home, and the war is not over until you say so.'}</p>
    <p class="dim">${battle.turn} turns · ${battle.stats.kills} enemies defeated · ${battle.stats.dealt} damage dealt · ${battle.stats.taken} taken</p>
    ${endSummary ? `<ul class="summary">${endSummary.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}
    <div class="btn-row center">
      ${won
        ? (last
          ? '<button class="btn primary big" data-act="campaign">⚑ The war is won</button>'
          : '<button class="btn primary big" data-act="campaign">Next battle →</button>')
        : '<button class="btn primary big" data-act="retry">Retry this battle</button><button class="btn" data-act="campaign">Campaign</button>'}
    </div>
  </div></div>`;
}

// --------------------------------------------------------------- animation
function floatText(x, y, text, cls = '') {
  const layer = app.querySelector('.float-layer');
  if (!layer || !battle) return;
  const el = document.createElement('div');
  el.className = `float-text ${cls}`;
  el.textContent = text;
  el.style.left = `${((x + 0.5) / battle.w) * 100}%`;
  el.style.top = `${(y / battle.h) * 100}%`;
  layer.appendChild(el);
  setTimeout(() => el.remove(), 1300);
}

function flipMove(uid, from) {
  const el = app.querySelector(`[data-uid="${uid}"]`);
  const u = byId(battle, uid);
  if (!el || !u) return;
  const tile = el.closest('.tile');
  const w = tile?.offsetWidth || 64;
  const dx = (from.x - u.x) * w, dy = (from.y - u.y) * w;
  if (!dx && !dy) return;
  el.style.transition = 'none';
  el.style.transform = `translate(${dx}px, ${dy}px)`;
  requestAnimationFrame(() => {
    el.style.transition = 'transform 0.32s ease';
    el.style.transform = '';
  });
}

async function animateEvents(events, { pause = 420 } = {}) {
  for (const ev of events) {
    if (ev.kind === 'move') { sfx.move(); flipMove(ev.uid, ev.from); await sleep(340); }
    else if (ev.kind === 'damage') {
      if (ev.label === 'crit') sfx.crit(); else if (ev.label === 'fire') sfx.fire();
      else if (ev.label === 'poison') sfx.poison(); else sfx.hit();
      floatText(ev.x, ev.y, `−${ev.amount}`, ev.label === 'crit' ? 'crit' : 'dmg');
      const el = app.querySelector(`[data-uid="${ev.uid}"]`);
      el?.classList.add('shake');
      await sleep(pause);
    } else if (ev.kind === 'miss') { sfx.miss(); floatText(ev.x, ev.y, 'miss', 'miss'); await sleep(320); }
    else if (ev.kind === 'heal') { if (!ev.quiet) sfx.heal(); if (ev.amount) floatText(ev.x, ev.y, `+${ev.amount}`, 'heal'); await sleep(300); }
    else if (ev.kind === 'death') { sfx.death(); floatText(ev.x, ev.y, '✚', 'death'); await sleep(420); }
    else if (ev.kind === 'ability') { sfx.swing(); await sleep(220); }
    else if (ev.kind === 'blast') { floatText(ev.x, ev.y, '✸', 'blast'); }
    else if (ev.kind === 'shield') { sfx.shield(); floatText(ev.x, ev.y, '🛡', 'heal'); }
    else if (ev.kind === 'poison') { sfx.poison(); floatText(ev.x, ev.y, '☠', 'poison'); await sleep(300); }
    else if (ev.kind === 'levelup') { sfx.levelup(); const u = byId(battle, ev.uid); if (u) floatText(u.x, u.y, 'LEVEL UP!', 'levelup'); await sleep(500); }
    else if (ev.kind === 'storm') { sfx.fire(); floatText(Math.floor(battle.w/2), 1, ev.text, 'blast'); await sleep(600); }
    else if (ev.kind === 'seize') { sfx.victory(); await sleep(400); }
  }
}

function finishBattleIfOver() {
  if (!battle.over || ui.recorded) return false;
  ui.recorded = true;
  endSummary = completeMission(campaign, battle);
  save();
  if (battle.result === 'victory') sfx.victory(); else sfx.defeat();
  renderBattle();
  return true;
}

async function afterAction(events) {
  renderBattle();
  await animateEvents(events);
  ui.busy = false;
  if (!finishBattleIfOver()) renderBattle();
}

function clearSelection() {
  ui.selected = null; ui.mode = 'idle'; ui.reach = null;
  ui.origin = null; ui.forecastTarget = null;
}

function selectHero(u) {
  ui.selected = u.uid; ui.inspect = null; ui.mode = 'move';
  ui.reach = reachable(battle, u); ui.origin = null; ui.forecastTarget = null;
  ui.cursor = { x: u.x, y: u.y };
  sfx.select();
}

async function doWait() {
  const u = sel(); if (!u || ui.busy) return;
  const events = wait(battle, u);
  clearSelection();
  ui.busy = true; await afterAction(events);
}

async function tileClicked(x, y) {
  if (screen !== 'battle' || ui.busy || battle.over || battle.phase !== 'player') return;
  ui.cursor = { x, y };
  const occ = unitAt(battle, x, y);
  const u = sel();

  if (ui.mode === 'forecast') {
    if (occ && occ.uid === ui.forecastTarget) return confirmAttack();
    ui.mode = 'menu'; ui.forecastTarget = null; sfx.cancel(); renderBattle(); return;
  }
  if (ui.mode === 'attack' && u) {
    if (occ && occ.side === 'enemy' && targetsFrom(battle, u, u).includes(occ)) {
      ui.mode = 'forecast'; ui.forecastTarget = occ.uid; sfx.select(); renderBattle(); return;
    }
    ui.mode = 'menu'; renderBattle(); return;
  }
  if (ui.mode === 'heal' && u) {
    if (occ && occ.side === 'player' && occ.uid !== u.uid && occ.hp < occ.maxHp && dist(u, occ) <= 2) {
      const events = healAlly(battle, u, occ);
      clearSelection(); ui.busy = true; await afterAction(events); return;
    }
    ui.mode = 'menu'; renderBattle(); return;
  }
  if (ui.mode === 'ability' && u) {
    const ab = abilityOf(u);
    const d = dist(u, { x, y });
    const valid = ab && d >= ab.range[0] && d <= ab.range[1]
      && (ab.target === 'tile' || (occ && occ.side === 'enemy'));
    if (valid) {
      const events = useAbility(battle, u, { x, y });
      clearSelection(); ui.busy = true; await afterAction(events); return;
    }
    ui.mode = 'menu'; sfx.cancel(); renderBattle(); return;
  }
  if (ui.mode === 'menu') { renderBattle(); return; }

  // idle / move
  if (occ?.side === 'player' && !occ.acted) {
    if (u && u.uid === occ.uid) { ui.origin = { x: u.x, y: u.y }; ui.mode = 'menu'; renderBattle(); }
    else { selectHero(occ); renderBattle(); }
    return;
  }
  if (u && occ?.side === 'enemy' && targetsFrom(battle, u, u).includes(occ)) {
    ui.origin = { x: u.x, y: u.y };
    ui.mode = 'forecast'; ui.forecastTarget = occ.uid; sfx.select(); renderBattle(); return;
  }
  if (u && ui.reach?.has(key(x, y)) && !(x === u.x && y === u.y)) {
    const node = ui.reach.get(key(x, y));
    ui.origin = { x: u.x, y: u.y };
    const events = moveUnit(battle, u, node);
    ui.mode = 'menu';
    renderBattle();
    await animateEvents(events);
    renderBattle();
    return;
  }
  if (occ?.side === 'enemy') {
    clearSelection(); ui.inspect = occ.uid; sfx.select(); renderBattle(); return;
  }
  clearSelection(); ui.inspect = null; renderBattle();
}

async function confirmAttack() {
  const u = sel();
  const target = byId(battle, ui.forecastTarget);
  if (!u || !target || ui.busy) return;
  sfx.swing();
  const events = attack(battle, u, target);
  clearSelection();
  ui.busy = true;
  await afterAction(events);
}

async function endTurn() {
  if (ui.busy || battle.over || battle.phase !== 'player') return;
  clearSelection(); ui.inspect = null; ui.busy = true;
  ui.banner = { text: 'Enemy phase', cls: 'enemy' };
  sfx.enemyTurn();
  let events = endPlayerTurn(battle);
  renderBattle();
  await animateEvents(events, { pause: 300 });
  await sleep(450);
  ui.banner = null;
  while (!enemyPhaseDone(battle)) {
    const step = enemyAct(battle);
    if (!step) break;
    renderBattle();
    await animateEvents(step.events, { pause: 460 });
    await sleep(160);
  }
  if (!battle.over) {
    events = startPlayerTurn(battle);
    ui.banner = { text: `Turn ${battle.turn} — your move`, cls: 'player' };
    sfx.turn();
    renderBattle();
    await animateEvents(events, { pause: 300 });
    await sleep(500);
    ui.banner = null;
    const first = alive(battle, 'player').find((h) => !h.acted);
    if (first) ui.cursor = { x: first.x, y: first.y };
  }
  ui.busy = false;
  if (!finishBattleIfOver()) renderBattle();
}

function startBattle(idx = campaign.missionIdx) {
  battle = startMission(campaign, idx);
  ui = freshUi();
  endSummary = null;
  screen = 'battle';
  const first = alive(battle, 'player')[0];
  if (first) ui.cursor = { x: first.x, y: first.y };
  renderBattle();
}

// --------------------------------------------------------------------- input
app.addEventListener('click', async (e) => {
  const diffBtn = e.target.closest('[data-diff]');
  if (diffBtn) { chosenDiff = diffBtn.dataset.diff; sfx.select(); renderTitle(); return; }
  const tile = e.target.closest('.tile');
  if (tile) { await tileClicked(Number(tile.dataset.x), Number(tile.dataset.y)); return; }
  const heroBtn = e.target.closest('[data-hero]');
  if (heroBtn && screen === 'battle' && !ui.busy && battle.phase === 'player') {
    const u = byId(battle, Number(heroBtn.dataset.hero));
    if (u?.alive && !u.acted) { selectHero(u); renderBattle(); }
    return;
  }
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const act = btn.dataset.act;
  if (act === 'help') { showHelp = true; }
  else if (act === 'close-help') { showHelp = false; }
  else if (act === 'new') { campaign = newCampaign(chosenDiff, `ember-${Date.now()}`); save(); screen = 'campaign'; }
  else if (act === 'continue') { campaign = loadSave() || newCampaign(chosenDiff); screen = 'campaign'; }
  else if (act === 'title') { screen = 'title'; }
  else if (act === 'campaign') { screen = 'campaign'; }
  else if (act === 'briefing') { screen = 'briefing'; }
  else if (act === 'begin') { startBattle(); return; }
  else if (act === 'retry') { startBattle(battle.missionIdx); return; }
  else if (act === 'retreat') { if (!ui.busy) { screen = 'campaign'; } }
  else if (act === 'end-turn') { await endTurn(); return; }
  else if (act === 'danger') { ui.danger = !ui.danger; sfx.select(); }
  else if (act === 'mute') { toggleMute(); }
  else if (act === 'mode-attack') { ui.mode = 'attack'; sfx.select(); }
  else if (act === 'mode-heal') { ui.mode = 'heal'; sfx.select(); }
  else if (act === 'mode-ability') {
    const u = sel(); const ab = u && abilityOf(u);
    if (ab?.target === 'self') {
      const events = useAbility(battle, u, { x: u.x, y: u.y });
      clearSelection(); ui.busy = true; await afterAction(events); return;
    }
    ui.mode = 'ability'; sfx.select();
  }
  else if (act === 'wait') { await doWait(); return; }
  else if (act === 'undo') {
    const u = sel();
    if (u && ui.origin) {
      u.x = ui.origin.x; u.y = ui.origin.y; u.moved = false;
      ui.origin = null; ui.mode = 'move'; ui.reach = reachable(battle, u);
      sfx.cancel();
    }
  }
  else if (act === 'confirm-attack') { await confirmAttack(); return; }
  else if (act === 'cancel') { ui.mode = 'menu'; ui.forecastTarget = null; sfx.cancel(); }
  render();
});

app.addEventListener('mouseover', (e) => {
  const tile = e.target.closest?.('.tile');
  if (!tile || screen !== 'battle' || ui.busy) return;
  const x = Number(tile.dataset.x), y = Number(tile.dataset.y);
  if (ui.cursor.x !== x || ui.cursor.y !== y) {
    ui.cursor = { x, y };
    // Light-touch hover: move the cursor ring + refresh the info card only
    // when nothing is mid-decision, to avoid stealing clicks.
    if (ui.mode === 'idle' || ui.mode === 'move') renderBattle();
    else {
      app.querySelectorAll('.tile.cursor').forEach((t) => t.classList.remove('cursor'));
      tile.classList.add('cursor');
    }
  }
});

document.addEventListener('keydown', async (e) => {
  const k = e.key.toLowerCase();
  if (k === 'm') { toggleMute(); render(); return; }
  if (k === 'h') { showHelp = !showHelp; render(); return; }
  if (showHelp && (k === 'escape' || k === 'enter')) { showHelp = false; render(); return; }
  if (screen !== 'battle' || !battle) return;
  if (ui.busy) return;
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (k === 'v') { ui.danger = !ui.danger; renderBattle(); return; }
  if (moves[k]) {
    e.preventDefault();
    ui.cursor.x = Math.max(0, Math.min(battle.w - 1, ui.cursor.x + moves[k][0]));
    ui.cursor.y = Math.max(0, Math.min(battle.h - 1, ui.cursor.y + moves[k][1]));
    renderBattle(); return;
  }
  if (k === 'enter' || k === ' ') { e.preventDefault(); await tileClicked(ui.cursor.x, ui.cursor.y); }
  else if (k === 'tab') {
    e.preventDefault();
    const ready = alive(battle, 'player').filter((h) => !h.acted);
    if (ready.length) {
      const i = ready.findIndex((h) => h.uid === ui.selected);
      selectHero(ready[(i + 1) % ready.length]);
      renderBattle();
    }
  }
  else if (k === 'e') await endTurn();
  else if (k === 'u') app.querySelector('[data-act="undo"]')?.click();
  else if (k === 'escape') {
    if (ui.mode === 'forecast' || ui.mode === 'attack' || ui.mode === 'ability' || ui.mode === 'heal') {
      ui.mode = 'menu'; ui.forecastTarget = null;
    } else clearSelection();
    ui.inspect = null; sfx.cancel(); renderBattle();
  }
});

function render() {
  if (screen === 'title') renderTitle();
  else if (screen === 'campaign') renderCampaign();
  else if (screen === 'briefing') renderBriefing();
  else renderBattle();
}

// ------------------------------------------------------- screenshot staging
// ?shot=title|campaign|battle|boss stages a deterministic, photogenic state
// for the make.fun screenshots (see shots.json). Normal play never uses it.
function stageShot(shot) {
  campaign = newCampaign('standard', 'ember-banner');
  if (shot === 'title') { screen = 'title'; render(); return; }
  if (shot === 'campaign') {
    campaign.missionIdx = 2;
    campaign.heroes[0].level = 3; campaign.heroes[0].maxHp = 36; campaign.heroes[0].hp = 31; campaign.heroes[0].kills = 5;
    campaign.heroes[1].level = 2; campaign.heroes[1].kills = 4;
    campaign.heroes[2].level = 3; campaign.heroes[2].kills = 6;
    campaign.heroes[4].wounded = true; campaign.heroes[4].hp = 13;
    screen = 'campaign'; render(); return;
  }
  if (shot === 'battle') {
    campaign.missionIdx = 2;
    campaign.heroes.forEach((h, i) => { h.level = 2 + (i % 2); });
    startBattle(2);
    battle.turn = 3;
    const place = (name, x, y, hp) => {
      const u = battle.units.find((v) => v.name === name);
      if (u) { u.x = x; u.y = y; if (hp) u.hp = hp; }
      return u;
    };
    place('Rowan', 5, 5); place('Mira', 4, 6); place('Soren', 6, 6);
    place('Elia', 5, 7); place('Kael', 3, 4); place('Nyx', 7, 5);
    place('Captain Marrow', 5, 3, 30);
    const mira = battle.units.find((v) => v.name === 'Mira');
    selectHero(mira);
    ui.danger = false;
    battle.log.push('Mira draws a bead on the wraith…', 'Rowan holds the market cross.');
    renderBattle();
    return;
  }
  if (shot === 'boss') {
    campaign.missionIdx = 4;
    campaign.heroes.forEach((h) => { h.level = 4; h.atk += 2; h.maxHp += 6; h.hp = h.maxHp; });
    startBattle(4);
    battle.turn = 6;
    const place = (name, x, y, hp) => {
      const u = battle.units.find((v) => v.name === name);
      if (u) { u.x = x; u.y = y; if (hp) u.hp = hp; }
      return u;
    };
    place('Rowan', 5, 4, 34); place('Soren', 5, 5); place('Mira', 3, 6);
    place('Elia', 6, 6, 18); place('Kael', 7, 5); place('Nyx', 4, 5);
    const vharok = place('Warlord Vharok', 5, 3, 31);
    const soren = battle.units.find((v) => v.name === 'Soren');
    ui.selected = soren.uid; ui.origin = { x: soren.x, y: soren.y };
    ui.mode = 'forecast'; ui.forecastTarget = vharok.uid;
    ui.cursor = { x: vharok.x, y: vharok.y };
    ui.danger = true;
    battle.log.push('Vharok raises the Bannerbreaker!', 'Soren gathers the last of the emberfire…');
    renderBattle();
  }
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot) stageShot(shot);
else render();
