// Every foe is a figure you can name at a glance - a knight, a mage, a hound, an
// imp - sculpted at unit height from lathed profiles, swept tubes and bevelled
// plates, then scaled by the encounter. Nothing loads from disk: the silhouette IS
// the art, so the game ships no models at all.
//
// Three tricks carry the look, and none of them cost a file:
//   * lathe   - a hand-drawn radius/height profile becomes a smooth robe, greave or
//               bell, so cloth has folds instead of straight cone sides
//   * tube    - a curve swept with a radius gives horns, tails and staves that bend
//   * shade   - every vertex is tinted by its own height, a fake ambient occlusion
//               baked into the geometry, so plate and cloth fall off into shadow
import { THREE } from './three-bridge.js';

const V2 = (x, y) => new THREE.Vector2(x, y);

// A tileable grain, built once from two octaves of value noise. Bound as a bump map
// on every surface it is what stops armour reading as moulded clay: the silhouette
// stays procedural, but the surface finally has a tooth.
let _grain = null;
function grain() {
  if (_grain) return _grain;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);

  const lattice = (n) => {
    const a = new Float32Array(n * n);
    for (let i = 0; i < a.length; i++) a[i] = Math.random();
    return a;
  };
  const sample = (a, n, x, y) => {
    const fx = (x / size) * n;
    const fy = (y / size) * n;
    const x0 = Math.floor(fx) % n;
    const y0 = Math.floor(fy) % n;
    const x1 = (x0 + 1) % n;
    const y1 = (y0 + 1) % n;
    const tx = fx - Math.floor(fx);
    const ty = fy - Math.floor(fy);
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const top = a[y0 * n + x0] * (1 - sx) + a[y0 * n + x1] * sx;
    const bot = a[y1 * n + x0] * (1 - sx) + a[y1 * n + x1] * sx;
    return top * (1 - sy) + bot * sy;
  };
  const fine = lattice(32);
  const coarse = lattice(8);
  const streak = lattice(64);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = sample(fine, 32, x, y) * 0.45 + sample(coarse, 8, x, y) * 0.35 + sample(streak, 64, x, y) * 0.2;
      const k = (y * size + x) * 4;
      const g8 = 118 + v * 96;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = g8;
      img.data[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = 4;
  _grain = tex;
  return tex;
}

function capsule(radius, length, seg = 14) {
  if (THREE.CapsuleGeometry) return new THREE.CapsuleGeometry(radius, length, 6, seg);
  return new THREE.CylinderGeometry(radius, radius, length + radius * 2, seg);
}

// Vertex-height shading: bright at the top, sunk at the bottom. A single lathe
// turns from a plastic tube into a lit surface because of this, not because of a
// texture, so the whole game still ships as source.
function shade(geo, color, opts = {}) {
  const pos = geo.attributes && geo.attributes.position;
  if (!pos) return geo;
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const span = Math.max(1e-4, bb.max.y - bb.min.y);
  const base = new THREE.Color(color);
  const top = opts.top === undefined ? 0.98 : opts.top;
  const bot = opts.bot === undefined ? 0.34 : opts.bot;
  const curve = opts.curve === undefined ? 0.85 : opts.curve;
  const arr = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const t = Math.pow(Math.min(1, Math.max(0, (pos.getY(i) - bb.min.y) / span)), curve);
    const k = bot + (top - bot) * t;
    arr[i * 3] = base.r * k;
    arr[i * 3 + 1] = base.g * k;
    arr[i * 3 + 2] = base.b * k;
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(arr, 3));
  return geo;
}

// A lathed solid from [radius, height] pairs, optionally a slice of the turn so it
// can be a cape or half a hood rather than something you could put on a lathe.
function lathe(pairs, color, seg = 26, shadeOpts = {}, phiStart = 0, phiLen = Math.PI * 2) {
  const geo = new THREE.LatheGeometry(pairs.map(([r, y]) => V2(r, y)), seg, phiStart, phiLen);
  return shade(geo, color, shadeOpts);
}

function tube(points, radius, color, opts = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const geo = new THREE.TubeGeometry(curve, opts.seg || 20, radius, opts.rad || 8, false);
  return shade(geo, color, opts.shade || {});
}

// An extruded, bevelled solid from a 2D outline. The bevel is what separates a
// shield from a slab: every edge catches a highlight.
function extruded(outline, depth, color, opts = {}) {
  const shape = new THREE.Shape();
  outline.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: opts.bevel !== false,
    bevelThickness: opts.bevelThickness === undefined ? depth * 0.35 : opts.bevelThickness,
    bevelSize: opts.bevelSize === undefined ? depth * 0.3 : opts.bevelSize,
    bevelSegments: opts.bevelSegments || 2,
    curveSegments: 8,
  });
  geo.center();
  return shade(geo, color, opts.shade || {});
}

function jitter(geo, amount) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(
      i,
      pos.getX(i) + (Math.random() - 0.5) * amount,
      pos.getY(i) + (Math.random() - 0.5) * amount,
      pos.getZ(i) + (Math.random() - 0.5) * amount,
    );
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

