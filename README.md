# Ember Banner

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/shiqixjiang/ember-banner/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/shiqixjiang/ember-banner/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

Six heroes, five battles, one banner that must not fall. A complete
turn-based tactics campaign in plain static files: no build step, no
libraries, no network requests — every figure is drawn and every chime
synthesised in code.

![Battle: movement range, terrain and the company panel](screenshots/1-battle.jpg)
![The campaign map and roster](screenshots/2-campaign.jpg)

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Any static file server pointed at `game/` works too, and `game/index.html`
plays straight from disk in a desktop browser.

## How to play

- **Campaign** — five linked battles (a ford, a banner on a hill, a ruined
  market, a bridge ambush, the Ember Court) with rout, seize-the-banner and
  defeat-the-commander objectives. Three difficulties; progress saves in
  your browser.
- **The company** — six heroes, six callings: Knight (Shield Wall), Archer
  (Rain of Arrows, range 2–3), Mage (Fireball splash, magic halves armour),
  Cleric (mend allies + Radiance), Lancer (seven-tile move, Ember Charge),
  Rogue (30% crit, Venom Fangs poison). Abilities recharge over 3 turns.
- **Combat** — each hero moves (blue tiles, terrain-priced) then acts.
  Clicking a red enemy shows a forecast: damage, hit %, crit %, and the
  counterattack you are about to eat. Archers cannot counter adjacent
  attacks; get in their face. `V` paints the enemy danger zone; clicking an
  enemy shows its personal reach.
- **Terrain** — forests and hills grant defence/avoid, forts, villages and
  shrines heal, rivers and walls block, bridges are chokepoints. The enemy
  AI pathfinds through all of it, focuses kills and healers, and holds cover.
- **Wounded, not dead** — a fallen hero misses the next battle, then returns.
  XP, levels and kills persist across the campaign. From turn 26 an ember
  storm burns everyone, harder each turn: no camping forever.
- **Keys** — arrows/WASD cursor, `Enter` confirm, `Tab` next hero, `E` end
  turn, `V` danger zone, `U` undo move, `Esc` cancel, `M` sound, `H` help.

## What's inside

- 12 unit classes (6 heroes, 6 enemies incl. two commanders), 11 terrain
  types, 6 abilities, poison/shield statuses, counterattacks, crits.
- `game/src/data.js` — classes, terrain and the five mission maps as tables.
- `game/src/engine.js` — pure rules (Dijkstra movement, forecast, AI with a
  terrain distance-field so it finds bridges); the same code the browser
  plays is exercised headlessly by the tests.
- `game/src/main.js`, `art.js`, `audio.js`, `style.css` — UI, inline-SVG
  figures, synthesized WebAudio effects, ember-particle backdrop.
- `test.mjs` — `node test.mjs` asserts movement/forecast/ability/seize/
  wounded rules, then drives 72 full campaigns with a greedy bot
  (bot campaign wins at last run: Story 23/24, Standard 7/24, Ashen 1/24 —
  the bot never retries a battle; you can).
- `main.ts` — the make.fun entrypoint: copies `game/` and `screenshots/` to
  the output directory and writes `dossier.json` via `vendor/makefun-game.ts`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
