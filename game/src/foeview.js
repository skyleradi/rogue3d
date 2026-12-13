// Foes in 3D. Each body is assembled from a few primitives from its art numbers, so
// silhouettes differ without an image file; the intent badge above the head is what
// the player actually plans against, and the health bar carries the name.
import { THREE } from './three-bridge.js';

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
  g.font = 'bold 34px Georgia, serif';
  g.textAlign = 'center';
  g.lineWidth = 7;
  g.strokeStyle = 'rgba(6,4,10,0.9)';
  g.strokeText(foe.name, 256, 38);
  g.fillStyle = foe.elite ? '#ffd08a' : foe.boss ? '#ff9ad0' : '#efe4d6';
  g.fillText(foe.name, 256, 38);
  // bar - wide and tall enough to read at 1280x800 from the combat camera
  const w = 372;
  const x = (512 - w) / 2;
  g.fillStyle = 'rgba(8,5,12,0.92)';
  g.fillRect(x - 6, 50, w + 12, 46);
  g.fillStyle = '#3b1018';
  g.fillRect(x, 56, w, 34);
  const frac = Math.max(0, foe.hp / foe.maxHp);
  const grad = g.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#ff5b4a');
  grad.addColorStop(1, '#ffb27a');
  g.fillStyle = grad;
  g.fillRect(x, 56, w * frac, 34);
  g.strokeStyle = 'rgba(255,220,190,0.45)';
  g.lineWidth = 3;
  g.strokeRect(x, 56, w, 34);
  g.font = 'bold 27px Georgia, serif';
  g.fillStyle = '#fff6ee';
  g.fillText(`${foe.hp} / ${foe.maxHp}`, 256, 82);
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
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: art.color, roughness: 0.55, metalness: 0.25, emissive: new THREE.Color(art.glow).multiplyScalar(0.12) });
    const accent = new THREE.MeshStandardMaterial({ color: art.glow, emissive: new THREE.Color(art.glow), emissiveIntensity: 0.9, roughness: 0.3 });
    const s = art.size;
    const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, rz);
      mesh.castShadow = true;
      g.add(mesh);
      return mesh;
    };
    switch (art.shape) {
      case 'mite':
        add(new THREE.IcosahedronGeometry(0.62, 1), mat, 0, 0.7, 0);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          add(new THREE.CylinderGeometry(0.045, 0.02, 0.7, 5), mat, Math.cos(a) * 0.55, 0.35, Math.sin(a) * 0.55, Math.cos(a) * 0.7, 0, Math.sin(a) * 0.7);
        }
        break;
      case 'hound':
        add(new THREE.CapsuleGeometry ? new THREE.CapsuleGeometry(0.42, 0.9, 6, 12) : new THREE.CylinderGeometry(0.42, 0.42, 1.6, 12), mat, 0, 0.85, 0, 0, 0, Math.PI / 2);
        add(new THREE.ConeGeometry(0.3, 0.6, 6), mat, 0.95, 1.05, 0, 0, 0, -Math.PI / 2.4);
        for (const zz of [-0.28, 0.28]) add(new THREE.CylinderGeometry(0.09, 0.07, 0.75, 6), mat, -0.15, 0.35, zz);
        break;
      case 'sentry':
        add(new THREE.BoxGeometry(0.9, 1.5, 0.5), mat, 0, 1.0, 0);
        add(new THREE.OctahedronGeometry(0.42, 0), accent, 0, 1.85, 0);
        for (const x of [-0.75, 0.75]) add(new THREE.ConeGeometry(0.16, 0.8, 5), accent, x, 1.5, 0, 0, 0, x > 0 ? -0.4 : 0.4);
        break;
      case 'wisp':
        add(new THREE.SphereGeometry(0.5, 18, 14), accent, 0, 1.0, 0);
        add(new THREE.SphereGeometry(0.72, 16, 12), new THREE.MeshBasicMaterial({ color: art.glow, transparent: true, opacity: 0.16 }), 0, 1.0, 0);
        for (let i = 0; i < 3; i++) add(new THREE.SphereGeometry(0.13, 10, 8), accent, Math.cos(i * 2.1) * 0.42, 0.62 - i * 0.12, Math.sin(i * 2.1) * 0.42);
        break;
      case 'marionette':
        add(new THREE.BoxGeometry(0.62, 1.0, 0.4), mat, 0, 0.95, 0);
        add(new THREE.SphereGeometry(0.36, 16, 12), mat, 0, 1.72, 0);
        for (const x of [-0.5, 0.5]) add(new THREE.CylinderGeometry(0.07, 0.07, 0.9, 5), mat, x, 1.0, 0, 0, 0, x > 0 ? 0.5 : -0.5);
        for (const x of [-0.2, 0.2]) add(new THREE.CylinderGeometry(0.015, 0.015, 1.1, 4), accent, x, 2.5, 0);
        break;
      case 'monk':
        add(new THREE.ConeGeometry(0.66, 1.7, 10), mat, 0, 0.95, 0);
        add(new THREE.SphereGeometry(0.34, 16, 12), mat, 0, 1.9, 0);
        add(new THREE.TorusGeometry(0.5, 0.05, 8, 24), accent, 0, 1.1, 0, Math.PI / 2, 0, 0);
        break;
      case 'warden':
        add(new THREE.BoxGeometry(1.1, 1.5, 0.7), mat, 0, 1.0, 0);
        add(new THREE.BoxGeometry(0.55, 0.5, 0.55), mat, 0, 1.95, 0);
        add(new THREE.TorusGeometry(0.55, 0.09, 8, 20), accent, 0, 1.35, 0.36, 0, 0, 0);
        for (const x of [-0.95, 0.95]) add(new THREE.ConeGeometry(0.2, 0.9, 6), accent, x, 1.5, 0, 0, 0, x > 0 ? -0.5 : 0.5);
        break;
      case 'bell':
        add(new THREE.CylinderGeometry(0.2, 0.85, 1.5, 14, 1, true), mat, 0, 1.1, 0);
        add(new THREE.TorusGeometry(0.35, 0.07, 8, 20), accent, 0, 1.95, 0, Math.PI / 2, 0, 0);
        add(new THREE.SphereGeometry(0.16, 12, 10), accent, 0, 0.32, 0);
        break;
      case 'crown':
        add(new THREE.CylinderGeometry(0.55, 1.15, 1.9, 9), mat, 0, 1.15, 0);
        add(new THREE.SphereGeometry(0.5, 18, 14), mat, 0, 2.25, 0);
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2;
          add(new THREE.ConeGeometry(0.11, 0.7, 5), accent, Math.cos(a) * 0.42, 2.72, Math.sin(a) * 0.42);
        }
        add(new THREE.TorusGeometry(1.0, 0.06, 8, 28), accent, 0, 0.35, 0, Math.PI / 2, 0, 0);
        // A broken halo of shards orbiting the crown: cheap geometry, but it
        // stops the boss reading as a plain cone in a wide shot.
        {
          const shards = new THREE.Group();
          for (let i = 0; i < 7; i++) {
            const a = (i / 7) * Math.PI * 2;
            const sh = new THREE.Mesh(new THREE.TetrahedronGeometry(0.17 + (i % 3) * 0.05, 0), accent);
            sh.position.set(Math.cos(a) * 1.55, 1.5 + (i % 4) * 0.45, Math.sin(a) * 1.55);
            sh.rotation.set(a, a * 1.7, 0);
            shards.add(sh);
          }
          g.add(shards);
          g.userData.shards = shards;
        }
        // floor aura - a wide additive disc so the boss owns its patch of floor
        {
          const aura = new THREE.Mesh(
            new THREE.RingGeometry(1.25, 2.5, 48),
            new THREE.MeshBasicMaterial({ color: art.glow, transparent: true, opacity: 0.16, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
          );
          aura.rotation.x = -Math.PI / 2;
          aura.position.y = 0.015;
          g.add(aura);
          g.userData.aura = aura;
        }
        break;
      default:
        add(new THREE.DodecahedronGeometry(0.8, 0), mat, 0, 1.0, 0);
    }
    // eyes
    const eyeCount = art.eyes || 2;
    for (let i = 0; i < eyeCount; i++) {
      const spread = (i - (eyeCount - 1) / 2) * 0.19;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), accent);
      eye.position.set(spread, art.shape === 'sentry' ? 1.15 : 1.5, 0.34);
      g.add(eye);
    }
    g.scale.setScalar(s);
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
      const badge = Math.min(1.35, Math.max(1.0, top * 0.42));
      const hpScale = Math.min(2.15, Math.max(1.5, top * 0.62));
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
        entry.body.children.forEach((m) => {
          if (m.material && m.material.emissiveIntensity !== undefined) m.material.emissiveIntensity = 0.12 + k * 0.9;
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
