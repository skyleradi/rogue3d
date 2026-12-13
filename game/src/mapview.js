// The road: a stone board seen from above. Every room is a carved tile lying on the
// slab, its sigil painted in the colour of its kind, and the only edges drawn bright
// are the ones you can take right now. The camera looks down at the board so the
// whole climb - branch, merge, boss - is one readable picture instead of a wall.
import { THREE } from './three-bridge.js';
import { MAP_ROWS, roomLabel } from './mapgen.js';

const NODE_COLOR = {
  fight: 0xff6a4a,
  elite: 0xb06aff,
  rest: 0x6ae0a0,
  shop: 0xffd166,
  chest: 0x74c0ff,
  boss: 0xff8ad0,
};

const ROW_GAP = 1.22;
const COL_GAP = 1.62;
const RISE = 0.10;

export class MapView {
  constructor(stage, fx, onPick) {
    this.stage = stage;
    this.fx = fx;
    this.onPick = onPick;
    this.group = new THREE.Group();
    stage.scene.add(this.group);
    this.nodes = new Map();
    this.pickables = [];
    this.time = 0;
    this.currentId = null;
    this.reachable = new Set();
    this.tileGeo = new THREE.CylinderGeometry(0.46, 0.5, 0.13, 8);
    this.ringGeo = new THREE.RingGeometry(0.52, 0.63, 26);
    this.slabMat = new THREE.MeshStandardMaterial({ color: 0x241d31, roughness: 0.94, metalness: 0.06 });
    this.edgeGeo = new THREE.CylinderGeometry(0.075, 0.075, 1, 6, 1, true);
  }