class Rig {
  constructor(art) {
    this.g = new THREE.Group();
    this.meshes = [];
    const base = new THREE.Color(art.color);
    const glow = new THREE.Color(art.glow);
    const metal = base.clone().lerp(new THREE.Color(0xffffff), 0.14);
    const deep = base.clone().multiplyScalar(0.45);
    const clothTint = base.clone().multiplyScalar(0.8);
    const g = grain();

    this.c = { base, glow, metal, deep, cloth: clothTint };
    this.m = {
      // armour: real metal needs an environment to reflect, or it turns to soot
      plate: new THREE.MeshPhysicalMaterial({
        vertexColors: true, metalness: 0.72, roughness: 0.38,
        clearcoat: 0.4, clearcoatRoughness: 0.4, envMapIntensity: 0.95,
        bumpMap: g, bumpScale: 0.014,
      }),
      // cloth: rough and light-catching. Standard rather than physical here on
      // purpose: a robe covers half the screen, and the sheen lobe is the most
      // expensive thing in the shader.
      cloth: new THREE.MeshStandardMaterial({
        vertexColors: true, metalness: 0.02, roughness: 0.96, side: THREE.DoubleSide,
        bumpMap: g, bumpScale: 0.02,
      }),
      skin: new THREE.MeshStandardMaterial({
        vertexColors: true, metalness: 0.04, roughness: 0.78, bumpMap: g, bumpScale: 0.012,
      }),
      bone: new THREE.MeshStandardMaterial({
        vertexColors: true, metalness: 0.02, roughness: 0.66, bumpMap: g, bumpScale: 0.01,
      }),
      dark: new THREE.MeshStandardMaterial({ color: deep.clone().multiplyScalar(0.35), metalness: 0.2, roughness: 0.86 }),
      glow: new THREE.MeshBasicMaterial({ color: glow, toneMapped: false }),
    };
    // Every vertex-coloured material carries the tint it falls back to, so a raw
    // SphereGeometry that arrives without a colour attribute still gets shaded
    // instead of rendering as a black hole.
    this.m.plate.userData.tint = metal;
    this.m.cloth.userData.tint = clothTint;
    this.m.skin.userData.tint = base.clone().lerp(new THREE.Color(0xffffff), 0.12);
    this.m.bone.userData.tint = new THREE.Color(0xe6d8c4);
    this.tints = { metal, cloth: clothTint, base, deep, glow };
  }

  add(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.scale.set(sx, sy, sz);
    m.castShadow = true;
    m.receiveShadow = true;
    this.meshes.push(m);
    this.g.add(m);
    return m;
  }

  limb(mat, r, len, x, y, z, rx = 0, rz = 0) {
    return this.add(capsule(r, len), mat, x, y, z, rx, 0, rz);
  }

  // Both sides of a body, same call, mirrored in x.
  pair(fn) {
    fn(-1);
    fn(1);
  }
}

// A soft additive halo so an emissive part bleeds light like a real bulb would.
// Cheaper and steadier than a post-process bloom pass, which would need a composer.
function halo(rig, color, size, x, y, z, parent) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.28, 'rgba(255,255,255,0.42)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.SpriteMaterial({
    map: tex, color, transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const s = new THREE.Sprite(mat);
  s.scale.set(size, size, 1);
  s.position.set(x, y, z);
  (parent || rig.g).add(s);
  return s;
}

function eyes(rig, count, y, z, spread = 0.075, r = 0.038, z2 = -0.01) {
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * (spread * 2);
    const e = rig.add(new THREE.SphereGeometry(r, 12, 10), rig.m.glow, x, y, z + (i % 2 ? z2 : 0));
    e.castShadow = false;
  }
}

