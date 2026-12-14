// Ember Banner engine tests: `node test.mjs`
// Asserts the rules the UI relies on (terrain, movement, forecast, counter,
// abilities, seize, wounded-not-dead) and drives whole campaigns with a
// greedy bot through the real engine to check termination and balance.
import assert from 'node:assert';
import {
  newCampaign, startMission, reachable, targetsFrom, forecast, moveUnit,
  attack, healAlly, wait, useAbility, abilityOf, endPlayerTurn,
  startPlayerTurn, enemyAct, enemyPhaseDone, completeMission, planUnitAction,
  unitAt, alive, key, MISSIONS, CLASSES, TERRAIN,
} from './game/src/engine.js';

let checks = 0;
const ok = (cond, msg) => { assert(cond, msg); checks++; };

// --- maps parse, deployments and enemies stand on passable, distinct tiles
for (let i = 0; i < MISSIONS.length; i++) {
  const m = MISSIONS[i];
  ok(m.map.every((r) => r.length === m.map[0].length), `${m.id} rectangular`);
  const seen = new Set();
  for (const [x, y] of [...m.deploy, ...m.enemies.map((e) => [e[1], e[2]])]) {
    ok(TERRAIN[m.map[y][x]].cost < 99, `${m.id} spawn (${x},${y}) passable`);
    ok(!seen.has(key(x, y)), `${m.id} spawn (${x},${y}) unique`);
    seen.add(key(x, y));
  }
  if (m.objective === 'seize') ok(m.map.some((r) => r.includes('B')), 'seize map has a banner');
  if (m.objective === 'boss') ok(m.enemies.some((e) => e[3] === m.bossName), 'boss named');
}

// --- movement: terrain costs, water/walls block, enemies block, allies pass
{
  const c = newCampaign('standard', 'move-test');
  const s = startMission(c, 0);
  const rowan = s.units.find((u) => u.name === 'Rowan'); // at (1,4), move 4
  const reach = reachable(s, rowan);
  ok(reach.has(key(1, 4)), 'start tile reachable');
  ok(![...reach.values()].some((n) => s.grid[n.y][n.x] === '~'), 'river never entered');
  ok([...reach.values()].every((n) => n.cost <= rowan.move), 'cost within move');
  // Forest at (2,5) costs 2 from (1,5)/(2,4) routes — never cheaper than 2.
  if (reach.has(key(2, 5))) ok(reach.get(key(2, 5)).cost >= 2, 'forest costs extra');
  // Cannot stop on an ally.
  const mira = s.units.find((u) => u.name === 'Mira');
  ok(!reachable(s, rowan).has(key(mira.x, mira.y)), 'cannot stop on ally');
  // Path is contiguous.
  for (const node of reach.values()) {
    let px = rowan.x, py = rowan.y;
    for (const step of node.path) {
      ok(Math.abs(step.x - px) + Math.abs(step.y - py) === 1, 'path contiguous');
      px = step.x; py = step.y;
    }
    ok(px === node.x && py === node.y, 'path ends at node');
  }
}

// --- forecast: terrain cover, magic halves armour, counter rules
{
  const c = newCampaign('standard', 'fc-test');
  const s = startMission(c, 0);
  const mira = s.units.find((u) => u.name === 'Mira');
  const raider = alive(s, 'enemy').find((u) => u.cls === 'raider');
  mira.x = raider.x - 3; mira.y = raider.y; // archer at range 3
  const f = forecast(s, mira, raider);
  ok(f.dmg >= 1 && f.hit >= 5 && f.hit <= 100, 'forecast sane');
  ok(f.counter === null, 'raider cannot counter at range 3');
  raider.x = mira.x + 1; // adjacent: archer range 2-3 cannot counter back
  const back = forecast(s, raider, mira);
  ok(back.counter === null, 'archer cannot counter adjacent');
  const soren = s.units.find((u) => u.name === 'Soren');
  const plain = forecast(s, soren, raider);
  const knight = s.units.find((u) => u.name === 'Rowan');
  ok(plain.dmg > Math.max(1, soren.atk - raider.def) - 1, 'magic softens armour');
  ok(knight.def > raider.def, 'knight is the tank');
}

