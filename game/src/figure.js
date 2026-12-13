// Every foe is a figure you can name at a glance - a knight, a mage, a hound, an
// imp - built from primitives at unit height and scaled by the encounter. Nothing
// loads from disk: the silhouette IS the art, so the game ships no models at all.
import { THREE } from './three-bridge.js';

function capsule(radius, length, seg = 8) {
  if (THREE.CapsuleGeometry) return new THREE.CapsuleGeometry(radius, length, 6, seg);
  return new THREE.CylinderGeometry(radius, radius, length + radius * 2, seg);
}

function palette(art) {
  const tint = new THREE.Color(art.color);
  return {
    base: new THREE.MeshStandardMaterial({
      color: tint, roughness: 0.58, metalness: 0.18,
      emissive: tint.clone().multiplyScalar(0.09),
    }),
    plate: new THREE.MeshStandardMaterial({
      color: tint.clone().multiplyScalar(0.62), roughness: 0.38, metalness: 0.45,
    }),
    cloth: new THREE.MeshStandardMaterial({
      color: tint.clone().multiplyScalar(0.5), roughness: 0.94, metalness: 0.02,
      side: THREE.DoubleSide,
    }),
    accent: new THREE.MeshStandardMaterial({
      color: art.glow, emissive: new THREE.Color(art.glow), emissiveIntensity: 1.2,
      roughness: 0.24, metalness: 0.4,
    }),
    dark: new THREE.MeshStandardMaterial({ color: 0x0c0911, roughness: 0.92, metalness: 0.08 }),
    bone: new THREE.MeshStandardMaterial({ color: 0xe6d8c4, roughness: 0.74, metalness: 0.04 }),
  };
}

class Rig {
  constructor() {
    this.g = new THREE.Group();
    this.meshes = [];
  }

  add(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.scale.set(sx, sy, sz);
    m.castShadow = true;
    this.meshes.push(m);
    this.g.add(m);
    return m;
  }

  limb(mat, r, len, x, y, z, rx = 0, rz = 0) {
    return this.add(capsule(r, len), mat, x, y, z, rx, 0, rz);
  }
}

function eyes(rig, m, count, y, z, spread = 0.075, r = 0.038) {
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * (spread * 2);
    rig.add(new THREE.SphereGeometry(r, 10, 8), m.accent, x, y, z);
  }
}

// ---- knight: plate armour, kite shield, longsword ----------------------------
function knight(rig, m, art) {
  for (const s of [-1, 1]) {
    rig.limb(m.plate, 0.125, 0.52, s * 0.19, 0.44, 0);
    rig.add(new THREE.BoxGeometry(0.22, 0.12, 0.34), m.plate, s * 0.19, 0.08, 0.06);
    rig.add(new THREE.SphereGeometry(0.17, 12, 10), m.base, s * 0.19, 0.68, 0);
  }
  rig.add(new THREE.CylinderGeometry(0.33, 0.44, 0.5, 10), m.plate, 0, 0.9, 0);
  rig.add(new THREE.CylinderGeometry(0.36, 0.32, 0.52, 10), m.plate, 0, 1.28, 0);
  rig.add(new THREE.OctahedronGeometry(0.11, 0), m.accent, 0, 1.3, 0.31);
  for (const s of [-1, 1]) {
    rig.add(new THREE.SphereGeometry(0.19, 12, 10), m.plate, s * 0.37, 1.5, 0, 0, 0, 0, 1, 0.8, 1);
    rig.limb(m.plate, 0.095, 0.42, s * 0.45, 1.16, 0, 0, s * 0.14);
    rig.add(new THREE.SphereGeometry(0.1, 10, 8), m.dark, s * 0.5, 0.9, 0.02);
  }
  rig.add(new THREE.BoxGeometry(0.27, 0.3, 0.27), m.dark, 0, 1.72, 0);
  rig.add(new THREE.BoxGeometry(0.23, 0.05, 0.04), m.accent, 0, 1.71, 0.145);
  rig.add(new THREE.ConeGeometry(0.05, 0.3, 5), m.accent, 0, 1.98, -0.02);
  // longsword in the right hand
  const sword = new THREE.Group();
  sword.position.set(0.56, 0.9, 0.06);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.0, 0.14), m.accent);
  blade.position.y = 0.52;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.09), m.plate);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 8), m.dark);
  grip.position.y = -0.11;
  sword.add(blade, guard, grip);
  rig.meshes.push(blade, guard, grip);
  rig.g.add(sword);
  // kite shield on the left
  const shield = new THREE.Group();
  shield.position.set(-0.55, 1.05, 0.12);
  const face = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 6), m.plate);
  face.rotation.set(Math.PI / 2, 0, Math.PI / 6);
  face.scale.set(1, 1, 1.5);
  const boss = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), m.accent);
  boss.position.z = 0.05;
  shield.add(face, boss);
  rig.meshes.push(face, boss);
  rig.g.add(shield);
  rig.add(new THREE.BoxGeometry(0.52, 1.15, 0.04), m.cloth, 0, 1.05, -0.24);
  rig.g.userData = { armR: sword, armL: shield, head: null };
  return 1.95;
}