// ---- knight: articulated plate, kite shield, longsword ----------------------
function knight(rig, m) {
  const { metal } = rig.tints;
  const steel = 0xa9b2c6;

  // legs: greave lathed to the shape of a calf, sabaton with a pointed toe
  rig.pair((s) => {
    rig.add(lathe([[0.10, 0.12], [0.13, 0.30], [0.155, 0.50], [0.13, 0.62]], metal), m.plate, s * 0.175, 0.12, 0);
    rig.add(extruded([[-0.11, -0.16], [0.12, -0.16], [0.13, 0.02], [-0.12, 0.04]], 0.16, metal, { bevelSize: 0.02 }),
      m.plate, s * 0.175, 0.07, 0.05, 0, Math.PI / 2, 0);
    // poleyn: a hinged knee cop, the piece that makes the silhouette read knight
    rig.add(new THREE.SphereGeometry(0.115, 16, 12), m.plate, s * 0.175, 0.60, 0.03, 0, 0, 0, 1, 0.85, 1);
    // cuisse
    rig.add(lathe([[0.145, 0.60], [0.175, 0.80], [0.155, 0.98]], metal), m.plate, s * 0.175, 0.60, 0);
  });

  // skirt of tassets: separate overlapped plates, not one cone
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    rig.add(extruded([[-0.085, -0.15], [0.085, -0.15], [0.07, 0.11], [-0.07, 0.11]], 0.03, metal, { bevelSize: 0.012 }),
      m.plate, Math.cos(a) * 0.285, 0.93, Math.sin(a) * 0.285, 0.18, -a + Math.PI / 2, 0);
  }

  // cuirass: barrel that swells at the chest and pinches to the waist
  rig.add(lathe([[0.245, 0.98], [0.285, 1.12], [0.315, 1.30], [0.315, 1.46], [0.265, 1.58], [0.17, 1.64]], metal, 30), m.plate, 0, 0, 0);
  // central ridge and belt
  rig.add(new THREE.BoxGeometry(0.055, 0.52, 0.06), m.plate, 0, 1.28, 0.30, 0.02, 0, 0);
  rig.add(lathe([[0.30, 1.02], [0.31, 1.06]], 0x2a2434), m.dark, 0, 0, 0);

  // pauldrons: layered lames, each a partial lathe so it wraps the shoulder
  rig.pair((s) => {
    rig.add(lathe([[0.10, 0.00], [0.20, 0.05], [0.24, 0.13], [0.21, 0.20]], metal, 20, { top: 1.25 }, Math.PI * 0.55, Math.PI * 0.9),
      m.plate, s * 0.25, 1.50, 0, 0, 0, s * 0.22);
    rig.add(lathe([[0.09, 0.00], [0.19, 0.04], [0.21, 0.09]], metal, 18, { top: 1.22 }, Math.PI * 0.5, Math.PI * 1.0),
      m.plate, s * 0.28, 1.38, 0, 0, 0, s * 0.45);
    // rerebrace and vambrace, hinged at the elbow by a small couter
    rig.limb(m.plate, 0.088, 0.30, s * 0.335, 1.28, 0, 0, s * 0.16);
    rig.add(new THREE.SphereGeometry(0.085, 14, 12), m.plate, s * 0.365, 1.10, 0.01);
    rig.limb(m.plate, 0.078, 0.30, s * 0.385, 0.95, 0.03, 0.1, s * 0.10);
    // gauntlet
    rig.add(extruded([[-0.06, -0.09], [0.06, -0.09], [0.055, 0.05], [-0.055, 0.05]], 0.10, metal, { bevelSize: 0.015 }),
      m.plate, s * 0.40, 0.80, 0.04);
  });

  // gorget + helm: dome lathed to a point, visor slit, crest swept back
  rig.add(lathe([[0.13, 1.60], [0.155, 1.66], [0.12, 1.70]], metal), m.plate, 0, 0, 0);
  rig.add(lathe([[0.125, 1.66], [0.155, 1.74], [0.16, 1.84], [0.135, 1.94], [0.06, 2.00]], metal, 24), m.plate, 0, 0, 0);
  rig.add(new THREE.BoxGeometry(0.20, 0.035, 0.05), m.dark, 0, 1.83, 0.145);
  rig.add(tube([[-0.02, 2.00, 0.02], [0.0, 2.16, -0.04], [0.02, 2.24, -0.20], [0.02, 2.16, -0.36], [0.0, 2.02, -0.44]], 0.028, rig.c.glow, { seg: 22, rad: 6 }), m.glow);
  halo(rig, rig.c.glow, 0.9, 0, 2.12, -0.2);
  // the four eyes sit inside the visor, so this one is not a man under the helm
  eyes(rig, 4, 1.83, 0.16, 0.045, 0.022);

  // longsword: tapered blade with a fuller, crossguard, wheel pommel
  const armR = new THREE.Group();
  armR.position.set(0.40, 1.00, 0.05);
  const blade = new THREE.Mesh(
    extruded([[-0.045, -0.10], [0.045, -0.10], [0.045, 0.86], [0.0, 1.02], [-0.045, 0.86]], 0.028,
      new THREE.Color(0xd8e2f2), { bevelSize: 0.012, bevelThickness: 0.02 }),
    m.plate,
  );
  blade.position.y = 0.50;
  const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.86, 0.012), m.dark);
  fuller.position.set(0, 0.46, 0.018);
  const guard = new THREE.Mesh(extruded([[-0.17, -0.028], [0.17, -0.028], [0.17, 0.028], [-0.17, 0.028]], 0.045,
    rig.c.metal, { bevelSize: 0.014 }), m.plate);
  guard.position.y = 0.02;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.20, 10), m.dark);
  grip.position.y = -0.11;
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 12), m.plate);
  pommel.position.y = -0.23;
  armR.add(blade, fuller, guard, grip, pommel);
  rig.meshes.push(blade, guard, grip, pommel);
  rig.g.add(armR);

  // kite shield: a heater outline with a raised rim and a boss
  const armL = new THREE.Group();
  armL.position.set(-0.42, 0.98, 0.12);
  armL.rotation.z = 0.12;
  const shield = new THREE.Mesh(
    extruded([[-0.26, 0.30], [0.26, 0.30], [0.26, -0.02], [0.0, -0.36], [-0.26, -0.02]], 0.05, rig.c.metal, { bevelSize: 0.018 }),
    m.plate,
  );
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.018, 8, 26), m.plate);
  rim.position.z = 0.03;
  rim.scale.set(1, 1.05, 1);
  const boss = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), m.plate);
  boss.position.z = 0.05;
  const sigil = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), m.glow);
  sigil.position.z = 0.09;
  armL.add(shield, rim, boss, sigil);
  rig.meshes.push(shield, boss, sigil);
  rig.g.add(armL);
  halo(rig, rig.c.glow, 0.55, 0, 0, 0.10, armL);

  // a cape that hangs off the back, lathed as half a cone so it curves
  rig.add(lathe([[0.30, 1.52], [0.36, 1.15], [0.42, 0.72], [0.46, 0.34]], rig.c.cloth, 22, { top: 1.2, bot: 0.5 }, Math.PI * 0.62, Math.PI * 0.76), m.cloth, 0, 0, -0.04);
  rig.g.userData = { armR, armL, head: null, steel };
  return 2.05;
}

