// Ember Banner — pure tactics engine. No DOM, no timers: the browser UI and
// the headless tests drive exactly the same rules. Every mutating call
// returns a list of events ({kind, ...}) the UI animates and logs.
import { TERRAIN, CLASSES, ABILITIES, ROSTER, MISSIONS, DIFFICULTIES } from './data.js';

export const key = (x, y) => `${x},${y}`;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < String(str).length; i++) { h ^= String(str).charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
// mulberry32 — small, fast, deterministic.
export function makeRng(seed) {
  let a = hashSeed(seed);
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- campaign
export function newCampaign(difficulty = 'standard', seed = 'ember') {
  return {
    difficulty, seed: String(seed), missionIdx: 0, done: false,
    heroes: ROSTER.map((r) => {
      const c = CLASSES[r.cls];
      return { id: r.id, name: r.name, cls: r.cls, title: r.title,
        level: 1, xp: 0, hp: c.hp, maxHp: c.hp, atk: c.atk, def: c.def,
        wounded: false, kills: 0, falls: 0 };
    }),
    log: [],
  };
}

// Healthy heroes deploy first; a fallen hero is wounded and sits out the
// next mission (permadeath-lite), then returns. If too few are healthy to
// fill the deployment, the wounded return early at half health — the war
// does not wait.
export function deployment(campaign, mission) {
  const want = mission.deploy.length;
  const healthy = campaign.heroes.filter((h) => !h.wounded);
  const picked = healthy.slice(0, want);
  if (picked.length < want) {
    for (const h of campaign.heroes) {
      if (picked.length >= want) break;
      if (!picked.includes(h)) { h.wounded = false; h.hp = Math.max(1, Math.ceil(h.maxHp / 2)); picked.push(h); }
    }
  }
  return picked;
}

let unitSeq = 0;
function makeUnit(base, side, x, y) {
  const c = CLASSES[base.cls];
  return {
    uid: ++unitSeq, heroId: base.id || null, name: base.name, cls: base.cls,
    side, x, y, alive: true, acted: false, moved: false,
    hp: base.hp, maxHp: base.maxHp ?? c.hp,
    atk: base.atk ?? c.atk, def: base.def ?? c.def,
    move: c.move, range: c.range, hit: c.hit, crit: c.crit,
    magic: !!c.magic, healer: !!c.healer, boss: !!base.boss,
    level: base.level || 1, xp: base.xp || 0, kills: 0,
    cd: 0, poison: 0, shield: 0,
  };
}

export function startMission(campaign, idx = campaign.missionIdx) {
  const mission = MISSIONS[idx];
  const diff = DIFFICULTIES[campaign.difficulty] || DIFFICULTIES.standard;
  const grid = mission.map.map((row) => row.split(''));
  const heroes = deployment(campaign, mission);
  const units = heroes.map((h, i) => makeUnit(h, 'player', mission.deploy[i][0], mission.deploy[i][1]));
  for (const [cls, x, y, name] of mission.enemies) {
    const c = CLASSES[cls];
    const isBoss = !!name && mission.objective === 'boss';
    units.push(makeUnit({
      cls, name: name || c.name, boss: isBoss,
      hp: Math.max(6, c.hp + diff.enemyHp + (isBoss ? 4 : 0)),
      maxHp: Math.max(6, c.hp + diff.enemyHp + (isBoss ? 4 : 0)),
      atk: c.atk + diff.enemyAtk, def: c.def,
    }, 'enemy', x, y));
  }
  return {
    campaign, mission, missionIdx: idx, grid,
    w: grid[0].length, h: grid.length, units,
    turn: 1, phase: 'player', over: false, result: null,
    rng: makeRng(`${campaign.seed}:${mission.id}:${campaign.difficulty}`),
    log: [`${mission.name} — ${mission.objectiveText}`],
    stats: { dealt: 0, taken: 0, kills: 0 },
  };
}

// ------------------------------------------------------------------- board
export const inBounds = (s, x, y) => x >= 0 && y >= 0 && x < s.w && y < s.h;
export const terrainAt = (s, x, y) => TERRAIN[s.grid[y][x]];
export const unitAt = (s, x, y) => s.units.find((u) => u.alive && u.x === x && u.y === y) || null;
export const byId = (s, uid) => s.units.find((u) => u.uid === uid) || null;
export const alive = (s, side) => s.units.filter((u) => u.alive && (!side || u.side === side));

// Dijkstra over terrain costs. Enemies block passage; allies may be passed
// through but not stopped on. Returns Map key -> {x, y, cost, path:[{x,y}]}.
export function reachable(s, unit) {
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [] };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(s, x, y)) continue;
      const t = terrainAt(s, x, y);
      if (t.cost > unit.move) continue;
      const occ = unitAt(s, x, y);
      if (occ && occ.side !== unit.side) continue;
      const cost = cur.cost + t.cost;
      if (cost > unit.move) continue;
      const k = key(x, y);
      if (best.has(k) && best.get(k).cost <= cost) continue;
      const node = { x, y, cost, path: [...cur.path, { x, y }] };
      best.set(k, node);
      queue.push(node);
    }
  }
  // Cannot stop on an ally (own start tile is fine).
  for (const [k, node] of [...best]) {
    const occ = unitAt(s, node.x, node.y);
    if (occ && occ.uid !== unit.uid) best.delete(k);
  }
  return best;
}

