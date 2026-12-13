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
      const label = this.makeLabel(roomLabel(node.type), color, node.type === 'boss');
      label.position.y = 0.98;
      holder.add(label);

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
      const light = new THREE.PointLight(0xff9440, 3.4, 9, 2);
      light.position.set(x, y + 1.7, z);
      this.group.add(post, bowl, flame, light);
      this.torches.push({ flame, light, seed: Math.random() * 10 });
    }

    this.group.position.y = 0;
  }

  makeLabel(text, color, big) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 512, 128);
    // a dark plate behind the word keeps it readable against the far floor
    g.fillStyle = 'rgba(10,7,16,0.72)';
    g.beginPath();
    g.moveTo(46, 128);
    g.lineTo(78, 100);
    g.lineTo(434, 100);
    g.lineTo(466, 128);
    g.closePath();
    g.fill();
    g.fillRect(78, 32, 356, 68);
    g.font = `bold ${big ? 44 : 34}px Georgia, serif`;
    g.textAlign = 'center';
    g.lineWidth = 8;
    g.strokeStyle = 'rgba(6,4,10,0.92)';
    g.strokeText(text, 256, 82);
    g.fillStyle = `#${new THREE.Color(color).getHexString()}`;
    g.fillText(text, 256, 82);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(big ? 3.0 : 2.1, big ? 0.75 : 0.52, 1);
    return sprite;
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
      t.light.intensity = 2.6 + f * 1.5;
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