// ---- mage: a robe with real folds, a deep hood, a staff holding light --------
function mage(rig, m) {
  const { cloth } = rig.tints;

  // robe: hem folded twice so the skirt reads as fabric, not a cone
  rig.add(lathe([
    [0.50, 0.02], [0.47, 0.06], [0.52, 0.14], [0.45, 0.20], [0.44, 0.42],
    [0.38, 0.74], [0.31, 1.02], [0.28, 1.22], [0.30, 1.38], [0.25, 1.50],
  ], cloth, 30, { top: 1.22, bot: 0.46 }), m.cloth, 0, 0, 0);
  // sash
  rig.add(lathe([[0.295, 1.14], [0.31, 1.20], [0.295, 1.24]], rig.c.base, 26), m.cloth, 0, 0, 0);
  rig.add(new THREE.TorusGeometry(0.30, 0.022, 6, 24), m.glow, 0, 1.19, 0, Math.PI / 2, 0, 0);

  // shoulders and the hood: a dome swept to a peak, open at the face
  rig.add(lathe([[0.16, 1.48], [0.27, 1.60], [0.28, 1.70], [0.24, 1.78]], cloth, 26), m.cloth, 0, 0, 0);
  rig.add(lathe([[0.10, 1.76], [0.235, 1.84], [0.245, 1.96], [0.185, 2.10], [0.06, 2.20]], cloth, 28, { top: 1.3 }, 0, Math.PI * 2), m.cloth, 0, 0, 0);
  // the face is a hole in the dark, and the hood overhangs it
  rig.add(new THREE.SphereGeometry(0.155, 20, 16), m.dark, 0, 1.92, 0.05, 0, 0, 0, 1, 1.05, 0.8);
  rig.add(lathe([[0.125, 2.14], [0.20, 1.98]], cloth, 20, { top: 1.1 }, Math.PI * 1.55, Math.PI * 0.55), m.cloth, 0, 0, 0.02);
  eyes(rig, 2, 1.93, 0.145, 0.05, 0.028);
  halo(rig, rig.c.glow, 0.7, 0, 1.93, 0.14);

  // wide sleeves, lathed so they bell at the wrist
  rig.pair((s) => {
    rig.add(lathe([[0.135, 0.00], [0.155, 0.18], [0.20, 0.34], [0.15, 0.42]], cloth, 20), m.cloth,
      s * 0.30, 1.10, 0.02, 0, 0, s * 0.22);
    rig.add(capsule(0.055, 0.16, 12), m.skin, s * 0.40, 0.99, 0.03);
    for (let i = 0; i < 3; i++) {
      const a = (i - 1) * 0.4;
      rig.add(capsule(0.018, 0.09, 8), m.skin, s * 0.40 + Math.sin(a) * 0.05, 0.90, 0.03 + Math.cos(a) * 0.02);
    }
  });

  // staff: a shaft with a genuine bend at the top, and a lit orb held in a crown
  const armR = new THREE.Group();
  armR.position.set(0.44, 1.00, 0.06);
  const shaft = new THREE.Mesh(
    tube([[0, 1.10, 0], [0.01, 0.60, 0.01], [-0.01, 0.10, 0], [0.02, -0.36, -0.01], [0.10, -0.44, -0.02]], 0.026,
      new THREE.Color(0x6a5140), { seg: 26, rad: 12 }),
    m.skin,
  );
  shaft.position.y = 0.94;
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.105, 2), m.glow);
  orb.position.set(0.0, 2.12, 0);
  const claw = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.014, 8, 22), m.plate);
  claw.position.copy(orb.position);
  claw.rotation.x = Math.PI / 2.4;
  const claw2 = claw.clone();
  claw2.rotation.set(Math.PI / 1.7, 0.6, 0);
  claw2.material = m.dark;
  armR.add(shaft, orb, claw, claw2);
  rig.meshes.push(shaft, orb);
  rig.g.add(armR);
  halo(rig, rig.c.glow, 1.25, 0.0, 2.12, 0, armR);

  const runes = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const r = new THREE.Mesh(new THREE.TetrahedronGeometry(0.045, 0), m.glow);
    r.position.set(Math.cos(a) * 0.26, 2.12 + Math.sin(a * 1.4) * 0.16, Math.sin(a) * 0.26);
    runes.add(r);
    rig.meshes.push(r);
  }
  runes.position.x = 0.44;
  rig.g.add(runes);
  // a small book at the belt, because a mage has one
  rig.add(extruded([[-0.09, -0.12], [0.09, -0.12], [0.09, 0.12], [-0.09, 0.12]], 0.05, 0x8a6a4a),
    m.skin, -0.24, 0.98, 0.16, 0, 0.3, 0);
  rig.g.userData = { armR, armL: null, runes, head: null };
  return 2.3;
}

