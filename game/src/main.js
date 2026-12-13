// The run itself: which screen is up, what a click means, and how a fight ends.
// Every other module is a tool this file points at the current screen; the rules of
// a fight live in combat.js, never here.
import { THREE } from './three-bridge.js';
import { Stage } from './stage.js';
import { HandView } from './cardview.js';
import { FoeView } from './foeview.js';
import { MapView } from './mapview.js';
import { Fx } from './fx.js';
import { Audio } from './audio.js';
import { Ui } from './ui.js';
import { Combat } from './combat.js';
import { buildMap, nodeById, roomLabel } from './mapgen.js';
import { STARTER_DECK, REWARD_POOL, cardById, canUpgrade } from './cards.js';
import { ENCOUNTERS } from './enemies.js';
import { RELIC_POOL, relicById } from './relics.js';
import { makeRng } from './rng.js';

const START_HP = 70;
const ACT_POOL = { 1: 'act1', 2: 'act2', 3: 'act3' };

class Game {
  constructor() {
    this.stage = new Stage(document.getElementById('scene'));
    this.fx = new Fx(this.stage);
    this.audio = new Audio();
    this.ui = new Ui();
    this.handView = new HandView(this.stage, this.fx, (i) => this.playCard(i));
    this.foeView = new FoeView(this.stage, this.fx);
    this.mapView = new MapView(this.stage, this.fx, (id) => this.travel(id));
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.mode = 'title';
    this.targetIndex = 0;
    this.combat = null;
    this.run = null;
    this.ui.onStart(() => this.newRun());
    this.ui.onEndTurn(() => this.endTurn());
    this.ui.onSkipReward(() => this.resumeMap());
    this.ui.onDeck(() => this.toggleDeck());
    this.wireInput();
    this.last = performance.now();
    this.tick = this.tick.bind(this);
    requestAnimationFrame(this.tick);
    this.ui.setHint('Deck builder · read the intents');
  }

