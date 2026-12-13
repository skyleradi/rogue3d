// The road: every room is a lit object on a rising path, the row it sits in is how
// deep into the spire it is, and the edges are the only moves you can take. The
// camera looks up the road so the boss is always visible at the top.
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
  }

  geometryFor(type) {
    switch (type) {
      case 'elite':
        return new THREE.OctahedronGeometry(0.3, 0);
      case 'rest':
        return new THREE.ConeGeometry(0.26, 0.44, 7);
      case 'shop':
        return new THREE.BoxGeometry(0.42, 0.42, 0.42);
      case 'chest':
        return new THREE.BoxGeometry(0.46, 0.3, 0.46);
      case 'boss':
        return new THREE.IcosahedronGeometry(0.5, 0);
      default:
        return new THREE.DodecahedronGeometry(0.28, 0);
    }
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
    const rowGap = 1.45;
    const colGap = 1.75;
    const positions = new Map();
    for (const node of map.nodes) {
      const width = (node.count - 1) * colGap;
      const x = -width / 2 + node.col * colGap;
      const z = -node.row * rowGap + 3.2;
      const y = node.row * 0.30 + 0.35;
      positions.set(node.id, new THREE.Vector3(x, y, z));
    }
    // edges first, so the nodes draw on top of them. A tube rather than a line, so
    // the road reads at a distance where a one-pixel line would vanish.
    const edgeMat = new THREE.MeshBasicMaterial({ color: 0x8a74c8, transparent: true, opacity: 0.62 });
    const tube = new THREE.CylinderGeometry(0.028, 0.028, 1, 5, 1);
    const up = new THREE.Vector3(0, 1, 0);
    for (const node of map.nodes) {
      for (const nextId of node.next) {
        const a = positions.get(node.id);
        const b = positions.get(nextId);
        if (!a || !b) continue;
        const mid = a.clone().add(b).multiplyScalar(0.5);
        const dir = b.clone().sub(a);
        const len = dir.length();
        const mesh = new THREE.Mesh(tube, edgeMat);
        mesh.position.copy(mid);
        mesh.scale.set(1, len, 1);
        mesh.quaternion.setFromUnitVectors(up, dir.clone().normalize());
        this.group.add(mesh);
      }
    }

    // Stone plinths under a lit sigil: rooms are places on a road, not icons
    // hovering in the dark. The plinth carries the shadow, the sigil the colour.
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x3b3448, roughness: 0.88, metalness: 0.12 });
    const stoneTrim = new THREE.MeshStandardMaterial({ color: 0x2a2338, roughness: 0.7, metalness: 0.25 });
    for (const node of map.nodes) {
      const pos = positions.get(node.id);
      const color = NODE_COLOR[node.type] || 0xffffff;
      const reachable = this.reachable.has(node.id);
      const isCurrent = node.id === currentId;
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: new THREE.Color(color),
        emissiveIntensity: reachable ? 0.9 : isCurrent ? 0.72 : 0.24,
        roughness: 0.34,
        metalness: 0.35,
        transparent: true,
        opacity: node.visited && !isCurrent ? 0.4 : 1,
      });
      const holder = new THREE.Group();
      holder.position.copy(pos);
      holder.userData.nodeId = node.id;
      holder.userData.roomType = node.type;

      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.44, 0.28, 8), stoneMat);
      plinth.position.y = -0.14;
      plinth.castShadow = true;
      plinth.userData.nodeId = node.id;
      holder.add(plinth);
      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 6, 20), stoneTrim);
      trim.rotation.x = Math.PI / 2;
      trim.position.y = 0.01;
      holder.add(trim);

      const sigil = new THREE.Mesh(this.geometryFor(node.type), mat);
      sigil.position.y = 0.38;
      sigil.castShadow = true;
      sigil.userData.nodeId = node.id;
      holder.add(sigil);

      if (reachable || isCurrent) {
        const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.56, 30), ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.03;
        holder.add(ring);
      }
      // Only the rooms you can actually take are named, plus the boss. Naming all
      // fourteen rows turns the road into a wall of signs; naming the next step
      // keeps the choice legible and the climb readable.
      const named = reachable || isCurrent || node.type === 'boss';
      if (named) {
        const label = this.makeLabel(roomLabel(node.type), color, node.type === 'boss');
        label.position.set(0.16, 0.0, 0.0);
        holder.add(label);
      }

      this.group.add(holder);
      if (reachable) this.pickables.push(plinth);
      this.nodes.set(node.id, { node, mesh: sigil, plinth, holder, pos });
    }

    // Torches along the road: three warm points that make the climb feel walked.
    this.torches = [];
    const postMat = new THREE.MeshStandardMaterial({ color: 0x241d2e, roughness: 0.85 });
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffb257 });
    const spots = [[-2.9, 0.2, 2.2], [2.9, 0.2, -1.4], [-2.6, 0.2, -6.2], [2.6, 0.2, -9.6]];
    for (const [x, y, z] of spots) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 1.3, 6), postMat);
      post.position.set(x, y + 0.65, z);
      post.castShadow = true;
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.1, 0.16, 8), postMat);
      bowl.position.set(x, y + 1.36, z);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.4, 7), flameMat);
      flame.position.set(x, y + 1.6, z);
      // the glow is what carries the light; only two torches cast a real point light,
      // because every extra light re-shades every surface in the scene
      this.group.add(post, bowl, flame, this.makeGlow(0xffa04a, 1.6, x, y + 1.66, z));
      let light = null;
      if (this.torches.length < 2) {
        light = new THREE.PointLight(0xff9440, 3.4, 9, 2);
        light.position.set(x, y + 1.7, z);
        this.group.add(light);
      }
      this.torches.push({ flame, light, seed: Math.random() * 10 });
    }

    this.group.position.y = 0;
  }

  // A soft additive bloom sprite: a flame, a sigil or a lit orb all need to bleed
  // into the air around them, and a sprite does that for a fraction of a composer.
  makeGlow(color, size, x, y, z) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,0.9)');
    grad.addColorStop(0.3, 'rgba(255,255,255,0.32)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, color, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    sprite.scale.set(size, size, 1);
    sprite.position.set(x, y, z);
    return sprite;
  }

  // A plaque that stands on the plinth instead of a caption floating in front of the
  // camera: a real mesh, lit like the stone around it, so the word belongs to the
  // place. The texture is only the carved face; the body of the stone is geometry.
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
    g.lineWidth = 2;
    g.strokeStyle = 'rgba(4,2,8,0.75)';
    g.stroke();

    // the word cut into the face, then lit from behind the cut
    g.font = `bold ${big ? 46 : 36}px Georgia, serif`;
    g.textAlign = 'center';
    g.fillStyle = 'rgba(0,0,0,0.65)';
    g.fillText(text, 257, 101);
    g.fillStyle = hex;
    g.fillText(text, 256, 98);
    g.lineWidth = 1;
    g.strokeStyle = 'rgba(255,255,255,0.22)';
    g.strokeText(text, 256, 97);

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    const w = big ? 2.05 : 1.42;
    const h = big ? 0.64 : 0.44;
    const faceMat = new THREE.MeshStandardMaterial({
      map: tex, transparent: true, roughness: 0.86, metalness: 0.06,
      emissive: new THREE.Color(0xffffff), emissiveMap: tex, emissiveIntensity: 0.16,
    });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), faceMat);
    face.position.z = 0.031;
    // thin stone behind the carved face, so the board has an edge to catch light
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x211a2c, roughness: 0.92, metalness: 0.14 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(w * 0.97, h, 0.06), bodyMat);
    body.position.z = -0.03;
    body.castShadow = true;
    // A signpost, not a caption: the board is bolted to a post that is planted in
    // the same ground the plinth stands on, so it shares the scene's light and
    // swings with height the way an object does.
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x2f2739, roughness: 0.55, metalness: 0.8 });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.046, 1.06, 8), ironMat);
    post.position.set(w * 0.42, 0.53, -0.06);
    post.castShadow = true;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.016, 6, 14), ironMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(w * 0.42, 1.02, -0.06);
    const board = new THREE.Group();
    board.add(body, face);
    board.position.set(w * 0.5, 0.99, 0);
    board.rotation.x = -0.3;
    board.rotation.y = -0.16;
    const holder = new THREE.Group();
    holder.add(post, collar, board);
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
      entry.mesh.rotation.y += dt * (reachable ? 0.9 : 0.25);
      const hovered = this.hoverId === id;
      const scale = hovered ? 1.3 : 1;
      entry.mesh.scale.lerp(new THREE.Vector3(scale, scale, scale), Math.min(1, 8 * dt));
      entry.mesh.material.emissiveIntensity = reachable
        ? 0.7 + Math.sin(this.time * 3.2 + entry.pos.z) * 0.28
        : id === this.currentId ? 0.7 : 0.22;
    }
    for (const t of this.torches || []) {
      const f = 0.72 + Math.sin(this.time * 9 + t.seed) * 0.16 + Math.sin(this.time * 21.7 + t.seed) * 0.08;
      if (t.light) t.light.intensity = 2.6 + f * 1.5;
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
    if (this.stage.scene.fog) this.stage.scene.fog.density = 0.016;
  }
}
