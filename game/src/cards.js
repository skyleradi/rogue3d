// The card catalogue. Every card is data: the combat engine resolves the op list
// in order, and the card views draw name, cost, art motif and rules text from it,
// so a balance change is one entry here and never a change in two places.
//
// ops resolve against the combat context:
//   dmg v, hits n        attack damage (multiplied by strength, weak, vulnerable)
//   block v              gain block
//   draw v               draw cards
//   energy v             gain energy
//   status key v who     apply a status to 'target' (enemy) or 'self'
//   heal v               restore health
//   str v                strength up (permanent for the fight)
//   multi v              damage split over random living enemies
//   losehp v             self damage that ignores block
//   cleanse              remove all debuffs on self
//   thorns v             gain thorns

export const CARDS = {
  jab:      { name: 'Jab',        cost: 1, type: 'attack', motif: 'slash',  text: 'Deal 6 damage.', ops: [{ op: 'dmg', v: 6 }] },
  guard:    { name: 'Guard',      cost: 1, type: 'skill',  motif: 'shield', text: 'Gain 6 Block.', ops: [{ op: 'block', v: 6 }] },
  embercut: { name: 'Ember Cut',  cost: 2, type: 'attack', motif: 'flame',  text: 'Deal 11 damage. Apply 1 Vulnerable.', ops: [{ op: 'dmg', v: 11 }, { op: 'status', key: 'vulnerable', v: 1, who: 'target' }] },
  cinder:   { name: 'Cinder',     cost: 1, type: 'attack', motif: 'flame',  text: 'Deal 5 damage. Apply 2 Burn.', ops: [{ op: 'dmg', v: 5 }, { op: 'status', key: 'burn', v: 2, who: 'target' }] },
  brace:    { name: 'Brace',      cost: 1, type: 'skill',  motif: 'shield', text: 'Gain 4 Block. Draw 1.', ops: [{ op: 'block', v: 4 }, { op: 'draw', v: 1 }] },
  doubletap:{ name: 'Twin Fangs',  cost: 1, type: 'attack', motif: 'slash',  text: 'Deal 4 damage twice.', ops: [{ op: 'dmg', v: 4, hits: 2 }] },
  focus:    { name: 'Focus',      cost: 1, type: 'skill',  motif: 'eye',    text: 'Gain 2 Strength.', ops: [{ op: 'str', v: 2 }] },
  ward:     { name: 'Ward',       cost: 2, type: 'skill',  motif: 'shield', text: 'Gain 12 Block.', ops: [{ op: 'block', v: 12 }] },
  hush:     { name: 'Hush',       cost: 1, type: 'skill',  motif: 'eye',    text: 'Apply 2 Weak.', ops: [{ op: 'status', key: 'weak', v: 2, who: 'target' }] },
  flare:    { name: 'Flare',      cost: 0, type: 'skill',  motif: 'flame',  text: 'Gain 1 Energy. Draw 1. Exhaust.', ops: [{ op: 'energy', v: 1 }, { op: 'draw', v: 1 }], exhaust: true },
  ashstep:  { name: 'Ash Step',   cost: 1, type: 'skill',  motif: 'wind',   text: 'Gain 5 Block. Draw 1.', ops: [{ op: 'block', v: 5 }, { op: 'draw', v: 1 }] },
  render:   { name: 'Rend',       cost: 2, type: 'attack', motif: 'slash',  text: 'Deal 9 damage. Gain 3 Block.', ops: [{ op: 'dmg', v: 9 }, { op: 'block', v: 3 }] },
  swarm:    { name: 'Swarm',      cost: 2, type: 'attack', motif: 'spark',  text: 'Deal 3 damage 4 times at random.', ops: [{ op: 'multi', v: 3, hits: 4 }] },
  pyre:     { name: 'Pyre',       cost: 3, type: 'attack', motif: 'flame',  text: 'Deal 22 damage. Exhaust.', ops: [{ op: 'dmg', v: 22 }], exhaust: true },
  mend:     { name: 'Mend',       cost: 1, type: 'skill',  motif: 'leaf',   text: 'Heal 6. Exhaust.', ops: [{ op: 'heal', v: 6 }], exhaust: true },
  spikewall:{ name: 'Spike Wall', cost: 2, type: 'skill',  motif: 'shield', text: 'Gain 8 Block and 3 Thorns.', ops: [{ op: 'block', v: 8 }, { op: 'thorns', v: 3 }] },
  venom:    { name: 'Venom',      cost: 1, type: 'attack', motif: 'drop',   text: 'Apply 5 Burn.', ops: [{ op: 'status', key: 'burn', v: 5, who: 'target' }] },
  bulwark:  { name: 'Bulwark',    cost: 3, type: 'skill',  motif: 'shield', text: 'Gain 20 Block. Draw 2.', ops: [{ op: 'block', v: 20 }, { op: 'draw', v: 2 }] },
  echo:     { name: 'Echo',       cost: 0, type: 'skill',  motif: 'eye',    text: 'Draw 2. Exhaust.', ops: [{ op: 'draw', v: 2 }], exhaust: true },
  hammer:   { name: 'Ash Hammer', cost: 2, type: 'attack', motif: 'hammer', text: 'Deal 14 damage. Apply 2 Weak.', ops: [{ op: 'dmg', v: 14 }, { op: 'status', key: 'weak', v: 2, who: 'target' }] },
  siphon:   { name: 'Siphon',     cost: 2, type: 'attack', motif: 'drop',   text: 'Deal 8 damage. Heal 4.', ops: [{ op: 'dmg', v: 8 }, { op: 'heal', v: 4 }] },
  clear:    { name: 'Clear Mind', cost: 1, type: 'skill',  motif: 'leaf',   text: 'Remove Weak and Vulnerable. Gain 4 Block.', ops: [{ op: 'cleanse' }, { op: 'block', v: 4 }] },
  rage:     { name: 'Rage',       cost: 0, type: 'skill',  motif: 'flame',  text: 'Gain 3 Strength. Lose 3 HP.', ops: [{ op: 'str', v: 3 }, { op: 'losehp', v: 3 }] },
  quake:    { name: 'Quake',      cost: 2, type: 'attack', motif: 'hammer', text: 'Deal 7 damage to ALL enemies.', ops: [{ op: 'dmg', v: 7, all: true }] },
};