// ---- mage: robe, hood, staff with a lit orb ---------------------------------
function mage(rig, m, art) {
  rig.add(new THREE.ConeGeometry(0.5, 1.5, 12), m.cloth, 0, 0.75, 0);
  rig.add(new THREE.CylinderGeometry(0.27, 0.4, 0.42, 10), m.cloth, 0, 1.5, 0);
  rig.add(new THREE.TorusGeometry(0.2, 0.035, 6, 16), m.accent, 0, 1.32, 0, Math.PI / 2, 0, 0);
  rig.add(new THREE.ConeGeometry(0.3, 0.52, 12), m.cloth, 0, 1.94, 0);
  rig.add(new THREE.SphereGeometry(0.17, 14, 12), m.dark, 0, 1.84, 0.04);
  eyes(rig, m, 2, 1.86, 0.18, 0.055);
  for (const s of [-1, 1]) {
    rig.add(new THREE.ConeGeometry(0.14, 0.56, 8), m.cloth, s * 0.34, 1.44, 0, 0, 0, s * 0.62);
    rig.add(new THREE.SphereGeometry(0.075, 10, 8), m.bone, s * 0.46, 1.18, 0.04);
  }
  // staff
  const staff = new THREE.Group();
  staff.position.set(0.56, 0, 0.05);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.035, 2.0, 8), m.dark);
  rod.position.y = 1.0;
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), m.accent);
  orb.position.y = 2.06;
  const cage = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.018, 6, 18), m.accent);
  cage.position.y = 2.06;
  cage.rotation.x = Math.PI / 3;
  staff.add(rod, orb, cage);
  rig.meshes.push(rod, orb, cage);
  rig.g.add(staff);
  const runes = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const r = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), m.accent);
    const a = (i / 3) * Math.PI * 2;
    r.position.set(Math.cos(a) * 0.3, 2.06 + Math.sin(a) * 0.18, Math.sin(a) * 0.3);
    runes.add(r);
    rig.meshes.push(r);
  }
  runes.position.x = 0.56;
  rig.g.add(runes);
  rig.g.userData = { armR: staff, armL: null, runes };
  return 2.2;
}

// ---- beast: a four-legged hound with a spined back --------------------------
function beast(rig, m, art) {
  rig.add(capsule(0.27, 0.72), m.base, 0, 0.72, 0, 0, 0, Math.PI / 2);
  rig.add(new THREE.SphereGeometry(0.3, 14, 12), m.base, 0, 0.68, -0.34);
  rig.add(capsule(0.15, 0.3), m.base, 0, 0.92, 0.4, -0.5, 0, 0);
  rig.add(new THREE.BoxGeometry(0.27, 0.25, 0.36), m.base, 0, 1.0, 0.62);
  rig.add(new THREE.BoxGeometry(0.17, 0.14, 0.24), m.base, 0, 0.94, 0.85);
  for (let i = 0; i < 5; i++) {
    rig.add(new THREE.ConeGeometry(0.018, 0.09, 4), m.bone, (i - 2) * 0.045, 0.86, 0.9, 0.4, 0, 0);
  }
  for (const s of [-1, 1]) {
    rig.add(new THREE.ConeGeometry(0.09, 0.24, 6), m.base, s * 0.13, 1.18, 0.56, -0.2, 0, s * 0.25);
    for (const z of [-0.4, 0.34]) rig.limb(m.base, 0.075, 0.44, s * 0.2, 0.28, z, 0, s * 0.05);
  }
  for (let i = 0; i < 3; i++) {
    rig.add(new THREE.ConeGeometry(0.06, 0.26, 5), m.accent, 0, 0.98, -0.1 + i * 0.26, -0.35, 0, 0);
  }
  rig.add(capsule(0.06, 0.5), m.base, 0, 0.8, -0.72, 0, 0, 1.1);
  eyes(rig, m, art.eyes || 3, 1.02, 0.82, 0.05, 0.032);
  rig.g.userData = { head: null };
  return 1.3;
}

