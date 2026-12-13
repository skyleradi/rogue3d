// The hand in 3D: each card is a lit card-shaped plane whose face is painted to a
// canvas texture. Cards are legible at a glance (cost gem, name, art, rules text),
// they fan along an arc, and they lift and tilt under the pointer.
import { THREE } from './three-bridge.js';
import { cardById } from './cards.js';

const TYPE_COLOR = { attack: '#c4563f', skill: '#4a7fb5', power: '#8b5cc4' };
const TYPE_GLOW = { attack: '#ff8a5f', skill: '#7fc4ff', power: '#c79bff' };

export const CARD_W = 1.42;
export const CARD_H = 1.96;

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function drawMotif(g, motif, cx, cy, scale, tint) {
  g.save();
  g.translate(cx, cy);
  g.strokeStyle = tint;
  g.fillStyle = tint;
  g.lineWidth = 5;
  g.lineCap = 'round';
  const s = scale;
  switch (motif) {
    case 'slash':
      for (let i = -1; i <= 1; i++) {
        g.beginPath();
        g.moveTo(-26 * s + i * 9 * s, 24 * s);
        g.quadraticCurveTo(4 * s + i * 9 * s, -4 * s, 30 * s + i * 9 * s, -26 * s);
        g.stroke();
      }
      break;
    case 'flame': {
      g.beginPath();
      g.moveTo(0, -34 * s);
      g.bezierCurveTo(26 * s, -10 * s, 18 * s, 20 * s, 0, 32 * s);
      g.bezierCurveTo(-20 * s, 18 * s, -14 * s, -8 * s, 0, -34 * s);
      g.fill();
      g.globalAlpha = 0.55;
      g.fillStyle = '#ffe9a8';
      g.beginPath();
      g.moveTo(0, -8 * s);
      g.bezierCurveTo(12 * s, 4 * s, 8 * s, 18 * s, 0, 24 * s);
      g.bezierCurveTo(-9 * s, 16 * s, -6 * s, 2 * s, 0, -8 * s);
      g.fill();
      break;
    }
    case 'shield':
      g.beginPath();
      g.moveTo(0, -32 * s);
      g.lineTo(26 * s, -20 * s);
      g.lineTo(22 * s, 12 * s);
      g.quadraticCurveTo(0, 34 * s, -22 * s, 12 * s);
      g.lineTo(-26 * s, -20 * s);
      g.closePath();
      g.globalAlpha = 0.85;
      g.fill();
      g.globalAlpha = 1;
      g.strokeStyle = '#0d0a12';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(0, -18 * s);
      g.lineTo(0, 22 * s);
      g.stroke();
      break;
    case 'eye':
      g.beginPath();
      g.ellipse(0, 0, 30 * s, 17 * s, 0, 0, Math.PI * 2);
      g.globalAlpha = 0.85;
      g.fill();
      g.globalAlpha = 1;
      g.fillStyle = '#100b18';
      g.beginPath();
      g.arc(0, 0, 9 * s, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = tint;
      g.beginPath();
      g.arc(3 * s, -3 * s, 3.2 * s, 0, Math.PI * 2);
      g.fill();
      break;
    case 'leaf':
      g.beginPath();
      g.moveTo(-24 * s, 22 * s);
      g.quadraticCurveTo(-8 * s, -30 * s, 26 * s, -22 * s);
      g.quadraticCurveTo(16 * s, 20 * s, -24 * s, 22 * s);
      g.globalAlpha = 0.85;
      g.fill();
      g.globalAlpha = 1;
      g.strokeStyle = '#0d0a12';
      g.beginPath();
      g.moveTo(-20 * s, 20 * s);
      g.lineTo(20 * s, -18 * s);
      g.stroke();
      break;
    case 'hammer':
      g.fillRect(-6 * s, -6 * s, 12 * s, 34 * s);
      g.fillRect(-26 * s, -30 * s, 52 * s, 20 * s);
      break;
    case 'spark':
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        g.beginPath();
        g.moveTo(Math.cos(a) * 8 * s, Math.sin(a) * 8 * s);
        g.lineTo(Math.cos(a) * 28 * s, Math.sin(a) * 28 * s);
        g.stroke();
      }
      g.beginPath();
      g.arc(0, 0, 7 * s, 0, Math.PI * 2);
      g.fill();
      break;
    case 'wind':
      for (let i = -1; i <= 1; i++) {
        g.beginPath();
        g.moveTo(-30 * s, i * 14 * s);
        g.quadraticCurveTo(0, i * 14 * s - 12 * s, 30 * s, i * 14 * s);
        g.stroke();
      }
      break;
    case 'drop':
      g.beginPath();
      g.moveTo(0, -30 * s);
      g.bezierCurveTo(24 * s, -6 * s, 20 * s, 18 * s, 0, 28 * s);
      g.bezierCurveTo(-20 * s, 18 * s, -24 * s, -6 * s, 0, -30 * s);
      g.fill();
      break;
    default:
      g.beginPath();
      g.arc(0, 0, 26 * s, 0, Math.PI * 2);
      g.stroke();
  }
  g.restore();
}