export const STARTER_DECK = [
  'jab', 'jab', 'jab', 'jab',
  'guard', 'guard', 'guard', 'guard',
  'doubletap', 'brace', 'focus', 'hush',
];

export const REWARD_POOL = Object.keys(CARDS).filter((id) => !STARTER_DECK.includes(id));

// A tempered card is the same card whose id carries a trailing '+'. The upgrade is
// one rule — it costs one less energy — so a tempered deck needs no second copy of
// the catalogue and no branch in the engine: every lookup strips the mark, then
// hands back a definition with the cheaper cost and the marked name.
export function isUpgraded(id) {
  return typeof id === 'string' && id.endsWith('+');
}

export function baseId(id) {
  return isUpgraded(id) ? id.slice(0, -1) : id;
}

export function canUpgrade(id) {
  const base = CARDS[baseId(id)];
  return !!base && base.cost > 0 && !isUpgraded(id);
}

const temperCache = new Map();

export function cardById(id) {
  const base = CARDS[baseId(id)] || CARDS.jab;
  if (!isUpgraded(id)) return base;
  if (!temperCache.has(id)) {
    temperCache.set(id, { ...base, name: `${base.name} +`, cost: Math.max(0, base.cost - 1), upgraded: true });
  }
  return temperCache.get(id);
}

export function cardCost(id) {
  return CARDS[baseId(id)] ? cardById(id).cost : 0;
}

export function plainName(id) {
  return (CARDS[baseId(id)] || CARDS.jab).name;
}