// ---- imp: small, hunched, horned, with bat wings ---------------------------
function imp(rig, m, art) {
  rig.add(new THREE.SphereGeometry(0.3, 14, 12), m.base, 0, 0.52, 0, 0, 0, 0, 1, 0.95, 0.85);
  rig.add(new THREE.SphereGeometry(0.21, 14, 12), m.base, 0, 0.82, 0.04);
  for (const s of [-1, 1]) {
    rig.add(new THREE.ConeGeometry(0.045, 0.24, 5), m.dark, s * 0.13, 0.99, 0, 0, 0, s * 0.45);
    rig.limb(m.base, 0.06, 0.2, s * 0.16, 0.22, 0);
    // clawed hands
    for (let i = 0; i < 3; i++) {
      rig.add(new THREE.ConeGeometry(0.02, 0.11, 4), m.bone, s * (0.3 + i * 0.03), 0.42, 0.12, 0.5, 0, s * 0.3);
    }
    // bat wing: a flat tapered triangle fanned from the shoulder
    const wing = rig.add(new THREE.ConeGeometry(0.3, 0.5, 3), m.cloth, s * 0.34, 0.6, -0.12, 0, 0, s * 1.15);
    wing.scale.set(1, 1, 0.12);
  }
  rig.add(new THREE.SphereGeometry(0.09, 12, 10), m.dark, 0, 0.78, 0.18);
  eyes(rig, m, art.eyes || 2, 0.84, 0.2, 0.055, 0.036);
  rig.add(capsule(0.045, 0.24), m.base, 0, 0.52, -0.26, 0.7, 0, 0);
  rig.g.userData = { head: null };
  return 1.05;
}

// ---- construct: a hovering sentry core inside three turning rings ----------
function sentry(rig, m, art) {
  rig.add(new THREE.CylinderGeometry(0.34, 0.44, 0.3, 8), m.plate, 0, 0.15, 0);
  rig.add(new THREE.SphereGeometry(0.3, 16, 12), m.accent, 0, 1.05, 0);
  rig.add(new THREE.OctahedronGeometry(0.42, 0), m.plate, 0, 1.05, 0);
  for (let i = 0; i < 3; i++) {
    const ring = rig.add(new THREE.TorusGeometry(0.55 + i * 0.06, 0.022, 6, 26), m.accent, 0, 1.05, 0, i * 0.9, i * 1.2, 0);
    ring.userData.spin = 0.6 + i * 0.5;
  }
  for (const s of [-1, 1]) {
    rig.add(new THREE.ConeGeometry(0.12, 0.6, 5), m.plate, s * 0.62, 1.32, 0, 0, 0, s * 0.7);
  }
  rig.add(new THREE.BoxGeometry(0.16, 0.1, 0.1), m.dark, 0, 1.2, 0.34);
  rig.add(new THREE.SphereGeometry(0.05, 10, 8), m.accent, 0, 1.2, 0.39);
  rig.g.userData = { head: null };
  return 1.7;
}

// ---- wisp: a floating ember with orbiting motes -----------------------------
function wisp(rig, m, art) {
  rig.add(new THREE.SphereGeometry(0.3, 16, 12), m.accent, 0, 1.05, 0);
  rig.add(new THREE.SphereGeometry(0.48, 16, 12), new THREE.MeshBasicMaterial({
    color: art.glow, transparent: true, opacity: 0.14, depthWrite: false,
  }), 0, 1.05, 0);
  const motes = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const mote = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), m.accent);
    mote.position.set(Math.cos(a) * 0.42, 1.05 + Math.sin(a * 1.7) * 0.28, Math.sin(a) * 0.42);
    motes.add(mote);
    rig.meshes.push(mote);
  }
  rig.g.add(motes);
  rig.add(new THREE.ConeGeometry(0.16, 0.5, 8), m.accent, 0, 0.7, 0, Math.PI, 0, 0);
  eyes(rig, m, art.eyes || 2, 1.1, 0.26, 0.06, 0.04);
  rig.g.userData = { motes };
  return 1.5;
}