// ---- beast: a four-legged hound, spined, three-eyed ------------------------
function beast(rig, m, art) {
  const { base, metal } = rig.tints;
  const hide = base.clone().lerp(new THREE.Color(0x1c1512), 0.18);

  // barrel chest and haunch, lathed along y then laid on its side
  rig.add(lathe([[0.20, -0.42], [0.27, -0.14], [0.29, 0.10], [0.26, 0.34], [0.17, 0.50]], hide, 24), m.skin,
    0, 0.76, 0, 0, 0, Math.PI / 2);
  rig.add(new THREE.SphereGeometry(0.24, 20, 16), m.skin, 0, 0.74, -0.40, 0, 0, 0, 1, 0.95, 1.1);
  // neck swept forward, then the skull
  rig.add(tube([[0, 0.82, 0.30], [0, 0.92, 0.50], [0, 0.96, 0.66]], 0.16, hide, { seg: 14, rad: 14 }), m.skin);
  rig.add(lathe([[0.02, 0.72], [0.13, 0.78], [0.17, 0.88], [0.12, 0.98], [0.03, 1.02]], hide, 20), m.skin, 0, 0.28, 0.72, 0.35, 0, 0);
  // muzzle with teeth
  rig.add(extruded([[-0.09, -0.06], [0.09, -0.06], [0.075, 0.08], [-0.075, 0.08]], 0.20, hide),
    m.skin, 0, 0.90, 0.94, -0.10, Math.PI / 2, 0);
  for (let i = 0; i < 5; i++) {
    rig.add(new THREE.ConeGeometry(0.014, 0.075, 5), m.bone, (i - 2) * 0.032, 0.85, 0.99, Math.PI, 0, 0);
    rig.add(new THREE.ConeGeometry(0.012, 0.06, 5), m.bone, (i - 2) * 0.030, 0.94, 0.99, 0, 0, 0);
  }
  // ears back against the skull
  rig.pair((s) => {
    rig.add(tube([[s * 0.10, 1.00, 0.70], [s * 0.16, 1.06, 0.62], [s * 0.20, 1.04, 0.50]], 0.035, hide,
      { seg: 12, rad: 8 }), m.skin);
  });
  // spine ridge: rising cones along the back
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    rig.add(new THREE.ConeGeometry(0.045 - t * 0.018, 0.28 - t * 0.10, 6), m.bone,
      0, 1.00 + Math.sin(t * 2.2) * 0.06, 0.28 - t * 0.62, -0.42, 0, 0);
  }
  // legs: upper and lower with a hock that bends backwards
  rig.pair((s) => {
    for (const z of [-0.34, 0.34]) {
      rig.limb(m.skin, 0.072, 0.26, s * 0.19, 0.56, z, 0, s * 0.06);
      rig.limb(m.skin, 0.055, 0.28, s * 0.20, 0.30, z + (z > 0 ? 0.05 : -0.05), z > 0 ? 0.30 : -0.30, 0);
      rig.add(capsule(0.05, 0.10, 10), m.skin, s * 0.20, 0.07, z + (z > 0 ? 0.10 : -0.10), Math.PI / 2, 0, 0);
    }
  });
  // tail: a swept curve with a ragged tip
  rig.add(tube([[0, 0.86, -0.58], [0.04, 0.92, -0.80], [0.02, 1.02, -1.00], [-0.04, 1.16, -1.12]], 0.045, hide,
    { seg: 20, rad: 8 }), m.skin);
  eyes(rig, art.eyes || 3, 0.98, 0.80, 0.048, 0.028);
  halo(rig, rig.c.glow, 0.5, 0, 0.98, 0.82);
  rig.g.userData = { head: null, steel: metal };
  return 1.45;
}

// ---- imp: small, hunched, horned, leathery wings ---------------------------
function imp(rig, m, art) {
  const { base } = rig.tints;
  const skin = base.clone().lerp(new THREE.Color(0x2a1210), 0.12);

  // belly, hunched forward, chest sunk
  rig.add(lathe([[0.10, 0.34], [0.20, 0.44], [0.235, 0.60], [0.20, 0.74], [0.13, 0.82]], skin, 22), m.skin, 0, 0, 0.02);
  rig.add(new THREE.SphereGeometry(0.215, 22, 18), m.skin, 0, 0.90, 0.06, 0, 0, 0, 1, 0.98, 1.02);
  // gaping mouth and snout
  rig.add(new THREE.SphereGeometry(0.075, 14, 12), m.dark, 0, 0.86, 0.20, 0, 0, 0, 1.5, 0.6, 0.7);
  for (let i = 0; i < 4; i++) {
    rig.add(new THREE.ConeGeometry(0.012, 0.045, 5), m.bone, (i - 1.5) * 0.032, 0.84, 0.235, Math.PI, 0, 0);
  }
  // horns: swept curves, not spikes
  rig.pair((s) => {
    rig.add(tube([[s * 0.10, 1.00, 0.02], [s * 0.17, 1.10, -0.02], [s * 0.21, 1.20, -0.14], [s * 0.17, 1.26, -0.26]], 0.026, rig.c.metal,
      { seg: 16, rad: 7 }), m.plate);
  });
  eyes(rig, art.eyes || 2, 0.94, 0.19, 0.055, 0.032);
  halo(rig, rig.c.glow, 0.45, 0, 0.94, 0.20);

  // wings: a scalloped membrane between three struts
  rig.pair((s) => {
    const wing = new THREE.Group();
    wing.position.set(s * 0.16, 0.86, -0.10);
    wing.rotation.y = s * 0.5;
    const membrane = new THREE.Mesh(
      extruded([[0, 0], [0.42, 0.30], [0.50, 0.12], [0.40, -0.02], [0.44, -0.16], [0.18, -0.20], [0.0, -0.10]], 0.012,
        rig.c.deep.clone().lerp(rig.c.base, 0.4), { bevel: false }),
      m.cloth,
    );
    membrane.scale.x = s;
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.008, 0.56, 6), m.dark);
    strut.position.set(s * 0.24, 0.12, 0);
    strut.rotation.z = s * 1.05;
    wing.add(membrane, strut);
    rig.meshes.push(membrane);
    rig.g.add(wing);
  });

  // digitigrade legs with three claws each
  rig.pair((s) => {
    rig.limb(m.skin, 0.058, 0.20, s * 0.12, 0.30, 0.01);
    rig.limb(m.skin, 0.045, 0.18, s * 0.14, 0.13, 0.05, -0.4, 0);
    for (let i = 0; i < 3; i++) {
      const a = (i - 1) * 0.5;
      rig.add(new THREE.ConeGeometry(0.014, 0.09, 5), m.bone, s * 0.14 + Math.sin(a) * 0.05, 0.04, 0.14 + Math.cos(a) * 0.03, 0.9, 0, 0);
    }
  });
  // whip tail
  rig.add(tube([[0, 0.42, -0.18], [0.02, 0.36, -0.34], [-0.03, 0.44, -0.50], [0.01, 0.58, -0.60]], 0.022, skin,
    { seg: 18, rad: 6 }), m.skin);
  rig.g.userData = { head: null };
  return 1.15;
}

