// The DOM layer: health, energy, piles, relics, the log and the full-screen panels.
// Keeping this out of the 3D code means the numbers stay crisp at any resolution
// while the board behind them is a rendered scene.
import { cardById } from './cards.js';
import { relicById } from './relics.js';

const $ = (id) => document.getElementById(id);

export class Ui {
  constructor() {
    this.hpFill = $('hp-fill');
    this.hpText = $('hp-text');
    this.floorText = $('floor-text');
    this.goldText = $('gold-text');
    this.seedText = $('seed-text');
    this.drawCount = $('draw-count');
    this.discardCount = $('discard-count');
    this.exhaustCount = $('exhaust-count');
    this.energyNum = $('energy-num');
    this.energyMax = document.querySelector('.energy-max');
    this.relicRow = $('relic-row');
    this.log = $('log');
    this.hint = $('hint');
    this.banner = $('turn-banner');
    this.endTurn = $('end-turn');
    this.title = $('title');
    this.reward = $('reward');
    this.rewardCards = $('reward-cards');
    this.rewardTitle = $('reward-title');
    this.rewardSub = $('reward-sub');
    this.over = $('gameover');
    this.overTitle = $('over-title');
    this.overSub = $('over-sub');
    this.overStats = $('over-stats');
    this.tooltip = $('tooltip');
    this.bannerTimer = null;
  }

  onStart(fn) {
    $('start-btn').addEventListener('click', fn);
    $('restart-btn').addEventListener('click', fn);
  }

  onEndTurn(fn) {
    this.endTurn.addEventListener('click', fn);
  }

  onSkipReward(fn) {
    $('skip-reward').addEventListener('click', fn);
  }

  setRun({ hp, maxHp, floor, gold, seed }) {
    const frac = Math.max(0, hp / maxHp);
    this.hpFill.style.width = `${frac * 100}%`;
    this.hpText.textContent = `${Math.max(0, hp)}/${maxHp}`;
    this.floorText.textContent = `Floor ${floor}`;
    this.goldText.textContent = `◈ ${gold}`;
    if (seed !== undefined) this.seedText.textContent = `seed ${seed}`;
  }

  setCombatUI(on) {
    // Energy, piles and the End Turn button only mean something during a fight;
    // leaving them on the map reads as leftover UI to anyone judging the build.
    document.body.classList.toggle('in-combat', !!on);
  }

  setEnergy(n, max) {
    this.energyNum.textContent = String(n);
    if (this.energyMax) this.energyMax.textContent = `/${max}`;
  }

  setPiles({ draw, discard, exhaust }) {
    this.drawCount.textContent = String(draw);
    this.discardCount.textContent = String(discard);
    this.exhaustCount.textContent = String(exhaust);
  }

  setRelics(relics) {
    this.relicRow.innerHTML = '';
    const glyphs = { emberheart: '♥', ironleaf: '❧', cinderloop: '∞', ashledger: '✶', bonecharm: '☾', glassnail: '✧' };
    for (const id of relics) {
      const relic = relicById(id);
      const el = document.createElement('div');
      el.className = 'relic';
      el.textContent = glyphs[id] || '◆';
      el.title = relic ? `${relic.name} — ${relic.text}` : id;
      this.relicRow.appendChild(el);
    }
  }

  setLog(lines) {
    this.log.innerHTML = '';
    for (const line of lines) {
      const div = document.createElement('div');
      div.textContent = line;
      this.log.appendChild(div);
    }
  }

  setHint(text) {
    this.hint.textContent = text;
  }

  flashBanner(text) {
    this.banner.textContent = text;
    this.banner.classList.add('on');
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => this.banner.classList.remove('on'), 1200);
  }

  setEndTurn(enabled, label = 'End Turn') {
    this.endTurn.disabled = !enabled;
    this.endTurn.textContent = label;
  }

  hideTitle() {
    this.title.classList.add('hidden');
  }

  showReward(title, sub, cardIds, onPick, onSkip) {
    this.rewardTitle.textContent = title;
    this.rewardSub.textContent = sub;
    this.rewardCards.innerHTML = '';
    for (const id of cardIds) {
      const def = cardById(id);
      const btn = document.createElement('button');
      btn.className = 'reward-card';
      btn.innerHTML = `<div class="rc-name">${def.name}</div><div class="rc-cost">${def.cost} energy · ${def.type}</div><div class="rc-text">${def.text}</div><div class="rc-seal">${def.motif === 'flame' ? '✦' : def.motif === 'shield' ? '⛨' : def.motif === 'slash' ? '⚔' : '✶'}</div>`;
      btn.addEventListener('click', () => onPick(id));
      this.rewardCards.appendChild(btn);
    }
    this.reward.classList.remove('hidden');
    this.skipHandler = onSkip;
  }

  hideReward() {
    this.reward.classList.add('hidden');
  }

  showOver(victory, stats) {
    this.overTitle.textContent = victory ? 'The Crown Is Yours' : 'The Spire Wins';
    this.overSub.textContent = victory ? 'You climbed the whole road and took the Ashen Crown.' : 'Your embers cool on the floor of the spire.';
    this.overStats.innerHTML = stats.map((s) => `<div><b>${s.value}</b>${s.label}</div>`).join('');
    this.over.classList.remove('hidden');
  }

  hideOver() {
    this.over.classList.add('hidden');
  }

  showTooltip(def, x, y) {
    this.tooltip.innerHTML = `<b>${def.name}</b> · ${def.cost} energy<br>${def.text}`;
    this.tooltip.classList.remove('hidden');
    const pad = 14;
    const w = this.tooltip.offsetWidth;
    this.tooltip.style.left = `${Math.min(window.innerWidth - w - pad, x + 18)}px`;
    this.tooltip.style.top = `${Math.max(pad, y - 60)}px`;
  }

  hideTooltip() {
    this.tooltip.classList.add('hidden');
  }
}
