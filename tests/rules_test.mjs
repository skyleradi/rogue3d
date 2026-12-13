// Rules audit for Emberdeck, run with no browser: node tests/rules_test.mjs: the combat engine is pure, so a
// fight can be played to the end in node. Three things are measured rather than
// assumed:
//   1. a card marked Exhaust leaves the fight (exhaust pile, never reshuffled)
//   2. a tempered card is cheaper and still resolves its ops
//   3. over many fights the deck is conserved: hand + draw + discard + exhaust
//      always equals the deck the run built. A card that is played, exhausted or
//      reshuffled must never be cloned or lost.
import { Combat } from '../game/src/combat.js';
import { makeRng } from '../game/src/rng.js';
import { STARTER_DECK, cardById, cardCost } from '../game/src/cards.js';
import { ENCOUNTERS } from '../game/src/enemies.js';
import { RELIC_POOL } from '../game/src/relics.js';

const out = { exhaust: null, temper: null, conservation: null, relics: null };

// ---- 1 + 2: forced hand, single card -------------------------------------------
{
  const c = new Combat({ deck: ['flare', 'mend', 'jab'], relics: [], encounter: ['cindermite'], rng: makeRng(11), hp: 70, maxHp: 70 });
  c.hand = [{ cardId: 'flare', uid: 'a' }];
  c.player.energy = 3;
  const ok = c.playCard(0, 0);
  out.exhaust = { played: ok, exhaustPile: c.exhaustPile.slice(), discardPile: c.discardPile.slice(), energyAfter: c.player.energy, exhausted: c.exhaustPile.includes('flare'), discarded: c.discardPile.includes('flare') };

  const c2 = new Combat({ deck: ['jab', 'jab+'], relics: [], encounter: ['cindermite'], rng: makeRng(12), hp: 70, maxHp: 70 });
  c2.hand = [{ cardId: 'jab+', uid: 'b' }];
  c2.player.energy = 3;
  const before = c2.foes[0].hp;
  c2.playCard(0, 0);
  out.temper = { plainCost: cardCost('jab'), temperedCost: cardCost('jab+'), name: cardById('jab+').name, damageDealt: before - c2.foes[0].hp, energyLeft: c2.player.energy };
}

// ---- 3: many fights, deck conservation + no thrown errors ----------------------
{
  const encounters = [...ENCOUNTERS.act1, ...ENCOUNTERS.act2, ...ENCOUNTERS.act3, ...ENCOUNTERS.elite, ...ENCOUNTERS.boss];
  let fights = 0;
  let violations = 0;
  let cardsPlayed = 0;
  let exhaustedTotal = 0;
  let wins = 0;
  const problems = [];
  for (let seed = 1; seed <= 200; seed++) {
    const deck = STARTER_DECK.concat(['pyre', 'flare', 'echo', 'mend']).map((id) => (seed % 3 === 0 && id !== 'flare' ? `${id}+` : id));
    const relics = [RELIC_POOL[seed % RELIC_POOL.length]];
    const enc = encounters[seed % encounters.length];
    const c = new Combat({ deck, relics, encounter: enc, rng: makeRng(seed), hp: 70, maxHp: 70 });
    const expect = c.drawPile.length;
    try {
      c.start();
      let guard = 0;
      while (c.phase !== 'won' && c.phase !== 'over' && guard++ < 400) {
        let played = false;
        for (let i = 0; i < c.hand.length; i++) {
          if (c.canPlay(i)) {
            c.playCard(i, c.foes.findIndex((f) => f.alive));
            cardsPlayed++;
            played = true;
            break;
          }
        }
        const held = c.hand.length + c.drawPile.length + c.discardPile.length + c.exhaustPile.length;
        if (held !== expect) {
          violations++;
          if (problems.length < 5) problems.push({ seed, phase: c.phase, held, expect, played });
        }
        if (!played) c.endTurn();
      }
      if (c.phase === 'won') wins++;
      exhaustedTotal += c.exhaustPile.length;
    } catch (err) {
      violations++;
      if (problems.length < 5) problems.push({ seed, error: String(err).slice(0, 120) });
    }
    fights++;
  }
  out.conservation = { fights, deckSize: 16, violations, cardsPlayed, exhaustedTotal, wins, problems };
}

// ---- 4: relics fire -------------------------------------------------------------
{
  const c = new Combat({ deck: ['jab'], relics: ['emberloop', 'coldiron', 'woundknot'], encounter: ['cindermite', 'cindermite'], rng: makeRng(7), hp: 70, maxHp: 70 });
  c.start();
  out.relics = { energyAtTurnStart: c.player.energy, maxEnergy: c.player.maxEnergy, blockAtStart: c.player.block, strBefore: c.player.statuses.str || 0 };
}

console.log(JSON.stringify(out, null, 2));
const bad = out.conservation.violations > 0 || out.exhaust.discarded || !out.exhaust.exhausted || out.temper.temperedCost !== 0;
process.exit(bad ? 1 : 0);