// ---- construct: a crystal core inside three turning rings -----------------
function sentry(rig, m) {
  const { metal } = rig.tints;
  rig.add(lathe([[0.34, 0.0], [0.40, 0.10], [0.36, 0.22], [0.26, 0.28]], metal, 20), m.plate, 0, 0, 0);
  rig.add(new THREE.TorusGeometry(0.34, 0.022, 8, 28), m.plate, 0, 0.24, 0, Math.PI / 2, 0, 0);

  // floating crystal: a faceted core with a glowing seed
  rig.add(new THREE.OctahedronGeometry(0.30, 0), m.plate, 0, 1.02, 0, 0, 0, 0, 1, 1.45, 1);
  rig.add(new THREE.OctahedronGeometry(0.155, 1), m.glow, 0, 1.02, 0, 0.4, 0.6, 0);
  halo(rig, rig.c.glow, 1.5, 0, 1.02, 0);

  for (let i = 0; i < 3; i++) {
    const ring = rig.add(new THREE.TorusGeometry(0.50 + i * 0.075, 0.016, 6, 40), m.plate, 0, 1.02, 0,
      i * 0.85, i * 1.15, i * 0.5);
    ring.userData.spin = 0.5 + i * 0.42;
  }
  // shoulder cones and a small eye lens
  rig.pair((s) => {
    rig.add(lathe([[0.03, 0.0], [0.09, 0.10], [0.12, 0.26], [0.07, 0.34]], metal, 12), m.plate,
      s * 0.60, 1.10, 0, 0, 0, s * 0.9);
  });
  rig.add(new THREE.SphereGeometry(0.075, 16, 14), m.glow, 0, 1.24, 0.26);
  rig.add(new THREE.TorusGeometry(0.10, 0.014, 6, 20), m.plate, 0, 1.24, 0.26);
  // four hanging shards
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    rig.add(new THREE.TetrahedronGeometry(0.06, 0), m.plate, Math.cos(a) * 0.42, 0.52 + Math.sin(a * 2) * 0.05, Math.sin(a) * 0.42);
  }
  rig.g.userData = { head: null };
  return 1.9;
}

// ---- wisp: a burning ember inside loose motes ------------------------------
function wisp(rig, m, art) {
  const core = rig.add(new THREE.IcosahedronGeometry(0.24, 2), m.glow, 0, 1.05, 0);
  core.castShadow = false;
  halo(rig, rig.c.glow, 2.2, 0, 1.05, 0);
  // a trail of flame under the core, lathed to a teardrop
  rig.add(lathe([[0.02, 0.42], [0.12, 0.62], [0.17, 0.80], [0.10, 0.94]], rig.c.glow, 18, {}, 0,
    Math.PI * 2), m.glow, 0, 0, 0);
  const motes = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const mote = new THREE.Mesh(new THREE.TetrahedronGeometry(0.055, 0), m.glow);
    mote.position.set(Math.cos(a) * 0.40, 1.05 + Math.sin(a * 1.7) * 0.30, Math.sin(a) * 0.40);
    motes.add(mote);
    rig.meshes.push(mote);
  }
  rig.g.add(motes);
  eyes(rig, art.eyes || 2, 1.08, 0.22, 0.055, 0.030);
  rig.g.userData = { motes, head: null };
  return 1.5;
}