export function targetsFrom(s, unit, from, range = unit.range, side = null) {
  const want = side || (unit.side === 'player' ? 'enemy' : 'player');
  return alive(s, want).filter((u) => {
    const d = dist(from, u);
    return d >= range[0] && d <= range[1];
  });
}

// All tiles a side could strike next turn (move + range) — the danger zone.
export function dangerTiles(s, side) {
  const out = new Set();
  for (const u of alive(s, side)) {
    for (const node of reachable(s, u).values()) {
      for (let dx = -u.range[1]; dx <= u.range[1]; dx++) {
        for (let dy = -u.range[1]; dy <= u.range[1]; dy++) {
          const d = Math.abs(dx) + Math.abs(dy);
          if (d < u.range[0] || d > u.range[1]) continue;
          const x = node.x + dx, y = node.y + dy;
          if (inBounds(s, x, y)) out.add(key(x, y));
        }
      }
    }
  }
  return out;
}

// ------------------------------------------------------------------ combat
export function forecast(s, att, def, bonus = 0) {
  const tDef = terrainAt(s, def.x, def.y);
  const tAtt = terrainAt(s, att.x, att.y);
  const armour = att.magic ? Math.floor(def.def / 2) : def.def;
  const dmg = Math.max(1, att.atk + bonus + (tAtt.atk || 0) - armour - tDef.def - (def.shield || 0));
  const hit = Math.max(5, Math.min(100, att.hit - tDef.avoid));
  const crit = Math.max(0, Math.min(60, att.crit));
  const canCounter = def.alive && dist(att, def) >= def.range[0] && dist(att, def) <= def.range[1];
  let counter = null;
  if (canCounter) {
    const cArmour = def.magic ? Math.floor(att.def / 2) : att.def;
    counter = {
      dmg: Math.max(1, def.atk + (tDef.atk || 0) - cArmour - tAtt.def - (att.shield || 0)),
      hit: Math.max(5, Math.min(100, def.hit - tAtt.avoid)),
      crit: def.crit,
    };
  }
  return { dmg, hit, crit, counter, kills: dmg >= def.hp };
}

function gainXp(s, unit, amount, events) {
  if (unit.side !== 'player' || !unit.alive) return;
  unit.xp += amount;
  while (unit.xp >= 100) {
    unit.xp -= 100; unit.level++;
    unit.maxHp += 3; unit.hp = Math.min(unit.maxHp, unit.hp + 3);
    if (unit.level % 2 === 0) unit.atk += 1; else unit.def += 1;
    events.push({ kind: 'levelup', uid: unit.uid, text: `${unit.name} reached level ${unit.level}!` });
    s.log.push(`${unit.name} reached level ${unit.level}!`);
  }
}

function dealDamage(s, src, dst, dmg, events, label) {
  dst.hp -= dmg;
  if (dst.side === 'player') s.stats.taken += dmg; else s.stats.dealt += dmg;
  events.push({ kind: 'damage', uid: dst.uid, from: src?.uid, amount: dmg, label, x: dst.x, y: dst.y });
  if (dst.hp <= 0 && dst.alive) {
    dst.hp = 0; dst.alive = false;
    if (src) { src.kills++; if (src.side === 'player') s.stats.kills++; }
    events.push({ kind: 'death', uid: dst.uid, x: dst.x, y: dst.y,
      text: dst.side === 'player' ? `${dst.name} has fallen!` : `${dst.name} is defeated!` });
    s.log.push(dst.side === 'player' ? `${dst.name} has fallen and must be carried from the field.` : `${dst.name} is defeated!`);
    if (src) gainXp(s, src, dst.boss ? 60 : 30, events);
  }
}