  wireInput() {
    const canvas = this.stage.canvas;
    canvas.addEventListener('pointermove', (e) => this.onMove(e));
    canvas.addEventListener('pointerdown', (e) => this.onClick(e));
    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  newRun(seed) {
    this.seed = seed || (Date.now() % 100000);
    this.rng = makeRng(this.seed);
    this.run = {
      hp: START_HP,
      maxHp: START_HP,
      gold: 0,
      deck: STARTER_DECK.slice(),
      relics: [],
      floor: 0,
      map: buildMap(this.seed),
      currentId: null,
      nodesCleared: 0,
      kills: 0,
    };
    this.run.currentId = this.run.map.start;
    nodeById(this.run.map, this.run.currentId).visited = true;
    this.ui.hideTitle();
    this.ui.hideOver();
    this.ui.hideReward();
    this.ui.setRelics(this.run.relics);
    this.ui.setDeckCount(this.run.deck.length);
    this.ui.hideDeck();
    this.ui.setStatus(this.run.statuses || {});
    this.ui.setHint('Choose a room on the road');
    this.goMap();
    this.audio.play('map');
  }

  goMap() {
    this.mode = 'map';
    this.combat = null;
    this.handView.clear();
    this.handView.hide();
    this.foeView.clear();
    this.mapView.show();
    this.handView.setPiles(0, 0);
    const node = nodeById(this.run.map, this.run.currentId);
    const reachable = node ? node.next : [];
    this.mapView.build(this.run.map, this.run.currentId, reachable);
    this.ui.setRun({ hp: this.run.hp, maxHp: this.run.maxHp, floor: this.run.floor, gold: this.run.gold, seed: this.seed });
    this.ui.setEnergy(0, 3);
    this.ui.setDeckCount(this.run.deck.length);
    this.ui.setStatus({});
    this.ui.setEndTurn(false, 'End Turn');
    this.ui.setCombatUI(false);
    this.ui.setLog([`Floor ${this.run.floor} · ${this.run.hp} HP`, ...this.run.relics.map((r) => `Relic: ${(relicById(r) || { name: r }).name}`)]);
    this.stage.moveCamera([0, 13.9, 8.1], [0, 0.25, -5.4], 0.9);
  }

  travel(nodeId) {
    const node = nodeById(this.run.map, nodeId);
    if (!node) return;
    const current = nodeById(this.run.map, this.run.currentId);
    if (current && !current.next.includes(nodeId)) return;
    this.run.currentId = nodeId;
    node.visited = true;
    this.run.floor = node.row + 1;
    this.audio.play('click');
    if (node.type === 'rest') {
      // A rest is a decision, not a gift: mend now, or spend the stop on the deck.
      const healed = Math.min(this.run.maxHp - this.run.hp, Math.round(this.run.maxHp * 0.3));
      this.ui.showOptions('Ember Rest', `The coals are warm. Heal <b>${healed} HP</b>, or stay and temper a card — one energy cheaper for the rest of the run.`, [
        { key: 'mend', name: 'Mend', tag: 'heal', text: `Recover ${healed} HP now.`, seal: '❧' },
        { key: 'temper', name: 'Temper', tag: 'upgrade', text: 'Choose a card in the deck. It costs 1 less energy, forever.', seal: '✧' },
      ], (key) => {
        if (key === 'mend') {
          this.run.hp += healed;
          this.ui.setRun({ hp: this.run.hp, maxHp: this.run.maxHp, floor: this.run.floor, gold: this.run.gold });
          this.ui.flashBanner(`+${healed} HP`);
          this.resumeMap();
        } else {
          this.showTemper();
        }
      }, () => this.resumeMap());
      return;
    }
    if (node.type === 'shop') {
      // Gold only means something if it buys: the peddler keeps three cards, a
      // relic and a grindstone, and none of them are free.
      const stock = this.rng.pick3(REWARD_POOL).slice();
      const relicPool = RELIC_POOL.filter((r) => !this.run.relics.includes(r));
      this.shop = {
        cards: stock,
        relic: relicPool.length ? this.rng.pick(relicPool) : null,
        cardPrice: 42 + this.run.floor * 3,
        relicPrice: 96,
        removePrice: 58,
      };
      this.openShop();
      return;
    }
    if (node.type === 'chest') {
      const pool = RELIC_POOL.filter((r) => !this.run.relics.includes(r));
      if (pool.length) {
        const relicId = this.rng.pick(pool);
        this.run.relics.push(relicId);
        this.ui.setRelics(this.run.relics);
        const relic = relicById(relicId);
        this.ui.showOptions('Cache', `You break the seal on <b>${relic.name}</b>.`, [
          { key: 'take', name: relic.name, tag: 'relic', text: relic.text, seal: '◆' },
        ], () => this.resumeMap(), () => this.resumeMap());
      } else {
        this.resumeMap();
      }
      return;
    }
    const act = node.row >= 10 ? 3 : node.row >= 6 ? 2 : 1;
    let encounter;
    if (node.type === 'boss') encounter = ENCOUNTERS.boss[0];
    else if (node.type === 'elite') encounter = this.rng.pick(ENCOUNTERS.elite);
    else encounter = this.rng.pick(ENCOUNTERS[ACT_POOL[act]]);
    this.startCombat(encounter, node);
  }

  startCombat(encounter, node) {
    this.mode = 'combat';
    this.mapView.hide();
    this.targetIndex = 0;
    const rng = makeRng(this.seed + this.run.floor * 977 + node.row);
    this.combat = new Combat({
      deck: this.run.deck,
      relics: this.run.relics,
      encounter,
      rng,
      hp: this.run.hp,
      maxHp: this.run.maxHp,
      seedLabel: String(this.seed),
    });
    this.foeView.damageFn = (foe) => this.combat.intentDamage(foe);
    this.foeView.build(this.combat.foes);
    this.foeView.setTarget(this.combat.foes[0].uid);
    this.handView.show();
    // Tall silhouettes (the boss) need the camera to pull back, or the intent
    // badge sits above the top edge of the frame where nobody can read it.
    const tall = Math.max(0, this.foeView.maxTop - 2.5);
    this.stage.moveCamera([0, 3.15 + tall * 0.62, 7.85 + tall * 0.95], [0, 1.92 + tall * 0.5, -0.9], 0.8);
    this.ui.setHint(node.type === 'elite' ? 'Elite · break it before it breaks you' : node.type === 'boss' ? 'The Ashen Crown' : 'Click a foe to aim · 1–9 to play');
    this.ui.setEndTurn(true, 'End Turn');
    this.ui.setCombatUI(true);

    const c = this.combat;
    c.on('hand', (hand) => {
      this.handView.setDiscount(c.player.discount || 0);
      this.handView.build(hand, c.player.energy);
      this.handView.setPiles(c.drawPile.length, c.discardPile.length);
      this.ui.setPiles({ draw: c.drawPile.length, discard: c.discardPile.length, exhaust: c.exhaustPile.length });
    });
    c.on('energy', (n) => {
      this.ui.setEnergy(n, c.player.maxEnergy);
      this.handView.setDiscount(c.player.discount || 0);
      this.handView.build(c.hand, n);
    });
    c.on('log', () => this.ui.setLog(c.log.slice(-8)));
    c.on('hp', ({ unit }) => {
      if (unit === c.player) {
        this.run.hp = c.player.hp;
        this.ui.setRun({ hp: c.player.hp, maxHp: c.player.maxHp, floor: this.run.floor, gold: this.run.gold });
      }
      this.foeView.refresh();
    });
    c.on('damage', ({ unit, amount }) => {
      if (unit === c.player) {
        this.fx.burst(new THREE.Vector3(0, 1.1, 4.2), 0xff5a4a, 22, 0.8);
        this.audio.play('hit');
        this.camShake = 0.28;
      } else {
        this.foeView.hit(unit.uid, amount);
        this.audio.play('hit');
      }
    });
    c.on('blocked', ({ unit, absorbed }) => {
      if (unit === c.player) this.audio.play('block');
    });
    c.on('blockGain', ({ unit }) => {
      if (unit === c.player) this.fx.floatNumber(new THREE.Vector3(0, 1.5, 4.0), `+${unit.block}`, 'block');
      this.foeView.refresh();
    });
    c.on('heal', ({ unit, amount }) => {
      if (unit === c.player) this.fx.floatNumber(new THREE.Vector3(0, 1.5, 4.0), `+${amount}`, 'heal');
      else this.foeView.heal(unit.uid, amount);
    });
    c.on('draw', () => this.audio.play('draw'));
    c.on('cardPlayed', ({ def, target }) => {
      this.audio.play('card');
      const from = new THREE.Vector3(0, 1.2, 4.4);
      const to = this.foeView.foes.find((f) => f.foe.uid === (target && target.uid));
      if (to) this.fx.burst(to.root.position.clone().setY(1.2), def.type === 'attack' ? 0xffa060 : 0x8fbaff, 14, 0.7);
      else this.fx.burst(from, 0x9f8fff, 10, 0.5);
    });
    c.on('foeAct', ({ foe, move }) => {
      this.foeView.lunge(foe.uid, (this.foeView.foes.findIndex((f) => f.foe.uid === foe.uid) - 1) * -0.2);
      this.audio.play('click');
    });
    c.on('foeDeath', ({ unit }) => {
      this.run.kills += 1;
      this.foeView.refresh();
    });
    c.on('turnStart', ({ turn }) => {
      this.ui.flashBanner(turn === 1 ? 'Your Turn' : `Turn ${turn}`);
      this.audio.play('turn');
      this.ui.setEndTurn(true, 'End Turn');
      this.ui.setLog(c.log.slice(-8));
    });
    c.on('turnEnd', () => this.ui.setEndTurn(false, 'Enemies…'));
    c.on('victory', () => this.onVictory());
    c.on('defeat', () => this.onDefeat());
    c.on('intent', () => this.foeView.refresh());
    c.on('status', () => {
      this.ui.setStatus(c.player.statuses);
      this.foeView.refresh();
    });

    c.start();
    this.ui.setStatus(c.player.statuses);
    this.ui.setDeckCount(this.run.deck.length);
  }

  playCard(index) {
    if (this.mode !== 'combat' || !this.combat) return;
    if (this.combat.phase !== 'player') return;
    const ok = this.combat.playCard(index, this.targetIndex);
    if (!ok) {
      this.audio.play('block');
      this.ui.flashBanner('Not enough energy');
    }
    this.foeView.refresh();
  }

  endTurn() {
    if (this.mode !== 'combat' || !this.combat) return;
    if (this.combat.phase !== 'player') return;
    this.handView.setHover(-1);
    this.combat.endTurn();
  }

  onVictory() {
    const node = nodeById(this.run.map, this.run.currentId);
    const goldGain = node.type === 'boss' ? 100 : node.type === 'elite' ? 40 : 18;
    this.run.gold += goldGain;
    this.run.nodesCleared += 1;
    this.run.floor = Math.max(this.run.floor, node.row);
    this.run.hp = this.combat.player.hp;
    this.ui.setRun({ hp: this.run.hp, maxHp: this.run.maxHp, floor: this.run.floor, gold: this.run.gold });
    this.audio.play('victory');
    if (node.type === 'boss') {
      this.mode = 'over';
      this.ui.showOver(true, [
        { value: this.run.floor, label: 'floors' },
        { value: this.run.kills, label: 'foes felled' },
        { value: this.run.deck.length, label: 'cards' },
        { value: this.run.relics.length, label: 'relics' },
        { value: this.run.gold, label: 'gold' },
      ]);
      return;
    }
    const picks = this.rng.pick3(REWARD_POOL);
    this.ui.showReward('Spoils', `+${goldGain} gold. Choose a card for your deck.`, picks, (id) => {
      this.gainCard(id);
      this.resumeMap();
    }, () => this.resumeMap());
  }

  onDefeat() {
    this.mode = 'over';
    this.audio.play('defeat');
    this.ui.setEndTurn(false, 'End Turn');
    this.ui.setCombatUI(false);
    this.ui.showOver(false, [
      { value: this.run.floor, label: 'floors' },
      { value: this.run.kills, label: 'foes felled' },
      { value: this.run.deck.length, label: 'cards' },
      { value: this.run.relics.length, label: 'relics' },
      { value: this.run.gold, label: 'gold' },
    ]);
  }

  gainCard(id) {
    this.run.deck.push(id);
    this.ui.setDeckCount(this.run.deck.length);
    this.audio.play('draw');
    this.ui.setHint(`Added ${cardById(id).name} to the deck`);
  }

  // ---- the deck panel ----
  toggleDeck() {
    if (this.ui.deckOpen()) {
      this.ui.hideDeck();
      return;
    }
    if (!this.run) return;
    const hp = this.combat && this.combat.player ? this.combat.player.hp : this.run.hp;
    this.ui.showDeck({ deck: this.run.deck, relics: this.run.relics, floor: this.run.floor, gold: this.run.gold, hp, maxHp: this.run.maxHp });
    this.audio.play('click');
  }

  // ---- tempering ----
  showTemper() {
    const counts = new Map();
    for (const id of this.run.deck) if (canUpgrade(id)) counts.set(id, (counts.get(id) || 0) + 1);
    const ids = [...counts.keys()];
    if (!ids.length) {
      this.ui.flashBanner('Nothing left to temper');
      this.resumeMap();
      return;
    }
    const options = ids.map((id) => {
      const def = cardById(id);
      return {
        key: id,
        name: def.name,
        tag: `${def.cost} → ${Math.max(0, def.cost - 1)} energy · ${counts.get(id)}× in deck`,
        text: def.text,
        seal: '✧',
      };
    });
    this.ui.showOptions('Temper', 'One card loses one point of cost for the rest of the run.', options, (id) => {
      const at = this.run.deck.indexOf(id);
      if (at >= 0) this.run.deck[at] = `${id}+`;
      this.audio.play('card');
      this.ui.flashBanner(`${cardById(id).name} tempered`);
      this.resumeMap();
    }, () => this.resumeMap());
  }

  // ---- the peddler ----
  openShop() {
    const shop = this.shop;
    if (!shop) {
      this.resumeMap();
      return;
    }
    const options = shop.cards.map((id) => {
      const def = cardById(id);
      return {
        key: `card:${id}`,
        name: def.name,
        tag: `${def.cost} energy · ${def.type}`,
        text: def.text,
        price: shop.cardPrice,
        disabled: this.run.gold < shop.cardPrice,
        seal: '✦',
      };
    });
    if (shop.relic) {
      const relic = relicById(shop.relic);
      options.push({
        key: `relic:${shop.relic}`,
        name: relic.name,
        tag: 'relic',
        text: relic.text,
        price: shop.relicPrice,
        disabled: this.run.gold < shop.relicPrice,
        seal: '◆',
      });
    }
    options.push({
      key: 'remove',
      name: 'Grindstone',
      tag: 'service',
      text: 'Remove one card from the deck for good.',
      price: shop.removePrice,
      disabled: this.run.gold < shop.removePrice,
      seal: '✕',
    });
    this.ui.showOptions('The Peddler', `He takes gold, not stories. You carry <b>◈ ${this.run.gold}</b>.`, options, (key) => this.buy(key), () => this.resumeMap());
  }

  buy(key) {
    const shop = this.shop;
    if (!shop) return;
    const [kind, id] = key.split(':');
    const price = kind === 'card' ? shop.cardPrice : kind === 'relic' ? shop.relicPrice : shop.removePrice;
    if (this.run.gold < price) return;
    this.run.gold -= price;
    this.audio.play('click');
    if (kind === 'card') {
      this.gainCard(id);
      shop.cards = shop.cards.filter((c) => c !== id);
    } else if (kind === 'relic') {
      this.run.relics.push(id);
      this.ui.setRelics(this.run.relics);
      shop.relic = null;
    } else {
      this.showGrind(price);
      return;
    }
    this.ui.setRun({ hp: this.run.hp, maxHp: this.run.maxHp, floor: this.run.floor, gold: this.run.gold });
    if (this.run.gold >= Math.min(shop.cardPrice, shop.removePrice)) this.openShop();
    else this.resumeMap();
  }

  showGrind() {
    const counts = new Map();
    for (const id of this.run.deck) counts.set(id, (counts.get(id) || 0) + 1);
    const options = [...counts.keys()].map((id) => {
      const def = cardById(id);
      return { key: id, name: def.name, tag: `${def.cost} energy · ${counts.get(id)}× in deck`, text: def.text, seal: '✕' };
    });
    this.ui.showOptions('Grindstone', 'One card leaves the deck for good. Thin decks draw their best cards.', options, (id) => {
      const at = this.run.deck.indexOf(id);
      if (at >= 0) this.run.deck.splice(at, 1);
      this.ui.setDeckCount(this.run.deck.length);
      this.shop.removePrice = 0;
      this.shop.cards = this.shop.cards || [];
      this.ui.flashBanner(`${cardById(id).name} ground away`);
      this.resumeMap();
    }, () => this.resumeMap());
  }

  resumeMap() {
    this.ui.hideReward();
    if (this.mode === 'over') return;
    this.run.floor = Math.max(this.run.floor, nodeById(this.run.map, this.run.currentId).row);
    this.goMap();
  }

  onMove(e) {
    const rect = this.stage.canvas.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.stage.camera);
    if (this.mode === 'combat') {
      const handHits = this.raycaster.intersectObjects(this.handView.pickables(), true);
      if (handHits.length) {
        const idx = handHits[0].object.userData.handIndex ?? handHits[0].object.parent?.userData.handIndex;
        this.handView.setHover(idx);
        const card = idx >= 0 ? this.handView.cards[idx] : null;
        if (card) this.ui.showTooltip(card.def, e.clientX, e.clientY);
        return;
      }
      this.handView.setHover(-1);
      this.ui.hideTooltip();
    } else if (this.mode === 'map') {
      const hits = this.raycaster.intersectObjects(this.mapView.pickables, true);
      const id = hits.length ? this.mapView.nodeFromObject(hits[0].object) : null;
      this.mapView.hoverId = id;
      this.stage.canvas.style.cursor = id ? 'pointer' : 'default';
    }
  }

