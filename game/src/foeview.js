// Foes in 3D. Each body is assembled from a few primitives from its art numbers, so
// silhouettes differ without an image file; the intent badge above the head is what
// the player actually plans against, and the health bar carries the name.
import { THREE } from './three-bridge.js';
import { buildFigure } from './figure.js';

const INTENT_TINT = { attack: '#ff8f6b', defend: '#7fd0ff', buff: '#c8f08a', debuff: '#d49bff', unknown: '#ffe08a' };

function drawIntent(g, move, damage) {
  g.clearRect(0, 0, 220, 220);
  const tint = INTENT_TINT[move.intent] || '#ffe08a';
  g.save();
  g.translate(110, 96);
  g.strokeStyle = tint;
  g.fillStyle = tint;
  g.lineWidth = 9;
  g.lineCap = 'round';
  if (move.intent === 'attack') {
    g.beginPath();
    g.moveTo(-30, 34);
    g.lineTo(30, -34);
    g.stroke();
    g.beginPath();
    g.moveTo(12, -36);
    g.lineTo(38, -30);
    g.lineTo(32, -6);
    g.closePath();
    g.fill();
  } else if (move.intent === 'defend') {
    g.beginPath();
    g.moveTo(0, -38);
    g.lineTo(32, -24);
    g.lineTo(26, 14);
    g.quadraticCurveTo(0, 42, -26, 14);
    g.lineTo(-32, -24);
    g.closePath();
    g.stroke();
  } else if (move.intent === 'buff') {
    g.beginPath();
    g.moveTo(0, -38);
    g.lineTo(30, 2);
    g.lineTo(12, 2);
    g.lineTo(12, 38);
    g.lineTo(-12, 38);
    g.lineTo(-12, 2);
    g.lineTo(-30, 2);
    g.closePath();
    g.fill();
  } else if (move.intent === 'debuff') {
    g.beginPath();
    g.moveTo(0, 38);
    g.lineTo(30, -2);
    g.lineTo(12, -2);
    g.lineTo(12, -38);
    g.lineTo(-12, -38);
    g.lineTo(-12, -2);
    g.lineTo(-30, -2);
    g.closePath();
    g.fill();
  } else {
    g.font = 'bold 96px Georgia, serif';
    g.textAlign = 'center';
    g.fillText('?', 0, 34);
  }
  g.restore();
  const label = move.intent === 'attack' && move.hits > 1 ? `${damage}×${move.hits}` : move.intent === 'attack' ? String(damage) : move.intent === 'defend' ? String(move.block || 0) : '';
  if (label) {
    g.font = 'bold 62px Georgia, serif';
    g.textAlign = 'center';
    g.lineWidth = 9;
    g.strokeStyle = 'rgba(8,4,12,0.95)';
    g.strokeText(label, 110, 192);
    g.fillStyle = tint;
    g.fillText(label, 110, 192);
  }
}

// The badge is painted into its own square canvas and can be repainted whenever
// the foe picks a new move, so a sprite never has to rebuild its geometry.
function intentCanvas(move, damage) {
  const c = document.createElement('canvas');
  c.width = 220;
  c.height = 220;
  drawIntent(c.getContext('2d'), move, damage);
  return c;
}

function healthTexture(foe) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 512, 128);
  g.font = 'bold 46px Georgia, serif';
  g.textAlign = 'center';
  g.lineWidth = 8;
  g.strokeStyle = 'rgba(6,4,10,0.9)';
  g.strokeText(foe.name, 256, 44);
  g.fillStyle = foe.elite ? '#ffd08a' : foe.boss ? '#ff9ad0' : '#efe4d6';
  g.fillText(foe.name, 256, 44);
  // bar - wide and tall enough to read at 1280x800 from the combat camera
  const w = 372;
  const x = (512 - w) / 2;
  g.fillStyle = 'rgba(8,5,12,0.92)';
  g.fillRect(x - 7, 58, w + 14, 56);
  g.fillStyle = '#3b1018';
  g.fillRect(x, 64, w, 42);
  const frac = Math.max(0, foe.hp / foe.maxHp);
  const grad = g.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#ff5b4a');
  grad.addColorStop(1, '#ffb27a');
  g.fillStyle = grad;
  g.fillRect(x, 64, w * frac, 42);
  g.strokeStyle = 'rgba(255,220,190,0.45)';
  g.lineWidth = 3;
  g.strokeRect(x, 64, w, 42);
  g.font = 'bold 31px Georgia, serif';
  g.fillStyle = '#fff6ee';
  g.fillText(`${foe.hp} / ${foe.maxHp}`, 256, 96);
  if (foe.block > 0) {
    g.font = 'bold 32px Georgia, serif';
    g.fillStyle = 'rgba(6,4,10,0.95)';
    g.fillText(`⛨${foe.block}`, 256, 40);
    g.fillStyle = '#8fdcff';
    g.fillText(`⛨${foe.block}`, 256, 39);
  }
  return c;
}