function strike(s, att, def, events, { bonus = 0, label = 'hit' } = {}) {
  const f = forecast(s, att, def, bonus);
  if (s.rng() * 100 >= f.hit) {
    events.push({ kind: 'miss', uid: def.uid, from: att.uid, x: def.x, y: def.y, text: `${att.name} missed ${def.name}.` });
    s.log.push(`${att.name} missed ${def.name}.`);
    return false;
  }
  const crit = s.rng() * 100 < f.crit;
  const dmg = crit ? Math.ceil(f.dmg * 1.5) : f.dmg;
  s.log.push(`${att.name} ${crit ? 'critically hits' : 'hits'} ${def.name} for ${dmg}.`);
  dealDamage(s, att, def, dmg, events, crit ? 'crit' : label);
  gainXp(s, att, 8, events);
  return true;
}

export function checkEnd(s) {
  if (s.over) return s.result;
  const players = alive(s, 'player').length;
  const enemies = alive(s, 'enemy');
  if (players === 0) { s.over = true; s.result = 'defeat'; }
  else if (s.mission.objective === 'boss' && !enemies.some((u) => u.boss)) { s.over = true; s.result = 'victory'; }
  else if (enemies.length === 0) { s.over = true; s.result = 'victory'; }
  if (s.over) s.log.push(s.result === 'victory' ? 'Victory! The banner stands.' : 'Defeat… the banner falls.');
  return s.result;
}

// Move along a reachable() path. Returns events; unit may still act.
export function moveUnit(s, unit, node) {
  const events = [{ kind: 'move', uid: unit.uid, path: node.path, from: { x: unit.x, y: unit.y }, to: { x: node.x, y: node.y } }];
  unit.x = node.x; unit.y = node.y; unit.moved = true;
  return events;
}

export function attack(s, att, def) {
  const events = [];
  strike(s, att, def, events);
  if (def.alive && att.alive && !checkEnd(s)) {
    const d = dist(att, def);
    if (d >= def.range[0] && d <= def.range[1]) {
      events.push({ kind: 'counter', uid: def.uid, text: `${def.name} counters!` });
      strike(s, def, att, events, { label: 'counter' });
    }
  }
  att.acted = true;
  checkEnd(s);
  return events;
}

export function healAlly(s, healer, ally) {
  const amount = Math.min(14, ally.maxHp - ally.hp);
  ally.hp += amount;
  healer.acted = true;
  s.log.push(`${healer.name} mends ${ally.name} for ${amount} HP.`);
  const events = [{ kind: 'heal', uid: ally.uid, from: healer.uid, amount, x: ally.x, y: ally.y }];
  gainXp(s, healer, 10, events);
  return events;
}

export function wait(s, unit) {
  unit.acted = true;
  // Seize: ending a turn on the banner wins a seize mission.
  if (unit.side === 'player' && s.mission.objective === 'seize' && s.grid[unit.y][unit.x] === 'B') {
    s.over = true; s.result = 'victory';
    s.log.push(`${unit.name} tears down the black banner and raises the Ember Banner!`);
    return [{ kind: 'seize', uid: unit.uid, text: 'The banner is seized!' }];
  }
  return [{ kind: 'wait', uid: unit.uid }];
}

export function abilityOf(unit) {
  const id = CLASSES[unit.cls].ability;
  return id ? { id, ...ABILITIES[id] } : null;
}

export function useAbility(s, unit, target) {
  // target: {x, y} tile (enemy abilities resolve the unit standing there)
  const ab = abilityOf(unit);
  if (!ab || unit.cd > 0) return [];
  const events = [{ kind: 'ability', uid: unit.uid, name: ab.name, x: target?.x, y: target?.y }];
  s.log.push(`${unit.name} uses ${ab.name}!`);
  if (ab.id === 'shieldwall') {
    for (const u of alive(s, unit.side)) if (dist(unit, u) <= 1) { u.shield = 4; events.push({ kind: 'shield', uid: u.uid, x: u.x, y: u.y }); }
  } else if (ab.id === 'radiance') {
    for (const u of alive(s, unit.side)) {
      if (dist(unit, u) <= 1) {
        const amount = Math.min(10, u.maxHp - u.hp);
        u.hp += amount;
        events.push({ kind: 'heal', uid: u.uid, from: unit.uid, amount, x: u.x, y: u.y });
      }
    }
  } else if (ab.id === 'fireball') {
    const tiles = [{ x: target.x, y: target.y }, { x: target.x + 1, y: target.y },
      { x: target.x - 1, y: target.y }, { x: target.x, y: target.y + 1 }, { x: target.x, y: target.y - 1 }];
    for (const t of tiles) {
      if (!inBounds(s, t.x, t.y)) continue;
      events.push({ kind: 'blast', x: t.x, y: t.y });
      const victim = unitAt(s, t.x, t.y);
      if (victim && victim.side !== unit.side) strike(s, unit, victim, events, { bonus: 2, label: 'fire' });
    }
  } else {
    const victim = unitAt(s, target.x, target.y);
    if (!victim) return [];
    const bonus = ab.id === 'volley' ? 3 : ab.id === 'charge' ? 5 : 0;
    const hit = strike(s, unit, victim, events, { bonus, label: ab.id });
    if (hit && ab.id === 'venom' && victim.alive) {
      victim.poison = 3;
      events.push({ kind: 'poison', uid: victim.uid, x: victim.x, y: victim.y, text: `${victim.name} is poisoned!` });
      s.log.push(`${victim.name} is poisoned.`);
    }
  }
  unit.cd = ab.cd;
  unit.acted = true; // no XP for the ability itself — strikes/heals earn it
  checkEnd(s);
  return events;
}

