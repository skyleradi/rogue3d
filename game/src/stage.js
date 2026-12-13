// The stage: renderer, camera, lights and the ember-lit floor every screen shares.
// One scene for the whole run, so moving between the map and a fight is a camera
// move and not a reload.
import { THREE } from './three-bridge.js';

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputEncoding = THREE.sRGBEncoding;
    // Filmic tone mapping is the difference between "shaded polygons" and "a photo
    // of a lit place": highlights roll off instead of clipping to white.
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0810);
    this.scene.fog = new THREE.FogExp2(0x0a0810, 0.055);
    // Armour needs something to reflect. Without an environment map metal has only
    // the direct lights to answer to, and a breastplate turns into a flat black
    // shape. The map is generated from a handful of coloured panes, so it costs no
    // file and still gives every plate a warm top and a cold rim.
    this.makeEnvironment();

    this.camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 120);
    this.camera.position.set(0, 3.2, 9.6);
    this.camera.lookAt(0, 1.5, 0);

    const hemi = new THREE.HemisphereLight(0x4a5a8e, 0x241512, 0.66);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffe0b8, 1.3);
    key.position.set(4.5, 9, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 40;
    key.shadow.camera.left = -12;
    key.shadow.camera.right = 12;
    key.shadow.camera.top = 12;
    key.shadow.camera.bottom = -12;
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.022;
    this.scene.add(key);
    this.key = key;

    const rim = new THREE.PointLight(0x5b86ff, 22, 30, 2);
    rim.position.set(-6, 5.0, -4);
    this.scene.add(rim);

    // A cold back light directly behind the board: it draws a bright edge on every
    // shoulder and cloak, which is what separates a figure from the dark behind it.
    const back = new THREE.DirectionalLight(0x8fb6ff, 1.05);
    back.position.set(-2.5, 5.5, -9);
    this.scene.add(back);

    const ember = new THREE.PointLight(0xff6a2a, 9, 16, 2);
    ember.position.set(3.4, 1.2, 3.2);
    this.scene.add(ember);
    this.ember = ember;

    // Front fill, kept on the camera: without it, armour and cloaks lit only from
    // behind read as flat black cut-outs instead of figures.
    const fill = new THREE.DirectionalLight(0xc6d6ff, 0.82);
    fill.position.set(0, 3.4, 12);
    this.scene.add(fill);
    this.fill = fill;

    this.floor = this.makeFloor();
    this.scene.add(this.floor);
    this.pillars = this.makePillars();
    this.scene.add(this.pillars);
    this.arch = this.makeArch();
    this.scene.add(this.arch);
    this.embers = this.makeEmbers();
    this.scene.add(this.embers);

    this.clock = new THREE.Clock();
    this.handlers = [];
    window.addEventListener('resize', () => this.resize());
  }

  makeFloor() {
    const size = 512;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.fillStyle = '#120e17';
    g.fillRect(0, 0, size, size);
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const a = 0.03 + Math.random() * 0.07;
      g.fillStyle = Math.random() < 0.35 ? `rgba(255,140,70,${a})` : `rgba(120,140,220,${a})`;
      g.fillRect(x, y, 2 + Math.random() * 3, 1 + Math.random() * 2);
    }
    // Faint masonry lines so the camera has something to read depth against.
    g.strokeStyle = 'rgba(140,120,190,0.10)';
    g.lineWidth = 2;
    for (let i = 0; i <= size; i += 64) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i, size);
      g.moveTo(0, i);
      g.lineTo(size, i);
      g.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0.05 });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.receiveShadow = true;
    mesh.position.y = -0.02;
    return mesh;
  }

  makePillars() {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0x1b1526, roughness: 0.85, metalness: 0.2 });
    const glow = new THREE.MeshBasicMaterial({ color: 0x5a3a8a, transparent: true, opacity: 0.55 });
    const spots = [
      [-8.5, -4], [-8.5, 3.5], [8.5, -4], [8.5, 3.5], [-4.5, -9], [4.5, -9],
    ];
    for (const [x, z] of spots) {
      const h = 7 + Math.random() * 2.5;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, h, 7), mat);
      col.position.set(x, h / 2, z);
      col.castShadow = true;
      group.add(col);
      const rune = new THREE.Mesh(new THREE.PlaneGeometry(0.22, h * 0.55), glow);
      rune.position.set(x, h / 2, z + 0.62);
      group.add(rune);
    }
    return group;
  }

  // A broken arch and a haze of drifting embers: the board is lit from below by the
  // floor and from behind by the arch, so the fight never sits in a black void.
  makeArch() {
    const group = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: 0x241a33, roughness: 0.9, metalness: 0.15 });
    const arch = new THREE.Mesh(new THREE.TorusGeometry(6.4, 0.42, 8, 40, Math.PI), stone);
    arch.position.set(0, 0.2, -11.5);
    group.add(arch);
    for (const x of [-6.4, 6.4]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 6, 8), stone);
      col.position.set(x, 3, -11.5);
      group.add(col);
    }
    const sigilMat = new THREE.MeshBasicMaterial({ color: 0xff7a3d, transparent: true, opacity: 0.4 });
    const sigil = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.05, 6, 40), sigilMat);
    sigil.position.set(0, 4.6, -11.2);
    group.add(sigil);
    this.sigil = sigil;
    return group;
  }

  makeEmbers() {
    const count = 220;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    this.emberState = [];
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 22;
      pos[i * 3 + 1] = Math.random() * 9;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 18 - 2;
      const warm = Math.random() < 0.7;
      col[i * 3] = 1;
      col[i * 3 + 1] = warm ? 0.55 : 0.75;
      col[i * 3 + 2] = warm ? 0.28 : 1;
      this.emberState.push({ speed: 0.18 + Math.random() * 0.5, drift: (Math.random() - 0.5) * 0.4 });
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({ size: 0.075, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    return points;
  }

  // A prefiltered environment built from coloured panes: warm from above, cold from
  // the sides, ember from the floor. PMREM blurs it into a sky, so a polished
  // pauldron picks up a soft warm-to-blue sweep exactly like a real one would.
  makeEnvironment() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();

    // gradient dome, vertex-coloured so the horizon never bands
    const domeGeo = new THREE.SphereGeometry(60, 32, 24);
    const pos = domeGeo.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const top = new THREE.Color(0x2a3358);
    const mid = new THREE.Color(0x14101f);
    const bot = new THREE.Color(0x3a1a10);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 60;
      const c = y > 0 ? mid.clone().lerp(top, Math.pow(y, 0.7)) : mid.clone().lerp(bot, Math.pow(-y, 0.8));
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    domeGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    envScene.add(new THREE.Mesh(domeGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));

    // three soft light panes: the warm key, the cold rim, the ember pool
    const panes = [
      [-16, 22, 12, 0xffd8a8, 26, 26],
      [24, 12, -14, 0x6f9bff, 24, 24],
      [6, -6, 22, 0xff7030, 22, 22],
    ];
    for (const [x, y, z, color, w, h] of panes) {
      const pane = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
      );
      pane.position.set(x, y, z);
      pane.lookAt(0, 2, 0);
      envScene.add(pane);
    }

    const rt = pmrem.fromScene(envScene, 0.04, 0.1, 200);
    this.scene.environment = rt.texture;
    this.envRT = rt;
    pmrem.dispose();
    domeGeo.dispose();
  }

  // A soft dark ellipse pinned to the floor under a figure. Real shadows come from
  // the shadow map, but a contact shadow is what stops a model reading as pasted on
  // top of the ground instead of standing on it.
  makeContactShadow(radius = 0.5, opacity = 0.55) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, `rgba(0,0,0,${opacity})`);
    grad.addColorStop(0.45, `rgba(0,0,0,${opacity * 0.55})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, depthWrite: false, opacity: 1,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.012;
    mesh.renderOrder = 1;
    return mesh;
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // Camera presets: the fight looks down the board, the map looks along the road.
  moveCamera(target, look, seconds = 0.7) {
    this.camTween = {
      from: this.camera.position.clone(),
      to: new THREE.Vector3(...target),
      lookFrom: this.lookAt ? this.lookAt.clone() : new THREE.Vector3(0, 1.5, 0),
      lookTo: new THREE.Vector3(...look),
      t: 0,
      seconds,
    };
  }

  update(dt) {
    if (this.camTween) {
      const tw = this.camTween;
      tw.t = Math.min(1, tw.t + dt / tw.seconds);
      const e = 1 - Math.pow(1 - tw.t, 3);
      this.camera.position.lerpVectors(tw.from, tw.to, e);
      this.lookAt = new THREE.Vector3().lerpVectors(tw.lookFrom, tw.lookTo, e);
      this.camera.lookAt(this.lookAt);
      if (tw.t >= 1) this.camTween = null;
    }
    if (this.ember) this.ember.intensity = 8 + Math.sin(performance.now() * 0.004) * 2.4;
    if (this.sigil) this.sigil.rotation.z += dt * 0.25;
    if (this.embers) {
      const arr = this.embers.geometry.attributes.position.array;
      for (let i = 0; i < this.emberState.length; i++) {
        const st = this.emberState[i];
        arr[i * 3 + 1] += st.speed * dt;
        arr[i * 3] += Math.sin(arr[i * 3 + 1] * 1.3 + i) * st.drift * dt;
        if (arr[i * 3 + 1] > 9.5) {
          arr[i * 3 + 1] = -0.2;
          arr[i * 3] = (Math.random() - 0.5) * 22;
          arr[i * 3 + 2] = (Math.random() - 0.5) * 18 - 2;
        }
      }
      this.embers.geometry.attributes.position.needsUpdate = true;
    }
    this.renderer.render(this.scene, this.camera);
  }
}