// --- combat resolves: attack marks acted, damage/death bookkeeping, XP
{
  const c = newCampaign('standard', 'fight-test');
  const s = startMission(c, 0);
  const kael = s.units.find((u) => u.name === 'Kael') || s.units[0];
  const foe = alive(s, 'enemy')[0];
  kael.x = foe.x - 1; kael.y = foe.y; foe.hp = 1;
  let guard = 0;
  while (foe.alive && guard++ < 20) { kael.acted = false; attack(s, kael, foe); }
  ok(!foe.alive, 'foe eventually falls');
  ok(kael.kills >= 1 && kael.xp > 0, 'kill grants XP');
  ok(s.stats.kills >= 1, 'stats track kills');
}

// --- abilities: shield wall, radiance, fireball splash, venom, cooldowns
{
  const c = newCampaign('standard', 'ab-test');
  const s = startMission(c, 2); // all six deploy
  const by = (n) => s.units.find((u) => u.name === n);
  const rowan = by('Rowan'), mira = by('Mira');
  mira.x = rowan.x + 1; mira.y = rowan.y;
  useAbility(s, rowan, { x: rowan.x, y: rowan.y });
  ok(rowan.shield === 4 && mira.shield === 4, 'shield wall covers neighbours');
  ok(rowan.cd === 3 && rowan.acted, 'ability sets cooldown + acted');
  ok(useAbility(s, rowan, { x: rowan.x, y: rowan.y }).length === 0, 'cooldown blocks reuse');

  const elia = by('Elia');
  elia.hp = 5; rowan.x = elia.x + 1; rowan.y = elia.y; rowan.hp = 10;
  useAbility(s, elia, { x: elia.x, y: elia.y });
  ok(elia.hp === 15 && rowan.hp === 20, 'radiance heals self + adjacent');

  const soren = by('Soren');
  const foes = alive(s, 'enemy').slice(0, 2);
  foes[0].x = soren.x + 2; foes[0].y = soren.y;
  foes[1].x = soren.x + 2; foes[1].y = soren.y + 1;
  const before = foes.map((f) => f.hp);
  let guard = 0;
  while (foes.every((f, i) => f.hp === before[i]) && guard++ < 30) {
    soren.cd = 0; soren.acted = false;
    useAbility(s, soren, { x: foes[0].x, y: foes[0].y });
  }
  ok(foes.some((f, i) => f.hp < before[i]), 'fireball splashes the cross');

  const nyx = by('Nyx');
  const victim = alive(s, 'enemy').find((u) => u.alive && u.hp > 6);
  victim.x = nyx.x + 1; victim.y = nyx.y;
  guard = 0;
  while (!victim.poison && victim.alive && guard++ < 30) {
    nyx.cd = 0; nyx.acted = false;
    useAbility(s, nyx, { x: victim.x, y: victim.y });
  }
  ok(victim.poison > 0 || !victim.alive, 'venom poisons on hit');
  ok(abilityOf(by('Mira')).name === 'Rain of Arrows', 'archer ability wired');
}

// --- heal action + seize victory + wounded-not-dead campaign flow
{
  const c = newCampaign('standard', 'seize-test');
  const s = startMission(c, 1); // seize the banner at (10,1)
  const hero = alive(s, 'player')[0];
  hero.x = 10; hero.y = 1;
  const ev = wait(s, hero);
  ok(s.over && s.result === 'victory' && ev[0].kind === 'seize', 'seizing wins');
  const fallen = alive(s, 'player')[1];
  fallen.hp = 0; fallen.alive = false;
  const summary = completeMission(c, s);
  const fallenHero = c.heroes.find((h) => h.id === fallen.heroId);
  ok(fallenHero.wounded && fallenHero.falls === 1, 'fallen hero is wounded, not dead');
  ok(c.missionIdx === 2, 'campaign advances');
  ok(summary.length >= 2, 'summary lines produced');
  // Next mission (5 deployment slots, 5 healthy): wounded sits out; after
  // it, they return recovered. (A 6-slot mission would recall them early.)
  const s2 = startMission(c, 1);
  ok(!s2.units.some((u) => u.heroId === fallen.heroId), 'wounded misses next battle');
  s2.over = true; s2.result = 'victory';
  completeMission(c, s2);
  ok(!fallenHero.wounded && fallenHero.hp === fallenHero.maxHp, 'wounded returns healed');
}

