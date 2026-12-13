// Visual feedback: hit sparks, block shards and the damage numbers that land.
// Each effect is a short-lived object the stage updates and then forgets.
import { THREE } from './three-bridge.js';

const NUMBER_STYLE = {
  damage: { color: '#ff8a5c', size: 92 },
  block: { color: '#7fd0ff', size: 76 },
  heal: { color: '#8cf0a8', size: 76 },
  buff: { color: '#e4c8ff', size: 70 },
};

function numberTexture(text, kind) {
  const style = NUMBER_STYLE[kind] || NUMBER_STYLE.damage;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 128);
  g.font = `bold ${style.size}px Georgia, "Times New Roman", serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 10;
  g.strokeStyle = 'rgba(8,4,12,0.92)';
  g.strokeText(text, 128, 66);
  g.fillStyle = style.color;
  g.fillText(text, 128, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export class Fx {
  constructor(stage) {
    this.stage = stage;
    this.items = [];
    this.sparks = [];
    this.geo = new THREE.BufferGeometry();
    this.particleCount = 260;
    this.positions = new Float32Array(this.particleCount * 3);
    this.colors = new Float32Array(this.particleCount * 3);
    this.velocities = [];
    for (let i = 0; i < this.particleCount; i++) {
      this.positions[i * 3 + 1] = -100;
      this.velocities.push(new THREE.Vector3());
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    const mat = new THREE.PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
    this.stage.scene.add(this.points);
    this.cursor = 0;
  }

  burst(position, color = 0xffa060, count = 26, power = 1) {
    const c = new THREE.Color(color);
    for (let i = 0; i < count; i++) {
      const idx = this.cursor % this.particleCount;
      this.cursor++;
      this.positions[idx * 3] = position.x;
      this.positions[idx * 3 + 1] = position.y;
      this.positions[idx * 3 + 2] = position.z;
      this.colors[idx * 3] = c.r;
      this.colors[idx * 3 + 1] = c.g;
      this.colors[idx * 3 + 2] = c.b;
      const v = new THREE.Vector3(
        (Math.random() - 0.5) * 5 * power,
        1.4 + Math.random() * 4 * power,
        (Math.random() - 0.5) * 3 * power,
      );
      this.velocities[idx] = v;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }

  floatNumber(position, text, kind = 'damage') {
    const tex = numberTexture(text, kind);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(position);
    sprite.position.y += 0.6;
    sprite.scale.set(1.5, 0.75, 1);
    this.stage.scene.add(sprite);
    this.items.push({ sprite, life: 0, ttl: 1.1, vy: 1.9, kind, tex, mat });
  }

  shake(object, strength = 0.12, seconds = 0.25) {
    if (!object) return;
    object.userData.shake = { t: 0, seconds, strength, base: object.position.clone() };
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.life += dt;
      const k = it.life / it.ttl;
      it.sprite.position.y += it.vy * dt;
      it.vy *= 0.965;
      it.mat.opacity = Math.max(0, 1 - k * k);
      const pop = 1 + Math.sin(Math.min(1, k * 3) * Math.PI) * 0.25;
      it.sprite.scale.set(1.5 * pop, 0.75 * pop, 1);
      if (it.life >= it.ttl) {
        this.stage.scene.remove(it.sprite);
        it.tex.dispose();
        it.mat.dispose();
        this.items.splice(i, 1);
      }
    }
    for (let i = 0; i < this.particleCount; i++) {
      const v = this.velocities[i];
      if (!v || v.lengthSq() === 0) continue;
      v.y -= 9.5 * dt;
      this.positions[i * 3] += v.x * dt;
      this.positions[i * 3 + 1] += v.y * dt;
      this.positions[i * 3 + 2] += v.z * dt;
      if (this.positions[i * 3 + 1] < -0.2) {
        this.positions[i * 3 + 1] = -100;
        v.set(0, 0, 0);
      }
    }
    this.geo.attributes.position.needsUpdate = true;
  }
}
