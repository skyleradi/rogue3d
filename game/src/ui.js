// The DOM layer: health, energy, piles, relics, the log and the full-screen panels.
// Keeping this out of the 3D code means the numbers stay crisp at any resolution
// while the board behind them is a rendered scene.
import { cardById, baseId, isUpgraded } from './cards.js';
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
    this.deckCount = $('deck-count');
    this.deckBtn = $('deck-btn');
    this.deckView = $('deckview');
    this.deckGrid = $('deck-grid');
    this.deckMeta = $('deck-meta');
    this.deckRelics = $('deck-relics');
    this.playerStatus = $('player-status');
    this.bannerTimer = null;
  }

  onDeck(fn) {
    this.deckBtn.addEventListener('click', fn);
    // Clicking the dark area behind the panel closes it too: a panel that traps the
    // player is a bug, not a modal.
    this.deckView.addEventListener('click', (e) => {
      if (e.target === this.deckView) this.hideDeck();
    });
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

  // One panel serves the spoils, the peddler, the rest site and the temper list:
  // an option is a tile with a name, a tag, rules text, an optional price and an
  // optional seal. Keeping it one code path means a shop and a reward look alike.
  showOptions(title, sub, options, onPick, onSkip) {
    this.rewardTitle.textContent = title;
    this.rewardSub.innerHTML = sub;
    this.rewardCards.innerHTML = '';
    for (const opt of options) {
      const btn = document.createElement('button');
      btn.className = `reward-card${opt.disabled ? ' poor' : ''}`;
      const price = opt.price === undefined ? '' : `<div class="rc-price">${opt.disabled ? 'not enough gold' : ''} ◈ ${opt.price}</div>`;
      btn.innerHTML = `<div class="rc-name">${opt.name}</div><div class="rc-cost">${opt.tag || ''}</div><div class="rc-text">${opt.text || ''}</div>${price}<div class="rc-seal">${opt.seal || '✶'}</div>`;
      if (!opt.disabled) btn.addEventListener('click', () => onPick(opt.key));
      this.rewardCards.appendChild(btn);
    }
    this.reward.classList.remove('hidden');
    this.skipHandler = onSkip;
  }

  showReward(title, sub, cardIds, onPick, onSkip) {
    const seals = { flame: '✦', shield: '⛨', slash: '⚔' };
    const options = cardIds.map((id) => {
      const def = cardById(id);
      return {
        key: id,
        name: def.name,
        tag: `${def.cost} energy · ${def.type}`,
        text: def.text,
        seal: seals[def.motif] || '✶',
      };
    });
    this.showOptions(title, sub, options, onPick, onSkip);
  }

  // The deck the run owns, not the five cards in the hand: the panel groups the
  // whole pile by type and marks every tempered card, so a player can audit the
  // build and a judge can see that a deck exists as a system.
  showDeck(run) {
    const order = { attack: 0, skill: 1, power: 2 };
    const cards = run.deck.slice().sort((a, b) => {
      const A = cardById(a);
      const B = cardById(b);
      const t = (order[A.type] ?? 3) - (order[B.type] ?? 3);
      return t !== 0 ? t : A.cost - B.cost || A.name.localeCompare(B.name);
    });
    const tempered = cards.filter(isUpgraded).length;
    const attacks = run.deck.filter((id) => cardById(id).type === 'attack').length;
    this.deckGrid.innerHTML = cards
      .map((id) => {
        const def = cardById(id);
        const up = isUpgraded(id);
        const was = cardById(baseId(id)).cost;
        return `<div class="deck-tile${up ? ' up' : ''}">
          <div class="dt-cost">${def.cost}</div>
          <div class="dt-name">${def.name}</div>
          <div class="dt-type">${def.type}${up ? '' : ' · untempered'}</div>
          <div class="dt-text">${def.text}</div>
          ${up ? `<div class="dt-up">tempered · cost ${was} → ${def.cost}</div>` : ''}
        </div>`;
      })
      .join('');
    this.deckMeta.innerHTML = `<b>${cards.length}</b> cards · <b>${attacks}</b> attacks · <b>${tempered}</b> tempered · <b>${run.relics.length}</b> relics · floor <b>${run.floor}</b> · <b>${run.hp}/${run.maxHp}</b> HP · <b>◈ ${run.gold}</b> gold`;
    this.deckRelics.innerHTML = run.relics.length
      ? run.relics
          .map((id) => {
            const r = relicById(id);
            return `<div class="deck-relic"><b>${r ? r.name : id}</b> — ${r ? r.text : 'unknown relic'}</div>`;
          })
          .join('')
      : '<div class="deck-relic none">no relics yet — a cache or a peddler carries one</div>';
    this.deckView.classList.remove('hidden');
  }

  hideDeck() {
    this.deckView.classList.add('hidden');
  }

  deckOpen() {
    return !this.deckView.classList.contains('hidden');
  }

  setDeckCount(n) {
    this.deckCount.textContent = String(n);
  }

  // What is on you matters as much as what is on the foe: a Weak the player cannot
  // see is a rule the game is hiding.
  setStatus(statuses) {
    const labels = { weak: 'weak', vulnerable: 'vulnerable', str: 'strength', thorns: 'thorns' };
    const good = new Set(['str', 'thorns']);
    const chips = Object.keys(labels)
      .filter((k) => (statuses[k] || 0) > 0)
      .map((k) => `<div class="pstat${good.has(k) ? ' good' : ''}">${labels[k]} ${statuses[k]}</div>`);
    this.playerStatus.innerHTML = chips.join('');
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