export class FoeView {
  constructor(stage, fx) {
    this.stage = stage;
    this.fx = fx;
    this.group = new THREE.Group();
    stage.scene.add(this.group);
    this.foes = [];
    this.time = 0;
  }

  body(art) {
    // A named figure, not a polyhedron: the renderer asks figure.js for a knight,
    // a mage or a hound and only scales it to the encounter's size.
    const g = buildFigure(art.kind || art.shape || 'imp', art);
    g.scale.setScalar(art.size);
    // contact shadow, sized in world units then divided back out of the rig's own
    // scale, so it stays the width of the figure and not the figure's cube
    const figureHeight = g.userData.height || 2;
    const shadow = this.stage.makeContactShadow(figureHeight * 0.34, 0.62);
    shadow.scale.setScalar(1 / art.size);
    shadow.position.y = 0.012 / art.size;
    g.add(shadow);
    g.userData.contact = shadow;
    if (art.kind === 'king') {
      // five dark shards, not seven white ones: they orbit wide enough to read as
      // fragments instead of clutter stuck to the robe
      const shards = new THREE.Group();
      const shardMat = new THREE.MeshStandardMaterial({
        color: art.color, emissive: new THREE.Color(art.glow), emissiveIntensity: 0.42,
        roughness: 0.42, metalness: 0.65,
      });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const sh = new THREE.Mesh(new THREE.TetrahedronGeometry(0.11 + (i % 3) * 0.03, 0), shardMat);
        sh.position.set(Math.cos(a) * 2.3, 1.5 + (i % 4) * 0.55, Math.sin(a) * 2.3);
        sh.rotation.set(a, a * 1.7, 0);
        shards.add(sh);
      }
      g.add(shards);
      g.userData.shards = shards;
      const aura = new THREE.Mesh(
        new THREE.RingGeometry(1.6, 3.0, 56),
        new THREE.MeshBasicMaterial({ color: art.glow, transparent: true, opacity: 0.10, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      aura.rotation.x = -Math.PI / 2;
      aura.position.y = 0.015;
      g.add(aura);
      g.userData.aura = aura;
    }
    return g;
  }

  build(foes) {
    while (this.group.children.length) {
      const c = this.group.children.pop();
      this.group.remove(c);
    }
    this.foes = foes.map((foe, i) => {
      const n = foes.length;
      const x = n === 1 ? 0 : (i - (n - 1) / 2) * (n >= 3 ? 2.05 : 2.5);
      const root = new THREE.Group();
      root.position.set(x, 0, -3.1);
      const body = this.body(foe.art);
      root.add(body);
      // Measure the silhouette we actually built, then hang the readouts above it.
      // Hardcoded heights buried the boss HP bar inside its own body.
      const span = new THREE.Box3().setFromObject(body);
      const top = Math.max(span.max.y, 1.0);
      // Readout size tracks the silhouette, so a mite's badge does not dwarf a
      // mite while the boss still gets the biggest one on screen.
      const badge = Math.min(1.5, Math.max(1.18, top * 0.46));
      const hpScale = Math.min(2.85, Math.max(2.25, top * 0.85));
      const hpH = hpScale / 4;
      const intentSprite = this.makeSprite(() => intentCanvas(foe.intent, this.damageOf(foe)), 220, 220, badge);
      intentSprite.position.set(0, top + hpH + 0.06 + badge / 2 + 0.12, 0.25);
      root.add(intentSprite);
      const hpSprite = this.makeSprite(() => healthTexture(foe), 512, 128, hpScale, 4);
      hpSprite.position.set(0, top + hpH / 2 + 0.06, 0.3);
      root.add(hpSprite);
      // the aim ring: the player always knows which foe a card will land on
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.85, 0.98, 30),
        new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      ring.visible = false;
      root.add(ring);
      this.group.add(root);
      return { foe, root, body, intentSprite, hpSprite, ring, top, base: root.position.clone(), dead: false, hitT: 0 };
    });
    this.maxTop = this.foes.reduce((m, e) => Math.max(m, e.top), 1.6);
    this.refresh();
  }

  makeSprite(painter, w, h, scale, aspect = w / h) {
    const tex = new THREE.CanvasTexture(painter());
    tex.encoding = THREE.sRGBEncoding;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(scale, scale / aspect, 1);
    return sprite;
  }

  repaint(entry) {
    const canvas = intentCanvas(entry.foe.intent, this.damageOf(entry.foe));
    entry.intentSprite.material.map.dispose();
    entry.intentSprite.material.map = new THREE.CanvasTexture(canvas);
    entry.intentSprite.material.map.encoding = THREE.sRGBEncoding;
    entry.intentSprite.material.needsUpdate = true;
    entry.hpSprite.material.map.dispose();
    entry.hpSprite.material.map = new THREE.CanvasTexture(healthTexture(entry.foe));
    entry.hpSprite.material.map.encoding = THREE.sRGBEncoding;
    entry.hpSprite.material.needsUpdate = true;
  }

  damageOf(foe) {
    return this.damageFn ? this.damageFn(foe) : foe.intent ? foe.intent.dmg || 0 : 0;
  }

  refresh() {
    for (const entry of this.foes) {
      entry.root.visible = !entry.dead;
      if (entry.foe.alive) this.repaint(entry);
      else if (!entry.dead) {
        entry.dead = true;
        this.fx.burst(entry.root.position.clone().setY(1.2), 0xff9a60, 40, 1.2);
        entry.fallT = 0;
      }
    }
  }

  lunge(uid, dx = 0) {
    const entry = this.foes.find((f) => f.foe.uid === uid);
    if (!entry) return;
    entry.lunge = { t: 0, dx };
  }

  hit(uid, amount) {
    const entry = this.foes.find((f) => f.foe.uid === uid);
    if (!entry) return;
    entry.hitT = 0.28;
    const p = entry.root.position.clone();
    p.y = 1.3;
    this.fx.burst(p, 0xffb070, 18, 0.9);
    this.fx.floatNumber(p, String(amount), 'damage');
    this.fx.shake(entry.body, 0.1, 0.22);
    this.repaint(entry);
  }

  setTarget(uid) {
    for (const entry of this.foes) entry.ring.visible = entry.foe.uid === uid && entry.foe.alive && !entry.dead;
  }

  heal(uid, amount) {
    const entry = this.foes.find((f) => f.foe.uid === uid);
    if (!entry) return;
    const p = entry.root.position.clone();
    p.y = 1.6;
    this.fx.floatNumber(p, `+${amount}`, 'heal');
    this.repaint(entry);
  }

  pickables() {
    return this.foes.filter((f) => f.foe.alive).map((f) => f.root);
  }

  entryFor(obj) {
    let node = obj;
    while (node) {
      const found = this.foes.find((f) => f.root === node);
      if (found) return found;
      node = node.parent;
    }
    return null;
  }

  update(dt) {
    this.time += dt;
    for (const entry of this.foes) {
      if (entry.dead) {
        entry.fallT = (entry.fallT || 0) + dt;
        const k = Math.min(1, entry.fallT / 0.8);
        entry.root.rotation.z = k * 1.2;
        entry.root.position.y = -k * 1.6;
        entry.root.scale.setScalar(1 - k * 0.35);
        if (k >= 1) entry.root.visible = false;
        continue;
      }
      const bob = Math.sin(this.time * 1.6 + (entry.base.x * 0.7)) * 0.08;
      entry.root.position.y = bob;
      entry.body.rotation.y = Math.sin(this.time * 0.8 + entry.base.x) * 0.12;
      const ud = entry.body.userData || {};
      if (ud.runes) ud.runes.rotation.y += dt * 1.6;
      if (ud.motes) ud.motes.rotation.y -= dt * 2.2;
      if (ud.armR) {
        const swing = entry.lunge ? Math.sin(Math.min(1, entry.lunge.t / 0.26) * Math.PI) : 0;
        ud.armR.rotation.x = swing * -1.2;
      }
      entry.body.traverse((o) => {
        if (o.userData && o.userData.spin) o.rotation.y += dt * o.userData.spin;
      });
      const shards = entry.body.userData && entry.body.userData.shards;
      if (shards) shards.rotation.y = this.time * 0.55;
      const aura = entry.body.userData && entry.body.userData.aura;
      if (aura) {
        const pulse = 0.5 + 0.5 * Math.sin(this.time * 1.7);
        aura.material.opacity = 0.10 + pulse * 0.14;
        aura.scale.setScalar(0.97 + pulse * 0.06);
      }
      if (entry.lunge) {
        entry.lunge.t += dt;
        const k = Math.sin(Math.min(1, entry.lunge.t / 0.26) * Math.PI);
        entry.root.position.z = entry.base.z + k * 1.35;
        entry.root.position.x = entry.base.x + k * entry.lunge.dx;
        if (entry.lunge.t > 0.26) {
          entry.root.position.z = entry.base.z;
          entry.root.position.x = entry.base.x;
          entry.lunge = null;
        }
      }
      if (entry.hitT > 0) {
        entry.hitT -= dt;
        const k = Math.max(0, entry.hitT / 0.28);
        (entry.body.userData.meshes || entry.body.children).forEach((m) => {
          if (m.material && m.material.emissiveIntensity !== undefined) m.material.emissiveIntensity = 0.1 + k * 0.9;
        });
        entry.root.position.x = entry.base.x + Math.sin(k * 22) * 0.06 * k;
      }
      if (entry.foe.block > 0) entry.hpSprite.visible = true;
    }
  }

  clear() {
    this.foes = [];
    while (this.group.children.length) {
      const c = this.group.children.pop();
      this.group.remove(c);
    }
  }
}