export function paintCardFace(def, opts = {}) {
  const W = 512;
  const H = 720;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const typeColor = TYPE_COLOR[def.type] || TYPE_COLOR.attack;
  const glow = TYPE_GLOW[def.type] || TYPE_GLOW.attack;

  g.clearRect(0, 0, W, H);
  // outer frame
  g.fillStyle = '#0c0910';
  roundRect(g, 6, 6, W - 12, H - 12, 34);
  g.fill();
  const frame = g.createLinearGradient(0, 0, 0, H);
  frame.addColorStop(0, typeColor);
  frame.addColorStop(0.45, '#1a1420');
  frame.addColorStop(1, '#0f0b14');
  g.fillStyle = frame;
  roundRect(g, 16, 16, W - 32, H - 32, 26);
  g.fill();

  // inner panel: a warm gradient, a corner sheen and a hairline border make the
  // face read as a printed card rather than a coloured rectangle
  const inner = g.createLinearGradient(0, 120, 0, H - 90);
  inner.addColorStop(0, '#2a2036');
  inner.addColorStop(0.5, '#1d1528');
  inner.addColorStop(1, '#120d1a');
  g.fillStyle = inner;
  roundRect(g, 34, 116, W - 68, 404, 16);
  g.fill();
  g.strokeStyle = 'rgba(255, 226, 190, 0.14)';
  g.lineWidth = 2;
  roundRect(g, 34, 116, W - 68, 404, 16);
  g.stroke();
  g.save();
  g.globalAlpha = 0.18;
  const sheen = g.createLinearGradient(34, 116, W - 34, 520);
  sheen.addColorStop(0, 'rgba(255,255,255,0.5)');
  sheen.addColorStop(0.35, 'rgba(255,255,255,0)');
  g.fillStyle = sheen;
  roundRect(g, 34, 116, W - 68, 404, 16);
  g.fill();
  g.restore();

  // art disc
  g.save();
  g.beginPath();
  g.arc(W / 2, 300, 104, 0, Math.PI * 2);
  g.clip();
  const art = g.createRadialGradient(W / 2, 270, 12, W / 2, 300, 118);
  art.addColorStop(0, 'rgba(255,232,196,0.16)');
  art.addColorStop(1, 'rgba(10,6,14,0.9)');
  g.fillStyle = art;
  g.fillRect(W / 2 - 110, 190, 220, 220);
  drawMotif(g, def.motif, W / 2, 300, 1.5, glow);
  g.restore();
  g.strokeStyle = 'rgba(255,230,200,0.22)';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(W / 2, 300, 104, 0, Math.PI * 2);
  g.stroke();

  // name
  g.fillStyle = '#f4e9dc';
  g.textAlign = 'center';
  g.font = 'bold 46px Georgia, serif';
  g.fillText(def.name, W / 2, 92, W - 120);

  // rules text
  g.font = '28px Georgia, serif';
  g.fillStyle = '#e6d8c8';
  const words = def.text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (g.measureText(test).width > W - 110) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  let y = 566;
  for (const l of lines.slice(0, 4)) {
    g.fillText(l, W / 2, y, W - 110);
    y += 38;
  }

  // type band + cost gem
  g.fillStyle = typeColor;
  roundRect(g, 34, 640, W - 68, 34, 10);
  g.globalAlpha = 0.85;
  g.fill();
  g.globalAlpha = 1;
  g.fillStyle = '#f6efe4';
  g.font = 'bold 22px Georgia, serif';
  g.fillText(def.type.toUpperCase(), W / 2, 665);

  const cost = opts.cost ?? def.cost;
  g.beginPath();
  g.arc(70, 70, 40, 0, Math.PI * 2);
  const gem = g.createRadialGradient(60, 58, 6, 70, 70, 44);
  gem.addColorStop(0, '#ffe9b0');
  gem.addColorStop(0.5, '#f0b24a');
  gem.addColorStop(1, '#8a4b12');
  g.fillStyle = gem;
  g.fill();
  g.strokeStyle = 'rgba(255,240,200,0.8)';
  g.lineWidth = 3;
  g.stroke();
  g.fillStyle = '#20140a';
  g.font = 'bold 44px Georgia, serif';
  g.fillText(String(cost), 70, 86);

  if (opts.dim) {
    g.fillStyle = 'rgba(6,4,10,0.55)';
    roundRect(g, 6, 6, W - 12, H - 12, 34);
    g.fill();
  }
  return c;
}