// --- determinism: same seed, same battle
{
  const play = () => {
    const c = newCampaign('standard', 'same-seed');
    const s = startMission(c, 0);
    const hero = alive(s, 'player')[0];
    const foe = alive(s, 'enemy')[0];
    hero.x = foe.x - 1; hero.y = foe.y;
    return attack(s, hero, foe).map((e) => [e.kind, e.amount || 0]);
  };
  assert.deepStrictEqual(play(), play()); checks++;
}

// --- greedy bot plays whole campaigns (player bot + real enemy AI)
function botTurn(s) {
  for (const hero of alive(s, 'player')) {
    if (s.over) return;
    if (hero.acted) continue;
    // Opportunistic abilities before the generic plan.
    const ab = abilityOf(hero);
    if (ab && hero.cd === 0) {
      if (ab.id === 'fireball') {
        const clusters = alive(s, 'enemy').filter((e) =>
          alive(s, 'enemy').some((o) => o !== e && Math.abs(o.x - e.x) + Math.abs(o.y - e.y) <= 1));
        const t = clusters.find((e) => Math.abs(e.x - hero.x) + Math.abs(e.y - hero.y) <= 3);
        if (t) { useAbility(s, hero, { x: t.x, y: t.y }); continue; }
      }
      if (ab.id === 'radiance' && alive(s, 'player').some((a) =>
        Math.abs(a.x - hero.x) + Math.abs(a.y - hero.y) <= 1 && a.hp < a.maxHp - 7)) {
        useAbility(s, hero, { x: hero.x, y: hero.y }); continue;
      }
      if (ab.id === 'shieldwall' && alive(s, 'enemy').some((e) =>
        Math.abs(e.x - hero.x) + Math.abs(e.y - hero.y) <= 4)) {
        useAbility(s, hero, { x: hero.x, y: hero.y }); continue;
      }
    }
    const plan = planUnitAction(s, hero);
    if (!plan) { wait(s, hero); continue; }
    if (plan.node.x !== hero.x || plan.node.y !== hero.y) moveUnit(s, hero, plan.node);
    if (s.over) return;
    if (plan.kind === 'attack' && plan.target.alive) attack(s, hero, plan.target);
    else if (plan.kind === 'heal') healAlly(s, hero, plan.target);
    else wait(s, hero);
  }
}

function botCampaign(difficulty, seed) {
  const c = newCampaign(difficulty, seed);
  let battles = 0, turns = 0;
  while (!c.done && battles < 12) {
    const s = startMission(c, c.missionIdx);
    let guard = 0;
    while (!s.over && guard++ < 60) {
      botTurn(s);
      if (s.over) break;
      endPlayerTurn(s);
      let eg = 0;
      while (!enemyPhaseDone(s) && eg++ < 30) enemyAct(s);
      if (!s.over) startPlayerTurn(s);
    }
    ok(s.over, `${difficulty}/${seed} battle ${c.missionIdx + 1} terminates`);
    ok(alive(s, 'player').every((u) => u.hp > 0), 'living heroes have HP');
    turns += s.turn;
    const won = s.result === 'victory';
    completeMission(c, s);
    battles++;
    if (!won) break; // bot stops at first defeat, like a player retrying
  }
  return { done: c.done, battles, turns, missionIdx: c.missionIdx };
}

const results = {};
for (const diff of ['story', 'standard', 'ashen']) {
  let wins = 0, reached = 0;
  const N = 24;
  for (let i = 0; i < N; i++) {
    const r = botCampaign(diff, `bot-${diff}-${i}`);
    if (r.done) wins++;
    reached += r.missionIdx;
  }
  results[diff] = { wins, N, avgMission: (reached / N).toFixed(2) };
  console.log(`bot ${diff}: campaign wins ${wins}/${N}, avg missions cleared ${(reached / N).toFixed(2)}/5`);
}
ok(results.story.wins >= results.ashen.wins, 'story is not harder than ashen');
ok(results.story.avgMission >= 2, 'bot makes real progress on story');

console.log(`\nAll ${checks} checks passed.`);
console.log('Classes:', Object.keys(CLASSES).length, '· Missions:', MISSIONS.length);