// ---- puppet: a marionette hung from its own crossbar -----------------------
function puppet(rig, m) {
  const { metal } = rig.tints;
  const wood = 0x8a5a38;
  // crossbar and strings
  rig.add(extruded([[-0.34, -0.025], [0.34, -0.025], [0.34, 0.025], [-0.34, 0.025]], 0.045, metal),
    m.plate, 0, 2.30, 0, 0, 0, 0);
  for (const s of [-1, 1]) {
    const string = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.52, 4), m.bone);
    string.position.set(s * 0.26, 2.04, 0);
    rig.g.add(string);
    const string2 = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.30, 4), m.bone);
    string2.position.set(s * 0.10, 2.18, 0);
    rig.g.add(string2);
  }
  // slack torso on a jointed spine
  rig.add(lathe([[0.10, 0.90], [0.16, 1.06], [0.17, 1.26], [0.13, 1.42]], wood, 18), m.skin, 0, 0, 0);
  for (let i = 0; i < 3; i++) {
    rig.add(new THREE.SphereGeometry(0.055, 12, 10), m.plate, 0, 1.02 + i * 0.16, 0.10);
  }
  // head with a painted seam and a hinge
  rig.add(new THREE.SphereGeometry(0.175, 22, 18), m.skin, 0, 1.62, 0.02, 0, 0, 0, 1, 1.08, 0.96);
  rig.add(new THREE.TorusGeometry(0.17, 0.012, 6, 22), m.dark, 0, 1.62, 0.02, 0, 0, 0);
  rig.add(new THREE.BoxGeometry(0.09, 0.02, 0.02), m.dark, 0, 1.60, 0.15);
  eyes(rig, 2, 1.66, 0.14, 0.045, 0.022);
  // limbs hanging loosely from ball joints
  rig.pair((s) => {
    rig.add(new THREE.SphereGeometry(0.06, 14, 12), m.plate, s * 0.21, 1.36, 0);
    rig.limb(m.skin, 0.045, 0.34, s * 0.23, 1.16, 0.02, 0, s * 0.12);
    rig.add(new THREE.SphereGeometry(0.048, 12, 10), m.plate, s * 0.26, 0.96, 0.02);
    rig.limb(m.skin, 0.04, 0.30, s * 0.27, 0.78, 0.04, 0.12, s * 0.08);
    rig.add(new THREE.SphereGeometry(0.05, 12, 10), m.plate, s * 0.10, 0.88, 0);
    rig.limb(m.skin, 0.05, 0.34, s * 0.10, 0.68, 0.01);
    rig.add(capsule(0.05, 0.10, 10), m.skin, s * 0.10, 0.47, 0.05, Math.PI / 2, 0, 0);
  });
  // a cone hat and a scrap of scarf
  rig.add(new THREE.ConeGeometry(0.17, 0.34, 8), m.cloth, 0, 1.88, 0, 0.12, 0, 0);
  rig.add(lathe([[0.18, 1.46], [0.13, 1.30]], rig.c.cloth, 16), m.cloth, 0, 0, 0.02);
  rig.g.userData = { head: null };
  return 2.3;
}

// ---- bell: a real bell profile, walking on stubby legs --------------------
function bell(rig, m, art) {
  const { metal } = rig.tints;
  // the profile of a cast bell: crown, shoulder, waist, flared mouth
  rig.add(lathe([
    [0.10, 1.86], [0.20, 1.78], [0.26, 1.62], [0.30, 1.40], [0.36, 1.10],
    [0.50, 0.72], [0.66, 0.44], [0.78, 0.30], [0.74, 0.26],
  ], metal, 30, { top: 1.22, bot: 0.52 }), m.plate, 0, 0, 0);
  // mouth rim and clapper below
  rig.add(new THREE.TorusGeometry(0.76, 0.05, 10, 34), m.plate, 0, 0.28, 0, Math.PI / 2, 0, 0);
  rig.add(new THREE.SphereGeometry(0.14, 16, 14), m.plate, 0, 0.24, 0);
  rig.add(new THREE.SphereGeometry(0.075, 14, 12), m.glow, 0, 0.16, 0);
  halo(rig, rig.c.glow, 0.9, 0, 0.18, 0);
  // crown loop
  rig.add(new THREE.TorusGeometry(0.18, 0.045, 8, 22), m.plate, 0, 1.94, 0);
  rig.add(new THREE.ConeGeometry(0.055, 0.30, 6), m.plate, 0, 2.14, 0);
  // banded inscriptions: thin rings around the waist
  for (const y of [0.52, 0.86, 1.20]) {
    const w = 0.36 + (1.2 - y) * 0.30;
    rig.add(new THREE.TorusGeometry(w, 0.012, 6, 30), m.glow, 0, y, 0, Math.PI / 2, 0, 0);
  }
  // legs and feet
  rig.pair((s) => {
    rig.limb(m.plate, 0.055, 0.22, s * 0.24, 0.14, 0.04);
    rig.add(capsule(0.055, 0.09, 10), m.plate, s * 0.24, 0.05, 0.10, Math.PI / 2, 0, 0);
  });
  // eyes on the bell's face
  eyes(rig, art.eyes || 2, 0.92, 0.52, 0.075, 0.040);
  halo(rig, rig.c.glow, 0.7, 0, 0.92, 0.54);
  rig.g.userData = { head: null };
  return 2.25;
}