export function paintCardBack(label) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 720;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 720);
  grad.addColorStop(0, '#2a1a3a');
  grad.addColorStop(1, '#120b1c');
  g.fillStyle = grad;
  roundRect(g, 6, 6, 500, 708, 34);
  g.fill();
  g.strokeStyle = 'rgba(200,140,255,0.35)';
  g.lineWidth = 4;
  roundRect(g, 26, 26, 460, 668, 22);
  g.stroke();
  g.save();
  g.translate(256, 330);
  g.strokeStyle = 'rgba(255,160,90,0.75)';
  g.lineWidth = 5;
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    g.arc(0, 0, 60 + i * 26, i * 0.6, Math.PI * 1.4 + i * 0.6);
    g.stroke();
  }
  g.restore();
  g.fillStyle = '#e8d8f4';
  g.textAlign = 'center';
  g.font = 'bold 40px Georgia, serif';
  g.fillText(String(label), 256, 640);
  return c;
}

export class HandView {
  constructor(stage, fx, onPlay) {
    this.stage = stage;
    this.fx = fx;
    this.onPlay = onPlay;
    this.group = new THREE.Group();
    this.group.position.set(0, 0, 0);
    stage.scene.add(this.group);
    this.cards = [];
    this.hoverIndex = -1;
    this.time = 0;
    this.piles = this.makePiles();
  }

