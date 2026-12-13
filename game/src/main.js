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
import { STARTER_DECK, REWARD_POOL, cardById } from './cards.js';
import { ENCOUNTERS } from './enemies.js';
import { RELIC_POOL } from './relics.js';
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
    this.ui.setEndTurn(false, 'End Turn');
    this.ui.setCombatUI(false);
    this.ui.setLog([`Floor ${this.run.floor} · ${this.run.hp} HP`, ...this.run.relics.map((r) => `Relic: ${r}`)]);
    this.stage.moveCamera([0, 10.6, 15.6], [0, 2.9, -6.4], 0.9);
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
      const healed = Math.min(this.run.maxHp - this.run.hp, Math.round(this.run.maxHp * 0.3));
      this.run.hp += healed;
      this.ui.setRun({ hp: this.run.hp, maxHp: this.run.maxHp, floor: this.run.floor, gold: this.run.gold });
      this.ui.showReward('Ember Rest', `You mend ${healed} HP by the coals.`, [], () => {}, () => this.resumeMap());
      this.ui.rewardCards.innerHTML = '';
      return;
    }
    if (node.type === 'shop') {
      const picks = this.rng.pick3(REWARD_POOL);
      this.ui.showReward('Peddler', 'Take one card. He asks only for the story.', picks, (id) => {
        this.gainCard(id);
        this.resumeMap();
      }, () => this.resumeMap());
      return;
    }
    if (node.type === 'chest') {
      const pool = RELIC_POOL.filter((r) => !this.run.relics.includes(r));
      if (pool.length) {
        const relicId = this.rng.pick(pool);
        this.run.relics.push(relicId);
        this.ui.setRelics(this.run.relics);
        this.ui.showReward('Cache', `You found a relic: ${relicId}.`, [], () => {}, () => this.resumeMap());
        this.ui.rewardCards.innerHTML = '';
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

    c.start();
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
    this.audio.play('draw');
    this.ui.setHint(`Added ${cardById(id).name} to the deck`);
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
    if (e.key >= '1' && e.key <= '9' && this.mode === 'combat') {
      const idx = Number(e.key) - 1;
      if (idx < this.handView.cards.length) this.playCard(idx);
    } else if (e.code === 'Space') {
      e.preventDefault();
      this.endTurn();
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