// ---- king: the crowned boss, robed, holding a sceptre --------------------
function king(rig, m, art) {
  const { metal, cloth } = rig.tints;

  // the robe: a long lathed train with a wide hem and a second fold at the knee
  rig.add(lathe([
    [1.05, 0.0], [1.02, 0.04], [1.10, 0.16], [0.98, 0.24], [0.96, 0.50],
    [0.86, 0.95], [0.74, 1.40], [0.66, 1.80], [0.70, 2.05], [0.62, 2.22],
  ], cloth.clone().multiplyScalar(0.82), 34, { top: 1.0, bot: 0.26 }), m.cloth, 0, 0, 0);
  // brocade bands
  for (const y of [0.62, 1.18]) {
    const w = 1.02 - (y - 0.24) * 0.30;
    rig.add(new THREE.TorusGeometry(w, 0.035, 8, 36), m.glow, 0, y, 0, Math.PI / 2, 0, 0);
  }
  // breastplate over the robe
  rig.add(lathe([[0.56, 2.16], [0.62, 2.34], [0.60, 2.52], [0.50, 2.64]], metal, 26), m.plate, 0, 0, 0);
  rig.add(new THREE.OctahedronGeometry(0.16, 1), m.glow, 0, 2.44, 0.52, 0, 0, 0, 0.9, 1.3, 0.4);
  halo(rig, rig.c.glow, 1.4, 0, 2.44, 0.56);

  // huge layered pauldrons
  rig.pair((s) => {
    rig.add(lathe([[0.12, 0.0], [0.26, 0.06], [0.31, 0.16], [0.26, 0.26]], metal, 20, { top: 1.3 },
      Math.PI * 0.5, Math.PI * 1.0), m.plate, s * 0.54, 2.52, 0, 0, 0, s * 0.18);
    rig.add(lathe([[0.11, 0.0], [0.25, 0.05], [0.28, 0.12]], metal, 18, { top: 1.26 },
      Math.PI * 0.45, Math.PI * 1.1), m.plate, s * 0.60, 2.36, 0, 0, 0, s * 0.4);
    rig.add(new THREE.ConeGeometry(0.07, 0.34, 6), m.plate, s * 0.66, 2.74, 0, 0, 0, s * 0.45);
    // arm and forearm
    rig.limb(m.plate, 0.10, 0.42, s * 0.66, 2.14, 0, 0, s * 0.14);
    rig.add(new THREE.SphereGeometry(0.10, 14, 12), m.plate, s * 0.70, 1.90, 0.02);
    rig.limb(m.plate, 0.085, 0.34, s * 0.73, 1.68, 0.04, 0.14, s * 0.06);
  });

  // neck, mask-like head, five-spike crown with jewels
  rig.add(lathe([[0.16, 2.60], [0.13, 2.68]], metal), m.plate, 0, 0, 0);
  rig.add(new THREE.SphereGeometry(0.275, 26, 20), m.bone, 0, 2.84, 0.02, 0, 0, 0, 1, 1.1, 0.96);
  rig.add(new THREE.SphereGeometry(0.245, 22, 18), m.dark, 0, 2.85, 0.06, 0, 0, 0, 1, 0.94, 0.86);
  eyes(rig, art.eyes || 5, 2.86, 0.24, 0.062, 0.030);
  halo(rig, rig.c.glow, 1.1, 0, 2.86, 0.24);
  // crown: real gold against the crimson robe, so the head carries the eye
  const gold = m.plate.clone();
  gold.userData.tint = new THREE.Color(0xe8b755);
  rig.add(lathe([[0.28, 3.06], [0.30, 3.14], [0.27, 3.20]], 0xe8b755, 26), gold, 0, 0, 0);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const x = Math.cos(a) * 0.245;
    const z = Math.sin(a) * 0.245;
    const h = i % 2 ? 0.34 : 0.50;
    rig.add(shade(new THREE.ConeGeometry(0.055, h, 5), 0xe8b755), gold, x, 3.18 + h * 0.34, z, 0, 0, -x * 0.35);
    rig.add(new THREE.OctahedronGeometry(0.032, 0), m.glow, x, 3.34 + h * 0.36, z);
  }
  // sceptre with an orb and a cross of light
  const armR = new THREE.Group();
  armR.position.set(0.76, 1.70, 0.14);
  const rod = new THREE.Mesh(tube([[0, 1.30, 0], [0.01, 0.80, 0.01], [0, 0.30, 0], [-0.01, -0.20, 0]], 0.038,
    0xe8b755, { seg: 20, rad: 10 }), gold);
  rod.position.y = 0.10;
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.145, 2), m.glow);
  orb.position.y = 1.50;
  const ringT = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.018, 8, 26), m.plate);
  ringT.position.y = 1.50;
  ringT.rotation.x = Math.PI / 2.2;
  armR.add(rod, orb, ringT);
  rig.meshes.push(rod, orb);
  // arm lifted, chest turned: a stiff symmetric boss reads as a statue
  armR.rotation.set(-0.22, 0, 0.12);
  rig.g.add(armR);
  rig.g.rotation.y = -0.10;
  halo(rig, rig.c.glow, 1.8, 0, 1.60, 0.02, armR);

  // cape: a partial lathe hanging behind, long enough to pool on the floor
  rig.add(lathe([[0.62, 2.50], [0.78, 2.05], [0.92, 1.40], [1.05, 0.70], [1.12, 0.10]], rig.c.cloth, 24,
    { top: 1.2, bot: 0.38 }, Math.PI * 0.58, Math.PI * 0.84), m.cloth, 0, 0, -0.08);
  rig.g.userData = { armR, head: null };
  return 4.3;
}

const BUILDERS = { knight, mage, beast, imp, sentry, wisp, puppet, bell, king };

export function buildFigure(kind, art) {
  const rig = new Rig(art);
  const height = (BUILDERS[kind] || BUILDERS.imp)(rig, rig.m, art);
  // A last pass over the finished rig: any mesh whose material wants vertex colours
  // but whose geometry never got them (a plain sphere used for a head, say) is
  // shaded now, so nothing renders black.
  rig.g.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const mat of mats) {
      if (mat && mat.vertexColors && !o.geometry.attributes.color) {
        shade(o.geometry, (mat.userData && mat.userData.tint) || 0xffffff);
      }
    }
  });
  rig.g.userData = Object.assign({ meshes: rig.meshes, height }, rig.g.userData || {});
  return rig.g;
}