  makePiles() {
    const mk = (x, label) => {
      const tex = new THREE.CanvasTexture(paintCardBack(label));
      tex.encoding = THREE.sRGBEncoding;
      const mat = new THREE.MeshBasicMaterial({ map: tex });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(CARD_W * 0.72, CARD_H * 0.72), mat);
      mesh.position.set(x, 0.62, -0.9);
      mesh.rotation.x = -1.02;
      mesh.rotation.z = x < 0 ? 0.16 : -0.16;
      mesh.visible = false;
      this.group.add(mesh);
      return { mesh, tex, mat };
    };
    return { draw: mk(-5.1, ''), discard: mk(5.1, '') };
  }

  setPiles(draw, discard) {
    for (const [pile, n] of [[this.piles.draw, draw], [this.piles.discard, discard]]) {
      if (n <= 0) {
        pile.mesh.visible = false;
        continue;
      }
      pile.mesh.visible = true;
      if (pile.tex.image) pile.tex.dispose();
      const c = paintCardBack(n);
      pile.tex = new THREE.CanvasTexture(c);
      pile.tex.encoding = THREE.sRGBEncoding;
      pile.mesh.material.map = pile.tex;
      pile.mesh.material.needsUpdate = true;
    }
  }

  build(hand, energy) {
    for (const card of this.cards) {
      this.group.remove(card.mesh);
      card.tex.dispose();
      card.mesh.material.dispose();
    }
    this.cards = [];
    hand.forEach((entry, i) => {
      const def = cardById(entry.cardId);
      const canvas = paintCardFace(def, { cost: Math.max(0, def.cost - (this.discount || 0)), dim: energy < def.cost });
      const tex = new THREE.CanvasTexture(canvas);
      tex.encoding = THREE.sRGBEncoding;
      tex.anisotropy = 4;
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(CARD_W, CARD_H), mat);
      mesh.userData.handIndex = i;
      const glowMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(TYPE_GLOW[def.type] || '#ff8a5f'),
        transparent: true,
        opacity: this.hoverIndex === i ? 0.42 : 0.12,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(CARD_W * 1.14, CARD_H * 1.1), glowMat);
      glow.position.z = -0.02;
      mesh.add(glow);
      this.group.add(mesh);
      this.cards.push({ mesh, tex, mat, glowMat, entry, def, rest: { x: 0, y: 0, z: 0, rx: -0.28, ry: 0, rz: 0 }, cur: { x: 0, y: 0, z: 0, rx: -0.28, ry: 0, rz: 0 } });
    });
    this.layout();
  }

  layout() {
    const n = this.cards.length;
    const spread = Math.min(1.52, 8.6 / Math.max(1, n));
    const startX = -((n - 1) * spread) / 2;
    this.cards.forEach((card, i) => {
      const t = n === 1 ? 0 : i / (n - 1) - 0.5;
      const hovered = i === this.hoverIndex;
      const x = startX + i * spread;
      const y = 1.25 - Math.abs(t) * 0.62 + (hovered ? 0.55 : 0);
      const z = 2.6 + Math.abs(t) * 0.16 + (hovered ? 0.7 : 0);
      const ry = -t * 0.42;
      const rz = -t * 0.30;
      const rx = -0.34 + (hovered ? 0.06 : 0);
      const target = { x, y, z, rx, ry, rz };
      card.target = target;
      if (card.cur.z === 0 && card.cur.x === 0) Object.assign(card.cur, target);
    });
  }

  setDiscount(n) {
    this.discount = n;
  }

  setHover(index) {
    if (index === this.hoverIndex) return;
    this.hoverIndex = index;
    this.layout();
    this.cards.forEach((card, i) => {
      card.glowMat.opacity = i === index ? 0.45 : 0.12;
    });
  }

  update(dt) {
    this.time += dt;
    this.cards.forEach((card, i) => {
      const t = card.target || card.cur;
      const speed = 10;
      card.cur.x += (t.x - card.cur.x) * Math.min(1, speed * dt);
      card.cur.y += (t.y - card.cur.y) * Math.min(1, speed * dt);
      card.cur.z += (t.z - card.cur.z) * Math.min(1, speed * dt);
      card.cur.rx += (t.rx - card.cur.rx) * Math.min(1, speed * dt);
      card.cur.ry += (t.ry - card.cur.ry) * Math.min(1, speed * dt);
      card.cur.rz += (t.rz - card.cur.rz) * Math.min(1, speed * dt);
      card.mesh.position.set(card.cur.x, card.cur.y + Math.sin(this.time * 1.4 + i) * 0.025, card.cur.z);
      card.mesh.rotation.set(card.cur.rx, card.cur.ry, card.cur.rz);
      const targetScale = i === this.hoverIndex ? 1.14 : 1;
      card.mesh.scale.lerp(new THREE.Vector3(targetScale, targetScale, 1), Math.min(1, 8 * dt));
    });
  }

  pickables() {
    return this.cards.map((c) => c.mesh);
  }

  hide() {
    this.group.visible = false;
  }

  show() {
    this.group.visible = true;
  }

  clear() {
    this.build([], 0);
  }
}