// ---- puppet: a marionette hung from its own crossbar -----------------------
function puppet(rig, m) {
  rig.add(new THREE.BoxGeometry(0.66, 0.06, 0.06), m.dark, 0, 2.05, 0);
  for (const s of [-1, 1]) {
    rig.add(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 4), m.bone, s * 0.26, 1.78, 0);
    rig.add(new THREE.CylinderGeometry(0.008, 0.008, 0.62, 4), m.bone, s * 0.13, 1.72, 0);
  }
  rig.add(new THREE.BoxGeometry(0.34, 0.52, 0.24), m.base, 0, 1.24, 0);
  rig.add(new THREE.SphereGeometry(0.19, 14, 12), m.base, 0, 1.62, 0);
  rig.add(new THREE.BoxGeometry(0.2, 0.05, 0.02), m.dark, 0, 1.6, 0.16);
  eyes(rig, m, 2, 1.65, 0.16, 0.05, 0.028);
  for (const s of [-1, 1]) {
    rig.limb(m.base, 0.055, 0.42, s * 0.26, 1.1, 0, 0, s * 0.22);
    rig.limb(m.base, 0.06, 0.44, s * 0.11, 0.62, 0, 0, s * 0.08);
  }
  rig.add(new THREE.ConeGeometry(0.16, 0.3, 6), m.accent, 0, 1.86, 0);
  rig.g.userData = { head: null };
  return 2.15;
}

// ---- bell: a bronze bell that walks on stubby legs ------------------------
function bell(rig, m, art) {
  rig.add(new THREE.CylinderGeometry(0.22, 0.82, 1.4, 16, 1, true), m.plate, 0, 1.1, 0);
  rig.add(new THREE.TorusGeometry(0.72, 0.06, 8, 26), m.accent, 0, 0.42, 0, Math.PI / 2, 0, 0);
  rig.add(new THREE.SphereGeometry(0.14, 12, 10), m.accent, 0, 0.3, 0);
  rig.add(new THREE.TorusGeometry(0.2, 0.05, 8, 18), m.plate, 0, 1.82, 0, Math.PI / 2, 0, 0);
  for (const s of [-1, 1]) {
    rig.limb(m.plate, 0.08, 0.3, s * 0.3, 0.3, 0);
  }
  eyes(rig, m, art.eyes || 2, 0.86, 0.62, 0.09, 0.045);
  rig.add(new THREE.ConeGeometry(0.06, 0.34, 5), m.accent, 0, 1.95, 0);
  rig.g.userData = { head: null };
  return 2.1;
}

// ---- king: the crowned boss, robed and holding a sceptre ------------------
function king(rig, m, art) {
  rig.add(new THREE.ConeGeometry(1.0, 2.5, 14), m.cloth, 0, 1.25, 0);
  rig.add(new THREE.CylinderGeometry(0.52, 0.72, 0.8, 12), m.plate, 0, 2.6, 0);
  rig.add(new THREE.TorusGeometry(0.34, 0.06, 8, 22), m.accent, 0, 2.95, 0, Math.PI / 2, 0, 0);
  for (const s of [-1, 1]) {
    rig.add(new THREE.SphereGeometry(0.26, 14, 12), m.plate, s * 0.62, 2.85, 0, 0, 0, 0, 1, 0.8, 1);
    rig.limb(m.plate, 0.13, 0.8, s * 0.74, 2.2, 0, 0, s * 0.2);
  }
  rig.add(new THREE.SphereGeometry(0.3, 16, 14), m.bone, 0, 3.26, 0);
  rig.add(new THREE.SphereGeometry(0.26, 14, 12), m.dark, 0, 3.24, 0.08);
  eyes(rig, m, 5, 3.28, 0.28, 0.072, 0.035);
  // five-spike crown
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    rig.add(new THREE.ConeGeometry(0.09, 0.5, 5), m.accent, Math.cos(a) * 0.24, 3.62, Math.sin(a) * 0.24, 0, 0, Math.cos(a) * 0.18);
  }
  rig.add(new THREE.TorusGeometry(0.29, 0.035, 6, 20), m.plate, 0, 3.44, 0, Math.PI / 2, 0, 0);
  // sceptre
  const sceptre = new THREE.Group();
  sceptre.position.set(0.72, 1.9, 0.16);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 1.9, 8), m.plate);
  rod.position.y = 0.6;
  const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), m.accent);
  head.position.y = 1.6;
  sceptre.add(rod, head);
  rig.meshes.push(rod, head);
  rig.g.add(sceptre);
  rig.add(new THREE.BoxGeometry(1.5, 2.1, 0.05), m.cloth, 0, 2.1, -0.62);
  rig.g.userData = { armR: sceptre, head: null };
  return 3.9;
}

const BUILDERS = { knight, mage, beast, imp, sentry, wisp, puppet, bell, king };

export function buildFigure(kind, art) {
  const rig = new Rig();
  const m = palette(art);
  const height = (BUILDERS[kind] || BUILDERS.imp)(rig, m, art);
  rig.g.userData = Object.assign({ meshes: rig.meshes, height }, rig.g.userData || {});
  return rig.g;
}