// --------------------------------------------------------------- turn flow
function startPhase(s, side) {
  const events = [];
  for (const u of alive(s, side)) {
    u.acted = false; u.moved = false;
    if (u.cd > 0) u.cd--;
    u.shield = 0;
    const t = terrainAt(s, u.x, u.y);
    if (t.heal && u.hp < u.maxHp) {
      const amount = Math.min(t.heal, u.maxHp - u.hp);
      u.hp += amount;
      events.push({ kind: 'heal', uid: u.uid, amount, x: u.x, y: u.y, quiet: true });
      s.log.push(`${u.name} recovers ${amount} HP on the ${t.name.toLowerCase()}.`);
    }
    if (u.poison > 0) {
      u.poison--;
      s.log.push(`Poison bites ${u.name} for 4.`);
      dealDamage(s, null, u, 4, events, 'poison');
    }
  }
  checkEnd(s);
  return events;
}

export function endPlayerTurn(s) {
  if (s.over) return [];
  s.phase = 'enemy';
  s.log.push(`— Enemy phase (turn ${s.turn}) —`);
  return startPhase(s, 'enemy');
}

export function startPlayerTurn(s) {
  if (s.over) return [];
  s.turn++;
  s.phase = 'player';
  s.log.push(`— Turn ${s.turn}: your move —`);
  const events = startPhase(s, 'player');
  // Anti-stalemate: from turn 26 the ember storm rises and burns everyone,
  // harder each turn. Camping a fort stops working; battles always end.
  if (!s.over && s.turn >= 26) {
    const dmg = Math.min(12, s.turn - 24);
    s.log.push(`The ember storm burns the field for ${dmg}!`);
    events.push({ kind: 'storm', amount: dmg, text: `Ember storm −${dmg}` });
    for (const u of alive(s)) dealDamage(s, null, u, dmg, events, 'storm');
    checkEnd(s);
  } else if (s.turn === 23) {
    s.log.push('Ash thickens on the wind — an ember storm is coming (turn 26).');
  }
  return events;
}

