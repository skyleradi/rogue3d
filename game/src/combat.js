// The combat engine: pure rules, no renderer. Cards, intents, statuses, block and
// energy live here; the 3D views subscribe to the events this raises, so the rules
// can be tested by playing a fight with no browser at all.
import { cardById, cardCost } from './cards.js';
import { foeById } from './enemies.js';
import { relicById } from './relics.js';

export const MAX_ENERGY = 3;
export const HAND_LIMIT = 10;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export class Combat {
  constructor({ deck, relics, encounter, rng, hp, maxHp, seedLabel }) {
    this.rng = rng;
    this.relics = (relics || []).slice();
    this.listeners = new Map();
    this.log = [];
    this.turn = 0;
    this.phase = 'player';
    this.player = { hp, maxHp, block: 0, energy: MAX_ENERGY, maxEnergy: MAX_ENERGY, statuses: {}, discount: 0 };
    this.hand = [];
    this.drawPile = rng.shuffle(deck.slice());
    this.discardPile = [];
    this.exhaustPile = [];
    this.foes = encounter.map((id, i) => {
      const def = foeById(id);
      const hpRoll = rng.range(def.hp[0], def.hp[1]);
      const foe = {
        uid: `${id}-${i}`,
        id,
        name: def.name,
        elite: !!def.elite,
        boss: !!def.boss,
        hp: hpRoll,
        maxHp: hpRoll,
        block: 0,
        statuses: {},
        art: def.art,
        moves: def.moves,
        moveIndex: rng.int(def.moves.length),
        intent: null,
        alive: true,
      };
      foe.intent = this.chooseIntent(foe);
      return foe;
    });
    this.seedLabel = seedLabel || '';
  }

  on(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, []);
    this.listeners.get(event).push(fn);
    return this;
  }

  emit(event, payload) {
    const fns = this.listeners.get(event) || [];
    for (const fn of fns) fn(payload, this);
  }

  note(text) {
    this.log.push(text);
    if (this.log.length > 60) this.log.shift();
    this.emit('log', text);
  }

  // ---- intent ----
  chooseIntent(foe) {
    const options = foe.moves;
    const total = options.reduce((sum, m) => sum + (m.w || 1), 0);
    let roll = this.rng.next() * total;
    let chosen = options[0];
    for (const m of options) {
      roll -= m.w || 1;
      if (roll <= 0) {
        chosen = m;
        break;
      }
    }
    return chosen;
  }

  intentDamage(foe) {
    const move = foe.intent;
    if (!move || move.intent !== 'attack') return 0;
    const strength = foe.statuses.str || 0;
    const weak = foe.statuses.weak ? 0.75 : 1;
    const vuln = this.player.statuses.vulnerable ? 1.5 : 1;
    return Math.max(0, Math.floor((move.dmg + strength) * weak * vuln));
  }

  // ---- draw ----
  drawCards(n) {
    for (let i = 0; i < n; i++) {
      if (this.hand.length >= HAND_LIMIT) {
        this.note('Hand is full: the draw is burned.');
        break;
      }
      if (this.drawPile.length === 0) {
        if (this.discardPile.length === 0) break;
        this.drawPile = this.rng.shuffle(this.discardPile);
        this.discardPile = [];
        this.note('Reshuffled the discard into the draw pile.');
        this.emit('reshuffle', {});
      }
      const cardId = this.drawPile.pop();
      this.hand.push({ cardId, uid: `${cardId}-${this.rng.int(1e9)}` });
      this.emit('draw', { cardId });
    }
    this.emit('hand', this.hand);
  }

  discardHand() {
    for (const card of this.hand) this.discardPile.push(card.cardId);
    this.hand = [];
  }

  // ---- status helpers ----
  addStatus(unit, key, amount) {
    if (!unit) return;
    unit.statuses[key] = (unit.statuses[key] || 0) + amount;
    this.emit('status', { unit, key, amount });
  }

  damageUnit(unit, amount, source) {
    if (!unit || amount <= 0) return 0;
    let left = amount;
    const absorbed = Math.min(unit.block || 0, left);
    if (absorbed > 0) {
      unit.block -= absorbed;
      left -= absorbed;
      this.emit('blocked', { unit, absorbed });
    }
    if (left > 0) {
      unit.hp = Math.max(0, unit.hp - left);
      this.emit('damage', { unit, amount: left, source });
      if (unit.statuses.thorns && source === 'player-attack' && unit !== this.player) {
        this.damageUnit(this.player, unit.statuses.thorns, 'thorns');
      }
      if (unit === this.player && unit.hp <= 0) {
        this.phase = 'over';
        this.emit('defeat', {});
      }
      if (unit !== this.player && unit.hp <= 0) {
        unit.alive = false;
        this.note(`${unit.name} falls.`);
        this.emit('foeDeath', { unit });
        this.runRelicHook('foeKilled');
        if (this.foes.every((f) => !f.alive)) {
          this.phase = 'won';
          this.emit('victory', {});
        }
      }
    }
    this.emit('hp', { unit });
    return left;
  }

  heal(unit, amount) {
    if (!unit) return;
    const before = unit.hp;
    unit.hp = clamp(unit.hp + amount, 0, unit.maxHp);
    if (unit.hp > before) this.emit('heal', { unit, amount: unit.hp - before });
    this.emit('hp', { unit });
  }

  runRelicHook(hook) {
    for (const relicId of this.relics) {
      const relic = relicById(relicId);
      if (relic && relic.hook === hook) {
        for (const op of relic.ops) this.applyOp(op, { target: this.foes.find((f) => f.alive) });
      }
    }
  }

  // ---- ops ----
  applyOp(op, ctx) {
    const target = ctx.target;
    switch (op.op) {
      case 'dmg': {
        const hits = op.hits || 1;
        if (op.all) {
          for (const foe of this.foes.filter((f) => f.alive)) {
            for (let h = 0; h < hits; h++) this.hitFoe(foe, op.v);
          }
        } else if (target && target.alive) {
          for (let h = 0; h < hits; h++) this.hitFoe(target, op.v);
        }
        break;
      }
      case 'multi': {
        const hits = op.hits || 1;
        for (let h = 0; h < hits; h++) {
          const living = this.foes.filter((f) => f.alive);
          if (living.length === 0) break;
          this.hitFoe(this.rng.pick(living), op.v);
        }
        break;
      }
      case 'block': {
        const who = ctx.self || this.player;
        who.block = (who.block || 0) + op.v;
        this.emit('blockGain', { unit: who, amount: op.v });
        break;
      }
      case 'draw':
        this.drawCards(op.v);
        break;
      case 'energy':
        this.player.energy += op.v;
        this.emit('energy', this.player.energy);
        break;
      case 'heal':
        this.heal(this.player, op.v);
        break;
      case 'losehp':
        this.damageUnit(this.player, op.v, 'self');
        break;
      case 'str': {
        const who = ctx.self || this.player;
        this.addStatus(who, 'str', op.v);
        break;
      }
      case 'thorns': {
        const bonus = this.relics.includes('glassnail') ? 2 : 1;
        this.addStatus(this.player, 'thorns', op.v * bonus);
        break;
      }
      case 'cleanse':
        delete this.player.statuses.weak;
        delete this.player.statuses.vulnerable;
        this.emit('status', { unit: this.player, key: 'cleanse', amount: 0 });
        break;
      case 'status': {
        const who = op.who === 'player' ? this.player : target;
        this.addStatus(who, op.key, op.v);
        break;
      }
      case 'discount':
        this.player.discount += op.v;
        break;
      case 'bonusDraw':
        this.player.bonusDraw = (this.player.bonusDraw || 0) + op.v;
        break;
      case 'thornsBonus':
        break;
      default:
        break;
    }
  }

  hitFoe(foe, base) {
    const strength = this.player.statuses.str || 0;
    const weak = this.player.statuses.weak ? 0.75 : 1;
    const vuln = foe.statuses.vulnerable ? 1.5 : 1;
    const dmg = Math.max(1, Math.floor((base + strength) * weak * vuln));
    this.damageUnit(foe, dmg, 'player-attack');
    return dmg;
  }

  // ---- turn flow ----
  start() {
    this.turn = 1;
    this.note(`Encounter: ${this.foes.map((f) => f.name).join(', ')}.`);
    this.firstTurn = true;
    this.beginPlayerTurn();
  }

  beginPlayerTurn() {
    this.phase = 'player';
    this.player.block = 0;
    this.player.energy = this.player.maxEnergy;
    this.player.discount = 0;
    this.tickStatuses(this.player, 'player');
    // Combat-start relics land after block is wiped for the turn, or a relic that
    // grants Block would be erased by the very reset that opens the fight.
    if (this.firstTurn) {
      this.firstTurn = false;
      this.runRelicHook('combatStart');
    }
    this.runRelicHook('turnStart');
    this.drawCards(5 + (this.player.bonusDraw || 0));
    this.emit('turnStart', { turn: this.turn });
    this.emit('energy', this.player.energy);
  }

  tickStatuses(unit, who) {
    if (unit.statuses.vulnerable) unit.statuses.vulnerable -= 1;
    if (unit.statuses.weak) unit.statuses.weak -= 1;
    if (unit.statuses.burn && who === 'foe') {
      /* burn ticks at the foe's own turn end, handled in enemyTurn */
    }
    for (const key of Object.keys(unit.statuses)) {
      if (unit.statuses[key] <= 0) delete unit.statuses[key];
    }
  }

  cardCostNow(cardId) {
    const base = cardCost(cardId);
    return Math.max(0, base - (this.player.discount || 0));
  }

  canPlay(index) {
    const card = this.hand[index];
    if (!card || this.phase !== 'player') return false;
    return this.player.energy >= this.cardCostNow(card.cardId);
  }

  playCard(index, targetIndex = 0) {
    if (!this.canPlay(index)) return false;
    const entry = this.hand[index];
    const def = cardById(entry.cardId);
    const cost = this.cardCostNow(entry.cardId);
    this.player.energy -= cost;
    const living = this.foes.filter((f) => f.alive);
    const target = def.ops.some((op) => op.all) ? living[0] : living[Math.min(targetIndex, living.length - 1)] || living[0];
    this.hand.splice(index, 1);
    // A card that says Exhaust leaves the fight: it goes to the exhaust pile, not
    // the discard, so the reshuffle never hands it back. Reading the flag here is
    // what makes the printed word true.
    if (def.exhaust) {
      this.exhaustPile.push(entry.cardId);
      this.note(`${def.name} burns out of the deck for this fight.`);
    } else {
      this.discardPile.push(entry.cardId);
    }
    this.note(`Played ${def.name}${cost ? ` (${cost})` : ''}.`);
    this.emit('cardPlayed', { cardId: entry.cardId, def, target });
    for (const op of def.ops) this.applyOp(op, { target, self: this.player });
    this.emit('energy', this.player.energy);
    this.emit('hand', this.hand);
    return true;
  }

  endTurn() {
    if (this.phase !== 'player') return;
    this.phase = 'enemy';
    this.emit('turnEnd', { turn: this.turn });
    this.discardHand();
    this.emit('hand', this.hand);
    this.enemyTurn();
  }

  enemyTurn() {
    for (const foe of this.foes) {
      if (!foe.alive || this.phase === 'over') continue;
      foe.block = 0;
      const move = foe.intent;
      this.emit('foeAct', { foe, move });
      if (move.intent === 'attack') {
        const hits = move.hits || 1;
        for (let h = 0; h < hits; h++) {
          if (this.player.hp <= 0) break;
          const strength = foe.statuses.str || 0;
          const weak = foe.statuses.weak ? 0.75 : 1;
          const vuln = this.player.statuses.vulnerable ? 1.5 : 1;
          const dmg = Math.max(1, Math.floor((move.dmg + strength) * weak * vuln));
          this.damageUnit(this.player, dmg, 'foe');
          const thorns = this.player.statuses.thorns || 0;
          if (thorns > 0) this.damageUnit(foe, thorns, 'thorns');
        }
      } else if (move.ops) {
        for (const op of move.ops) {
          if (op.op === 'block') {
            foe.block = (foe.block || 0) + op.v;
            this.emit('blockGain', { unit: foe, amount: op.v });
          } else if (op.op === 'str' || op.op === 'thorns') {
            this.addStatus(foe, op.op, op.v);
          } else {
            this.applyOp(op, { target: this.player, self: foe });
          }
        }
      }
      if (foe.statuses.burn) {
        const burn = foe.statuses.burn;
        this.damageUnit(foe, burn, 'burn');
        foe.statuses.burn = Math.max(0, burn - 1);
        if (foe.statuses.burn === 0) delete foe.statuses.burn;
      }
      this.tickStatuses(foe, 'foe');
      foe.intent = this.chooseIntent(foe);
      this.emit('intent', { foe });
    }
    if (this.phase === 'over') return;
    this.turn += 1;
    this.beginPlayerTurn();
  }

  snapshot() {
    return {
      turn: this.turn,
      phase: this.phase,
      player: this.player,
      hand: this.hand,
      draw: this.drawPile.length,
      discard: this.discardPile.length,
      exhaust: this.exhaustPile.length,
      foes: this.foes,
      log: this.log.slice(-8),
    };
  }
}
