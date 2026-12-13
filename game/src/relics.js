// Relics are quiet rules that bend a run: each hooks one event the combat engine
// raises, so a relic costs a line of data and no branch inside the engine.
export const RELICS = {
  emberheart: { name: 'Ember Heart', text: 'At the start of each combat, gain 1 Strength.', hook: 'combatStart', ops: [{ op: 'str', v: 1 }] },
  ironleaf:   { name: 'Iron Leaf', text: 'At the start of each combat, gain 6 Block.', hook: 'combatStart', ops: [{ op: 'block', v: 6 }] },
  cinderloop: { name: 'Cinder Loop', text: 'The first card you play each turn costs 1 less.', hook: 'turnStart', ops: [{ op: 'discount', v: 1 }] },
  ashledger:  { name: 'Ash Ledger', text: 'Draw 1 extra card each turn.', hook: 'turnStart', ops: [{ op: 'bonusDraw', v: 1 }] },
  bonecharm:  { name: 'Bone Charm', text: 'Whenever an enemy dies, heal 4.', hook: 'foeKilled', ops: [{ op: 'heal', v: 4 }] },
  glassnail: { name: 'Glass Nail', text: 'Thorns you gain are doubled.', hook: 'thorns', ops: [{ op: 'thornsBonus', v: 1 }] },
  emberloop:  { name: 'Ember Loop', text: 'Gain 1 Energy at the start of every turn.', hook: 'turnStart', ops: [{ op: 'energy', v: 1 }] },
  woundknot:  { name: 'Wound Knot', text: 'Every foe you kill grants 1 Strength.', hook: 'foeKilled', ops: [{ op: 'str', v: 1 }] },
  coldiron:   { name: 'Cold Iron', text: 'At the start of each combat, gain 10 Block.', hook: 'combatStart', ops: [{ op: 'block', v: 10 }] },
};

export const RELIC_POOL = Object.keys(RELICS);

export function relicById(id) {
  return RELICS[id];
}
