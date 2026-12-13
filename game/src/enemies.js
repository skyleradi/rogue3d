// Every foe telegraphs its next move before it lands: a player should lose to a
// plan they could see, never to a surprise. A move's `intent` picks the badge the
// view shows (blade, shield, up-arrow, down-arrow, or a question mark for the
// unknown), and `dmg`/`hits` are what the badge adds up after the player's debuffs.
//
// art describes a procedural body: the renderer builds it from these numbers, so
// each foe reads as its own silhouette without a single image file.

export const FOES = {
  cindermite: {
    name: 'Cinder Mite', hp: [14, 18], art: { shape: 'mite', kind: 'imp', color: 0xff7a3d, glow: 0xffb066, size: 0.85, eyes: 2, horns: 0 },
    moves: [
      { id: 'nip', name: 'Nip', intent: 'attack', dmg: 5, hits: 1, w: 4 },
      { id: 'scuttle', name: 'Scuttle', intent: 'defend', block: 5, w: 2 },
      { id: 'gnaw', name: 'Gnaw', intent: 'attack', dmg: 3, hits: 2, w: 2 },
    ],
  },
  ashhound: {
    name: 'Ash Hound', hp: [26, 32], art: { shape: 'hound', kind: 'beast', color: 0x8a6a55, glow: 0xffa04a, size: 1.15, eyes: 3, horns: 0 },
    moves: [
      { id: 'bite', name: 'Bite', intent: 'attack', dmg: 9, hits: 1, w: 3 },
      { id: 'howl', name: 'Howl', intent: 'buff', ops: [{ op: 'str', v: 2 }], w: 1 },
      { id: 'maul', name: 'Maul', intent: 'attack', dmg: 5, hits: 2, w: 2 },
    ],
  },
  glasssentry: {
    name: 'Glass Sentry', hp: [34, 40], art: { shape: 'sentry', kind: 'sentry', color: 0x7fd8e6, glow: 0xd8fbff, size: 1.2, eyes: 1, horns: 2 },
    moves: [
      { id: 'sweep', name: 'Sweep', intent: 'attack', dmg: 10, hits: 1, w: 3 },
      { id: 'shell', name: 'Prism Shell', intent: 'defend', block: 10, w: 2 },
      { id: 'reflect', name: 'Reflect', intent: 'buff', ops: [{ op: 'thorns', v: 3 }], w: 1 },
    ],
  },
  emberwisp: {
    name: 'Ember Wisp', hp: [20, 24], art: { shape: 'wisp', kind: 'wisp', color: 0xffc94d, glow: 0xfff0a0, size: 1.0, eyes: 2, horns: 0 },
    moves: [
      { id: 'flash', name: 'Flash', intent: 'debuff', ops: [{ op: 'status', key: 'weak', v: 1, who: 'player' }], w: 2 },
      { id: 'spark', name: 'Spark', intent: 'attack', dmg: 7, hits: 1, w: 3 },
      { id: 'kindle', name: 'Kindle', intent: 'buff', ops: [{ op: 'str', v: 1 }], w: 1 },
    ],
  },
  rustmarionette: {
    name: 'Rust Marionette', hp: [30, 36], art: { shape: 'marionette', kind: 'puppet', color: 0xa8603c, glow: 0xff9a55, size: 1.05, eyes: 2, horns: 1 },
    moves: [
      { id: 'strings', name: 'Strings', intent: 'debuff', ops: [{ op: 'status', key: 'vulnerable', v: 2, who: 'player' }], w: 1 },
      { id: 'jerk', name: 'Jerk', intent: 'attack', dmg: 6, hits: 2, w: 3 },
      { id: 'wind', name: 'Wind Up', intent: 'unknown', ops: [{ op: 'str', v: 4 }], w: 1 },
    ],
  },
  hollowmonk: {
    name: 'Hollow Monk', hp: [42, 48], art: { shape: 'monk', kind: 'mage', color: 0x6b6f9c, glow: 0x9fb4ff, size: 1.1, eyes: 0, horns: 0 },
    moves: [
      { id: 'strike', name: 'Palm', intent: 'attack', dmg: 8, hits: 2, w: 3 },
      { id: 'meditate', name: 'Meditate', intent: 'buff', block: 12, ops: [{ op: 'block', v: 12 }], w: 2 },
      { id: 'karma', name: 'Karma', intent: 'attack', dmg: 4, hits: 3, w: 1 },
    ],
  },
  slagwarden: {
    name: 'Slag Warden', elite: true, hp: [64, 72], art: { shape: 'warden', kind: 'knight', color: 0xd2603f, glow: 0xffd08a, size: 1.3, eyes: 4, horns: 2 },
    moves: [
      { id: 'cleave', name: 'Cleave', intent: 'attack', dmg: 13, hits: 1, w: 3 },
      { id: 'quench', name: 'Quench', intent: 'defend', block: 14, w: 2 },
      { id: 'forge', name: 'Forge', intent: 'buff', ops: [{ op: 'str', v: 3 }, { op: 'block', v: 6 }], w: 2 },
    ],
  },
  twinbell: {
    name: 'Twin Bell', elite: true, hp: [70, 78], art: { shape: 'bell', kind: 'bell', color: 0xb08a4a, glow: 0xffe08a, size: 1.1, eyes: 2, horns: 3 },
    moves: [
      { id: 'toll', name: 'Toll', intent: 'attack', dmg: 6, hits: 3, w: 3 },
      { id: 'peal', name: 'Peal', intent: 'debuff', ops: [{ op: 'status', key: 'weak', v: 2, who: 'player' }, { op: 'status', key: 'vulnerable', v: 2, who: 'player' }], w: 1 },
      { id: 'swing', name: 'Swing', intent: 'attack', dmg: 16, hits: 1, w: 2 },
    ],
  },
  ashencrown: {
    name: 'The Ashen Crown', boss: true, hp: [150, 160], art: { shape: 'crown', kind: 'king', color: 0x8f3f5a, glow: 0xff9ad0, size: 1.2, eyes: 5, horns: 4 },
    moves: [
      { id: 'edict', name: 'Edict', intent: 'attack', dmg: 14, hits: 1, w: 2 },
      { id: 'coronet', name: 'Coronet', intent: 'defend', block: 18, w: 2 },
      { id: 'ashfall', name: 'Ashfall', intent: 'attack', dmg: 7, hits: 3, w: 2 },
      { id: 'censure', name: 'Censure', intent: 'debuff', ops: [{ op: 'status', key: 'weak', v: 2, who: 'player' }, { op: 'status', key: 'vulnerable', v: 2, who: 'player' }], w: 1 },
      { id: 'reign', name: 'Reign', intent: 'buff', ops: [{ op: 'str', v: 4 }], w: 1 },
    ],
  },
};

export const ENCOUNTERS = {
  act1: [['cindermite', 'cindermite'], ['ashhound'], ['cindermite', 'ashhound'], ['emberwisp', 'cindermite']],
  act2: [['glasssentry'], ['rustmarionette', 'emberwisp'], ['ashhound', 'ashhound'], ['hollowmonk']],
  act3: [['hollowmonk', 'glasssentry'], ['rustmarionette', 'rustmarionette'], ['emberwisp', 'emberwisp', 'emberwisp']],
  elite: [['slagwarden'], ['twinbell']],
  boss: [['ashencrown']],
};

export function foeById(id) {
  return FOES[id];
}