  onClick(e) {
    if (this.mode === 'map') {
      const hits = this.raycaster.intersectObjects(this.mapView.pickables, true);
      if (hits.length) {
        const id = this.mapView.nodeFromObject(hits[0].object);
        if (id) this.travel(id);
      }
      return;
    }
    if (this.mode !== 'combat' || !this.combat) return;
    const handHits = this.raycaster.intersectObjects(this.handView.pickables(), true);
    if (handHits.length) {
      const idx = handHits[0].object.userData.handIndex ?? handHits[0].object.parent?.userData.handIndex;
      if (idx >= 0) this.playCard(idx);
      return;
    }
    const foeHits = this.raycaster.intersectObjects(this.foeView.pickables(), true);
    if (foeHits.length) {
      const entry = this.foeView.entryFor(foeHits[0].object);
      if (entry) {
        this.targetIndex = this.combat.foes.findIndex((f) => f.uid === entry.foe.uid);
        this.foeView.setTarget(entry.foe.uid);
        this.ui.setHint(`Target: ${entry.foe.name} · ${entry.foe.hp}/${entry.foe.maxHp} HP`);
        this.audio.play('click');
      }
    }
  }

  onKey(e) {
    // The deck panel is a read-only overlay: while it is up, the keys that would
    // play a card belong to nothing.
    if (this.ui.deckOpen()) {
      if (e.key === 'd' || e.key === 'D' || e.key === 'Escape') this.ui.hideDeck();
      return;
    }
    if (e.key >= '1' && e.key <= '9' && this.mode === 'combat') {
      const idx = Number(e.key) - 1;
      if (idx < this.handView.cards.length) this.playCard(idx);
    } else if (e.code === 'Space') {
      e.preventDefault();
      this.endTurn();
    } else if (e.key === 'd' || e.key === 'D') {
      this.toggleDeck();
    } else if (e.key === 'm' || e.key === 'M') {
      if (this.mode === 'combat') this.ui.flashBanner('Map is locked during a fight');
      else this.goMap();
    } else if (e.key === 'Escape') {
      this.handView.setHover(-1);
    }
  }

  tick(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (this.camShake > 0) {
      this.camShake -= dt;
      this.stage.camera.position.x = (Math.random() - 0.5) * this.camShake * 0.6;
    }
    this.handView.update(dt);
    this.foeView.update(dt);
    if (this.mapView.group.visible) this.mapView.update(dt);
    this.fx.update(dt);
    this.stage.update(dt);
    requestAnimationFrame(this.tick);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.game = new Game();
});