// ---------------------------------------------------------------------- AI
// Score every (destination, target) pair for a unit and return the best
// plan. Used for enemies in the game and for the player bot in tests.
// Healers prefer mending a badly hurt ally; everyone else weighs expected
// damage, kills, counter risk, terrain cover and closing distance.
// True path distance (terrain costs, units ignored) from every tile to the
// nearest goal tile. Greedy Manhattan distance stalemates at rivers and
// walls; this field lets the AI actually find bridges and doors.
export function distanceField(s, goals) {
  const field = new Map();
  const queue = [];
  for (const g of goals) { field.set(key(g.x, g.y), 0); queue.push({ x: g.x, y: g.y, d: 0 }); }
  while (queue.length) {
    queue.sort((a, b) => a.d - b.d);
    const cur = queue.shift();
    if (cur.d > field.get(key(cur.x, cur.y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(s, x, y)) continue;
      const t = terrainAt(s, x, y);
      if (t.cost > 10) continue;
      const d = cur.d + t.cost;
      if (field.has(key(x, y)) && field.get(key(x, y)) <= d) continue;
      field.set(key(x, y), d);
      queue.push({ x, y, d });
    }
  }
  return field;
}

export function planUnitAction(s, unit) {
  const reach = reachable(s, unit);
  const foes = alive(s, unit.side === 'player' ? 'enemy' : 'player');
  if (!foes.length) return null;
  const seizeGoal = (unit.side === 'player' && s.mission.objective === 'seize')
    ? bannerTile(s) : null;
  const field = distanceField(s, seizeGoal ? [seizeGoal] : foes);
  let best = null;
  const consider = (plan) => { if (!best || plan.score > best.score) best = plan; };

  for (const node of reach.values()) {
    const ghost = { ...unit, x: node.x, y: node.y };
    const cover = terrainAt(s, node.x, node.y).def * 2 + terrainAt(s, node.x, node.y).avoid / 10;
    if (unit.healer) {
      for (const ally of alive(s, unit.side)) {
        if (ally.uid === unit.uid || ally.hp > ally.maxHp - 6) continue;
        const d = dist(node, ally);
        if (d >= 1 && d <= 2) {
          consider({ node, kind: 'heal', target: ally,
            score: 60 + (ally.maxHp - ally.hp) * 2 - node.cost });
        }
      }
    }
    for (const foe of targetsFrom(s, unit, node)) {
      const f = forecast(s, ghost, foe);
      let score = 10 + (f.dmg * f.hit) / 10 + cover - node.cost * 0.5; // pressing beats shuffling
      if (f.dmg >= foe.hp) score += 55 + (foe.boss ? 40 : 0);
      if (f.counter) score -= (f.counter.dmg * f.counter.hit) / 14;
      if (foe.healer) score += 8;
      if (foe.hp <= f.dmg + 4) score += 10;
      consider({ node, kind: 'attack', target: foe, score });
    }
    // No attack from here: value closing on the nearest foe (or the banner
    // for a seizing player), keeping some cover, not overextending alone.
    const goal = seizeGoal;
    const nearest = field.get(key(node.x, node.y))
      ?? (20 + Math.min(...foes.map((f) => dist(node, f))));
    let score = -nearest * 3 + cover - node.cost * 0.3;
    if (goal && node.x === goal.x && node.y === goal.y) score += 200;
    // Archers/casters keep a little distance when they cannot shoot.
    if (unit.range[0] >= 2 && nearest <= 1) score -= 12;
    consider({ node, kind: 'move', target: null, score });
  }
  return best;
}

export function bannerTile(s) {
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++)
    if (s.grid[y][x] === 'B') return { x, y };
  return null;
}

// Execute one enemy's whole activation; returns events (move path first).
// The UI calls this repeatedly with pauses; tests call it in a loop.
export function enemyAct(s) {
  const unit = alive(s, 'enemy').find((u) => !u.acted);
  if (!unit || s.over) return null;
  const events = [];
  const plan = planUnitAction(s, unit);
  if (plan && (plan.node.x !== unit.x || plan.node.y !== unit.y)) {
    events.push(...moveUnit(s, unit, plan.node));
  }
  if (!s.over && plan?.kind === 'attack' && plan.target.alive) {
    events.push(...attack(s, unit, plan.target));
  } else if (!s.over && plan?.kind === 'heal') {
    events.push(...healAlly(s, unit, plan.target));
  } else if (!unit.acted) {
    events.push(...wait(s, unit));
  }
  unit.acted = true;
  checkEnd(s);
  return { unit, events };
}

export function enemyPhaseDone(s) {
  return s.over || alive(s, 'enemy').every((u) => u.acted);
}

// ------------------------------------------------------------- after battle
// Fold a finished battle back into the campaign: XP/levels/kills persist,
// the fallen are wounded for one mission, survivors recover some health.
export function completeMission(campaign, s) {
  const summary = [];
  for (const u of s.units.filter((x) => x.side === 'player')) {
    const hero = campaign.heroes.find((h) => h.id === u.heroId);
    if (!hero) continue;
    hero.level = u.level; hero.xp = u.xp; hero.maxHp = u.maxHp;
    hero.atk = u.atk; hero.def = u.def; hero.kills += u.kills;
    if (!u.alive) {
      hero.wounded = true; hero.falls++;
      hero.hp = Math.ceil(hero.maxHp / 2);
      summary.push(`${hero.name} was carried from the field — wounded, and will miss the next battle.`);
    } else {
      hero.wounded = false;
      hero.hp = Math.min(hero.maxHp, u.hp + Math.ceil(hero.maxHp * 0.4));
      summary.push(`${hero.name} stands at ${hero.hp}/${hero.maxHp} HP (level ${hero.level}).`);
    }
  }
  // Heroes who sat out wounded have now served their rest.
  for (const hero of campaign.heroes) {
    if (hero.wounded && !s.units.some((u) => u.heroId === hero.id)) {
      hero.wounded = false;
      hero.hp = hero.maxHp;
      summary.push(`${hero.name} has recovered and rejoins the company.`);
    }
  }
  if (s.result === 'victory') {
    campaign.missionIdx = s.missionIdx + 1;
    if (campaign.missionIdx >= MISSIONS.length) campaign.done = true;
  }
  return summary;
}

export { MISSIONS, CLASSES, ABILITIES, TERRAIN, DIFFICULTIES, ROSTER };