  // A room's sigil, painted rather than modelled: crossed blades for a fight, a
  // crown for the throne, a flame for a camp. Read at a glance is the whole job.
  sigilCanvas(type, color) {
    const S = 192;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    const hex = `#${new THREE.Color(color).getHexString()}`;
    g.translate(S / 2, S / 2);
    // a dark medallion behind the glyph: without it a red sigil on a lit tile loses
    // its edges to bloom and every room looks like the same pink cross
    const bg = g.createRadialGradient(0, -26, 8, 0, 6, 92);
    bg.addColorStop(0, '#332a44');
    bg.addColorStop(0.6, '#1d1729');
    bg.addColorStop(1, '#0e0a16');
    g.beginPath();
    g.arc(0, 0, 88, 0, Math.PI * 2);
    g.fillStyle = bg;
    g.fill();
    g.lineWidth = 6;
    g.strokeStyle = hex;
    g.globalAlpha = 0.5;
    g.stroke();
    g.globalAlpha = 1;

    g.strokeStyle = hex;
    g.fillStyle = hex;
    g.lineWidth = 11;
    g.lineCap = 'round';
    g.lineJoin = 'round';

    if (type === 'fight') {
      for (const s of [-1, 1]) {
        g.save();
        g.rotate((s * Math.PI) / 4);
        g.beginPath();
        g.moveTo(0, -54);
        g.lineTo(0, 34);
        g.stroke();
        g.beginPath();
        g.moveTo(-22, 34);
        g.lineTo(22, 34);
        g.stroke();
        g.beginPath();
        g.moveTo(0, 34);
        g.lineTo(0, 56);
        g.stroke();
        g.restore();
      }
    } else if (type === 'elite') {
      // a horned skull, the shape that says "this one is worse"
      g.beginPath();
      g.arc(0, 4, 40, Math.PI * 0.08, Math.PI * 0.92, true);
      g.fill();
      g.beginPath();
      g.moveTo(-40, -6);
      g.quadraticCurveTo(-62, -46, -26, -52);
      g.quadraticCurveTo(-34, -24, -30, -8);
      g.closePath();
      g.moveTo(40, -6);
      g.quadraticCurveTo(62, -46, 26, -52);
      g.quadraticCurveTo(34, -24, 30, -8);
      g.closePath();
      g.fill();
      g.globalCompositeOperation = 'destination-out';
      g.beginPath();
      g.arc(-16, 2, 11, 0, Math.PI * 2);
      g.arc(16, 2, 11, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.moveTo(-7, 26);
      g.lineTo(7, 26);
      g.lineTo(0, 40);
      g.closePath();
      g.fill();
      g.globalCompositeOperation = 'source-over';
    } else if (type === 'rest') {
      // a campfire: two logs, three tongues of flame
      g.lineWidth = 10;
      g.beginPath();
      g.moveTo(-30, 44);
      g.lineTo(30, 30);
      g.moveTo(-30, 30);
      g.lineTo(30, 44);
      g.stroke();
      g.beginPath();
      g.moveTo(0, -54);
      g.quadraticCurveTo(24, -18, 20, 6);
      g.quadraticCurveTo(14, 24, 0, 24);
      g.quadraticCurveTo(-14, 24, -20, 6);
      g.quadraticCurveTo(-24, -18, 0, -54);
      g.fill();
      g.globalCompositeOperation = 'destination-out';
      g.beginPath();
      g.moveTo(0, -18);
      g.quadraticCurveTo(8, -2, 6, 10);
      g.quadraticCurveTo(2, 18, 0, 18);
      g.quadraticCurveTo(-6, 18, -8, 8);
      g.quadraticCurveTo(-8, -4, 0, -18);
      g.fill();
      g.globalCompositeOperation = 'source-over';
    } else if (type === 'shop') {
      // a merchant's scales: beam, two pans
      g.lineWidth = 11;
      g.beginPath();
      g.moveTo(0, -50);
      g.lineTo(0, 26);
      g.moveTo(-40, -30);
      g.lineTo(40, -30);
      g.moveTo(-40, -30);
      g.lineTo(-52, 8);
      g.moveTo(40, -30);
      g.lineTo(52, 8);
      g.stroke();
      g.beginPath();
      g.arc(-52, 8, 17, 0, Math.PI);
      g.fill();
      g.beginPath();
      g.arc(52, 8, 17, 0, Math.PI);
      g.fill();
      g.beginPath();
      g.moveTo(-22, 40);
      g.lineTo(22, 40);
      g.lineTo(14, 26);
      g.lineTo(-14, 26);
      g.closePath();
      g.fill();
    } else if (type === 'chest') {
      // a lid, a body, a lock
      g.lineWidth = 11;
      g.beginPath();
      g.moveTo(-42, 0);
      g.quadraticCurveTo(-42, -40, 0, -40);
      g.quadraticCurveTo(42, -40, 42, 0);
      g.closePath();
      g.stroke();
      g.strokeRect(-44, 2, 88, 46);
      g.fillRect(-9, 6, 18, 22);
    } else {
      // the crown: five points and a band
      g.beginPath();
      g.moveTo(-44, 30);
      g.lineTo(-44, -26);
      g.lineTo(-22, -2);
      g.lineTo(0, -44);
      g.lineTo(22, -2);
      g.lineTo(44, -26);
      g.lineTo(44, 30);
      g.closePath();
      g.fill();
      g.globalCompositeOperation = 'destination-out';
      g.fillRect(-30, 12, 60, 9);
      g.globalCompositeOperation = 'source-over';
    }

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    return tex;
  }

  build(map, currentId, reachableIds) {
    while (this.group.children.length) {
      const c = this.group.children.pop();
      this.group.remove(c);
    }
    this.nodes.clear();
    this.pickables = [];
    this.currentId = currentId;
    this.reachable = new Set(reachableIds || []);

    const positions = new Map();
    for (const node of map.nodes) {
      const width = (node.count - 1) * COL_GAP;
      positions.set(node.id, new THREE.Vector3(
        -width / 2 + node.col * COL_GAP,
        node.row * RISE,
        3.0 - node.row * ROW_GAP,
      ));
    }

    // The slab: a dark stone table under the whole climb, so the board has a surface
    // instead of nodes floating over the arena grid.
    const depth = MAP_ROWS * ROW_GAP + 4.4;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.34, depth), this.slabMat);
    slab.position.set(0, -0.19, 3.0 - (MAP_ROWS - 1) * ROW_GAP * 0.5 + 0.6);
    slab.receiveShadow = true;
    slab.userData.decor = true;
    this.group.add(slab);
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x3a3150, roughness: 0.6, metalness: 0.45 });
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, depth), trimMat);
      rail.position.set(s * 4.62, 0.0, slab.position.z);
      rail.userData.decor = true;
      this.group.add(rail);
    }

    // Edges. The roads you can walk are drawn gold and thick; the rest are a faint
    // scratch, so the eye goes straight to the branch you are choosing between.
    for (const node of map.nodes) {
      const a = positions.get(node.id);
      if (!a) continue;
      for (const nextId of node.next) {
        const b = positions.get(nextId);
        if (!b) continue;
        const live = node.id === currentId && this.reachable.has(nextId);
        const walked = node.visited && this.isAfter(node.id, nextId, map);
        const mat = new THREE.MeshBasicMaterial({
          color: live ? 0xffd48a : walked ? 0xc39a68 : 0x8f7ec4,
          transparent: true,
          opacity: live ? 1 : walked ? 0.72 : 0.52,
          side: THREE.DoubleSide,
          toneMapped: false,
        });
        const mid = a.clone().add(b).multiplyScalar(0.5);
        const dir = b.clone().sub(a);
        const mesh = new THREE.Mesh(this.edgeGeo, mat);
        mesh.position.copy(mid).setY(mid.y + 0.02);
        mesh.scale.set(live ? 2.1 : 1.25, dir.length() * 0.97, live ? 2.1 : 1.25);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
        this.group.add(mesh);
        if (live) this.group.add(this.makeGlow(0xffc070, 0.75, mid.x, mid.y + 0.06, mid.z));
      }
    }

    for (const node of map.nodes) {
      const pos = positions.get(node.id);
      const color = NODE_COLOR[node.type] || 0xffffff;
      const reachable = this.reachable.has(node.id);
      const isCurrent = node.id === currentId;
      const past = node.visited && !isCurrent;

      const holder = new THREE.Group();
      holder.position.copy(pos);
      holder.userData.nodeId = node.id;
      holder.userData.roomType = node.type;

      const tileMat = new THREE.MeshStandardMaterial({
        color: past ? 0x3a3348 : 0x584e72,
        roughness: 0.82,
        metalness: 0.2,
        emissive: new THREE.Color(color),
        emissiveIntensity: past ? 0.02 : reachable ? 0.2 : isCurrent ? 0.16 : 0.05,
      });
      const tile = new THREE.Mesh(this.tileGeo, tileMat);
      tile.position.y = 0.0;
      tile.castShadow = true;
      tile.receiveShadow = true;
      tile.userData.nodeId = node.id;
      holder.add(tile);

      // the sigil lies on the tile, facing up at the camera that looks down the board
      const sigilTex = this.sigilCanvas(node.type, color);
      const sigil = new THREE.Mesh(
        new THREE.PlaneGeometry(0.9, 0.9),
        new THREE.MeshStandardMaterial({
          map: sigilTex,
          transparent: true,
          roughness: 0.5,
          metalness: 0.3,
          emissive: new THREE.Color(color),
          emissiveMap: sigilTex,
          emissiveIntensity: past ? 0.12 : reachable ? 0.72 : isCurrent ? 0.55 : 0.3,
          opacity: past ? 0.5 : 1,
          depthWrite: false,
        }),
      );
      sigil.rotation.x = -Math.PI / 2;
      sigil.position.y = 0.078;
      sigil.userData.nodeId = node.id;
      holder.add(sigil);

      if (reachable || isCurrent) {
        const ring = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({
          color: isCurrent ? 0xffe9b0 : color,
          transparent: true,
          opacity: reachable ? 0.95 : 0.55,
          side: THREE.DoubleSide,
          toneMapped: false,
        }));
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.075;
        holder.add(ring);
        holder.userData.ring = ring;
      }
      if (reachable) {
        holder.add(this.makeGlow(color, 1.5, 0, 0.05, 0));
      }

      // One signpost for the boss, one for where you stand. Naming every reachable
      // tile buried the board under boards; the sigils carry the rest.
      if (node.type === 'boss' || isCurrent) {
        const label = this.makeLabel(isCurrent ? 'You are here' : roomLabel(node.type), color, true);
        label.position.set(0, 0.06, 0.5);
        label.rotation.y = Math.PI;
        holder.add(label);
      }

      this.group.add(holder);
      // the whole tile is the target, not just a plinth under it
      this.pickables.push(tile);
      this.nodes.set(node.id, { node, mesh: sigil, holder, tile, pos, color });
    }

    // Lantern posts down both rails: the board needs edges the eye can hold.
    this.torches = [];
    const postMat = new THREE.MeshStandardMaterial({ color: 0x2a2236, roughness: 0.8, metalness: 0.3 });
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffb257, toneMapped: false });
    for (let i = 0; i < 4; i++) {
      for (const s of [-1, 1]) {
        const z = 2.4 - i * (MAP_ROWS * ROW_GAP) / 4.2;
        const x = s * 4.28;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, 1.15, 6), postMat);
        post.position.set(x, 0.58, z);
        post.castShadow = true;
        post.userData.decor = true;
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.3, 7), flameMat);
        flame.position.set(x, 1.26, z);
        flame.userData.decor = true;
        this.group.add(post, flame, this.makeGlow(0xffa04a, 1.25, x, 1.3, z));
        let light = null;
        if (this.torches.length < 2) {
          light = new THREE.PointLight(0xff9440, 2.8, 10, 2);
          light.position.set(x, 1.32, z);
          this.group.add(light);
        }
        this.torches.push({ flame, light, seed: Math.random() * 10 });
      }
    }
  }

  isAfter(id, nextId, map) {
    const a = map.index.get(id);
    const b = map.index.get(nextId);
    return !!(a && b && b.row === a.row + 1);
  }

  // A soft additive bloom sprite: a flame, a sigil or a lit orb all need to bleed
  // into the air around them, and a sprite does that for a fraction of a composer.
  makeGlow(color, size, x, y, z) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,0.9)');
    grad.addColorStop(0.3, 'rgba(255,255,255,0.3)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, color, transparent: true, opacity: 0.75,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    sprite.scale.set(size, size, 1);
    sprite.position.set(x, y, z);
    return sprite;
  }

  // A signpost, not a caption: the board is bolted to a post planted in the slab, so
  // it shares the scene's light and stands in the same space as the tiles.
  makeLabel(text, color, big) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 160;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 512, 160);
    const hex = `#${new THREE.Color(color).getHexString()}`;

    g.beginPath();
    g.moveTo(20, 130);
    g.lineTo(44, 22);
    g.lineTo(468, 22);
    g.lineTo(492, 130);
    g.closePath();
    const stone = g.createLinearGradient(0, 22, 0, 130);
    stone.addColorStop(0, '#3a3248');
    stone.addColorStop(0.55, '#2a2336');
    stone.addColorStop(1, '#1a1524');
    g.fillStyle = stone;
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(160,140,205,0.6)';
    g.stroke();

    g.font = `bold ${big ? 44 : 36}px Georgia, serif`;
    g.textAlign = 'center';
    g.fillStyle = 'rgba(0,0,0,0.65)';
    g.fillText(text, 257, 101);
    g.fillStyle = hex;
    g.fillText(text, 256, 98);

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    const w = big ? 1.85 : 1.35;
    const h = big ? 0.58 : 0.42;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({
      map: tex, transparent: true, roughness: 0.86, metalness: 0.06,
      emissive: new THREE.Color(0xffffff), emissiveMap: tex, emissiveIntensity: 0.16,
    }));
    face.position.z = 0.031;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w * 0.97, h, 0.06), new THREE.MeshStandardMaterial({
      color: 0x211a2c, roughness: 0.92, metalness: 0.14,
    }));
    body.position.z = -0.03;
    body.castShadow = true;
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x2f2739, roughness: 0.55, metalness: 0.8 });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.04, 0.5, 8), ironMat);
    post.position.set(0, -0.3, -0.06);
    const board = new THREE.Group();
    board.add(body, face);
    board.rotation.x = -0.36;
    const holder = new THREE.Group();
    holder.add(post, board);
    holder.position.y = 0.48;
    holder.userData.decor = true;
    return holder;
  }

  nodeFromObject(obj) {
    let n = obj;
    while (n) {
      if (n.userData && n.userData.nodeId) return n.userData.nodeId;
      n = n.parent;
    }
    return null;
  }

  update(dt) {
    this.time += dt;
    for (const [id, entry] of this.nodes) {
      const reachable = this.reachable.has(id);
      const hovered = this.hoverId === id;
      const pulse = reachable ? 1 + Math.sin(this.time * 3.4 + entry.pos.z * 0.6) * 0.05 : 1;
      const target = (hovered ? 1.16 : 1) * pulse;
      entry.holder.scale.lerp(new THREE.Vector3(target, target, target), Math.min(1, 10 * dt));
      const ring = entry.holder.userData.ring;
      if (ring) {
        ring.material.opacity = reachable
          ? 0.55 + Math.sin(this.time * 3.4 + entry.pos.z * 0.6) * 0.35
          : 0.5;
        const rs = 0.9 + Math.sin(this.time * 2.0) * 0.06;
        ring.scale.set(rs, rs, 1);
      }
    }
    for (const t of this.torches || []) {
      const f = 0.72 + Math.sin(this.time * 9 + t.seed) * 0.16 + Math.sin(this.time * 21.7 + t.seed) * 0.08;
      if (t.light) t.light.intensity = 2.2 + f * 1.2;
      t.flame.scale.set(1, 0.85 + f * 0.4, 1);
    }
  }

  hide() {
    this.group.visible = false;
    if (this.stage.scene.fog) this.stage.scene.fog.density = 0.055;
  }

  show() {
    this.group.visible = true;
    // the road reads to the boss only if the far end is not swallowed by fog
    if (this.stage.scene.fog) this.stage.scene.fog.density = 0.011;
  }
}
