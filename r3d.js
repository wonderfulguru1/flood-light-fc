// Floodlight FC · 3D match renderer (Three.js)
// The match simulation stays in index.html. This module only reads its state each frame and draws it in 3D.
// Sections: Engine · Lighting · Pitch · Stadium · Goals & nets · Kit shader · Player factory · Animation · Ball · Officials · Camera · Performance
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const QUAL = {
  low:    { pr: .75, shadow: 0,    aa: false, crowd: 1800, pitchTex: 2048, selfShadow: false, animEvery: 2, blades: 0, parts: 120 },
  medium: { pr: 1,   shadow: 1024, aa: false, crowd: 4200, pitchTex: 2048, selfShadow: false, animEvery: 1, blades: 9000, parts: 240 },
  high:   { pr: 1.5, shadow: 2048, aa: true,  crowd: 8000, pitchTex: 2048, selfShadow: true,  animEvery: 1, blades: 26000, parts: 400 },
  ultra:  { pr: 2,   shadow: 4096, aa: true,  crowd: 14000, pitchTex: 4096, selfShadow: true, animEvery: 1, blades: 60000, parts: 600 },
};
const V3 = THREE.Vector3, Q = THREE.Quaternion;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, sm = t => t * t * (3 - 2 * t);
const tri = (t, a, b, c) => t <= a ? 0 : t < b ? (t - a) / (b - a) : t < c ? 1 - (t - b) / (c - b) : 0;
const angD = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d };

export async function create(api, canvas, modelUrl, qualityName) {
  /* ================= Engine ================= */
  let Qs = QUAL[qualityName] || QUAL.high;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: Qs.aa, powerPreference: 'high-performance', alpha: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = Qs.shadow > 0; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  let lost = false; canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true }, false);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, .5, 900);
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(modelUrl);

  /* ================= Lighting ================= */
  const hemi = new THREE.HemisphereLight(0xcfe6ff, 0x30502a, .9); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dd, 2.6); sun.castShadow = Qs.shadow > 0; scene.add(sun); scene.add(sun.target);
  const fill1 = new THREE.DirectionalLight(0xdfe8ff, 0), fill2 = new THREE.DirectionalLight(0xdfe8ff, 0); scene.add(fill1, fill2);
  function setShadow(sz) { sun.castShadow = sz > 0; renderer.shadowMap.enabled = sz > 0; if (sz) { sun.shadow.mapSize.set(sz, sz); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null } } const c = sun.shadow.camera; c.left = -34; c.right = 34; c.top = 26; c.bottom = -26; c.near = 10; c.far = 220; c.updateProjectionMatrix(); sun.shadow.bias = -.0004; sun.shadow.normalBias = .02; sun.shadow.radius = 3 }
  setShadow(Qs.shadow);

  /* ================= Shared state ================= */
  let tunnel = null, sunH = 90, adMat = null, adTexA = null, adTexG = null, photoMesh = null, flags = [];
  let dims = null, envGroup = null, pitchMat = null, crowdMesh = null, crowdU = { time: { value: 0 }, cheer: { value: 0 }, sing: { value: 0 }, singT: { value: 0 }, beat: { value: 0 } }, band = [], nets = [], lampMats = [], isNight = null, lastTeamsSig = '';
  const st = () => api.state();

  /* ================= Pitch ================= */
  function grassDetailTex() {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); const id = x.createImageData(256, 256);
    for (let i = 0; i < 256 * 256; i++) { const v = 128 + (Math.random() - .5) * 90; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255 }
    x.putImageData(id, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(90, 60); return t;
  }
  function pitchTexture(D, night, wet) {
    const { PW, PH, M, GH, BX, BY, MD } = D, W = PW + 2 * M + 8, H = PH + 2 * M + 8, res = Qs.pitchTex, ppm = res / W;
    const c = document.createElement('canvas'); c.width = res; c.height = Math.round(H * ppm); const x = c.getContext('2d');
    const X = v => (v + M + 4) * ppm, Y = v => (v + M + 4) * ppm;
    const base = wet ? [38, 98, 46] : [52, 122, 56];
    x.fillStyle = `rgb(${base})`; x.fillRect(0, 0, c.width, c.height);
    // mowing: wide bands along the length plus a faint cross-cut
    const bands = MD.n > 4 ? 18 : 8, bw = PW / bands;
    for (let i = 0; i < bands; i++) { x.fillStyle = i % 2 ? 'rgba(255,255,255,.055)' : 'rgba(0,0,0,.05)'; x.fillRect(X(i * bw), Y(-M - 4), bw * ppm, (PH + 2 * M + 8) * ppm) }
    for (let i = 0; i < 6; i++) { x.fillStyle = i % 2 ? 'rgba(255,255,255,.018)' : 'rgba(0,0,0,.018)'; x.fillRect(0, Y(i * PH / 6), c.width, PH / 6 * ppm) }
    // natural colour variation
    for (let i = 0; i < 900; i++) { const r = (2 + Math.random() * 7) * ppm; const gx = Math.random() * c.width, gy = Math.random() * c.height; const g = x.createRadialGradient(gx, gy, 0, gx, gy, r); const d = Math.random() < .5; g.addColorStop(0, d ? 'rgba(20,40,10,.07)' : 'rgba(170,200,90,.05)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(gx - r, gy - r, 2 * r, 2 * r) }
    // worn goalmouths
    for (const gx of [0, PW]) { const g = x.createRadialGradient(X(gx + (gx ? -3 : 3)), Y(PH / 2), 0, X(gx + (gx ? -3 : 3)), Y(PH / 2), 7 * ppm); g.addColorStop(0, 'rgba(110,95,60,.28)'); g.addColorStop(1, 'rgba(110,95,60,0)'); x.fillStyle = g; x.fillRect(X(gx - 8), Y(PH / 2 - 8), 16 * ppm, 16 * ppm) }
    // markings (12 cm)
    x.strokeStyle = 'rgba(245,248,245,.92)'; x.lineWidth = .12 * ppm; x.lineJoin = 'miter';
    const R = (a, b, w, h) => x.strokeRect(X(a), Y(b), w * ppm, h * ppm);
    R(0, 0, PW, PH); x.beginPath(); x.moveTo(X(PW / 2), Y(0)); x.lineTo(X(PW / 2), Y(PH)); x.stroke();
    const CR = MD.CR, cy = PH / 2; x.beginPath(); x.arc(X(PW / 2), Y(cy), CR * ppm, 0, 7); x.stroke();
    x.fillStyle = x.strokeStyle; const spot = (a, b) => { x.beginPath(); x.arc(X(a), Y(b), .14 * ppm, 0, 7); x.fill() }; spot(PW / 2, cy);
    const GA = MD.GA, SP = MD.SP;
    for (const s of [0, 1]) {
      const gx = s ? PW : 0, d = s ? -1 : 1;
      R(s ? PW - BX : 0, cy - BY, BX, 2 * BY); R(s ? PW - GA[0] : 0, cy - GA[1], GA[0], 2 * GA[1]);
      spot(gx + d * SP, cy);
      x.save(); x.beginPath(); x.rect(s ? 0 : X(BX), 0, s ? X(PW - BX) : c.width, c.height); x.clip(); x.beginPath(); x.arc(X(gx + d * SP), Y(cy), CR * ppm, 0, 7); x.stroke(); x.restore();
      for (const cyy of [0, PH]) { x.beginPath(); x.arc(X(gx), Y(cyy), 1 * ppm, 0, 7); x.save(); x.clip(); x.restore(); x.stroke() }
    }
    // technical areas (dashed) on the near side
    if (MD.n > 4) { x.setLineDash([.5 * ppm, .4 * ppm]); for (const s of [-1, 1]) R(PW / 2 + s * 9 - 4.5, PH + 1, 9, Math.min(M - 1.5, 3.5)); x.setLineDash([]) }
    // goal-line shadows of the frame are real 3D shadows, nothing painted here
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    return { tex: t, W, H };
  }

  /* ================= Stadium ================= */
  // Spectator atlas: 16 supporters x 2 poses (seated-watching / arms raised). Columns 0-7 home shirts, 8-11 away, 12-15 neutral.
  function crowdAtlas(c0, c1) {
    const CW = 64, CH = 112, c = document.createElement('canvas'); c.width = CW * 16; c.height = CH * 2; const x = c.getContext('2d');
    const skins = ['#f1c9a5', '#e0ac69', '#c68642', '#8d5524', '#5c3a1e', '#ffdbac', '#a86b3c', '#d9a066'], hairs = ['#1b130d', '#3b2414', '#6b4a2b', '#b08850', '#0d0d0d', '#7a7a7a', '#d8c08a'];
    const neutral = ['#2a2f3a', '#efefef', '#4a5a7a', '#6b5a48', '#1d1d1d', '#8a2a2a'];
    const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16); let r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255; r = Math.max(0, Math.min(255, r * f)); g = Math.max(0, Math.min(255, g * f)); b = Math.max(0, Math.min(255, b * f)); return `rgb(${r | 0},${g | 0},${b | 0})` };
    for (let col = 0; col < 16; col++) for (let row = 0; row < 2; row++) {
      const ox = col * CW, oy = row * CH, up = row == 1, rnd = k => ((Math.sin(col * 91.7 + k * 13.1) * 43758.5) % 1 + 1) % 1;
      const shirt = col < 8 ? (rnd(1) < .75 ? c0 : '#f2f2f2') : col < 12 ? (rnd(1) < .75 ? c1 : '#1d1d1d') : neutral[(rnd(2) * neutral.length) | 0];
      const skin = skins[(rnd(3) * skins.length) | 0], hair = hairs[(rnd(4) * hairs.length) | 0], scarf = rnd(5) < .35, hat = rnd(6) < .2, cx = ox + 32, w = 22 + rnd(7) * 8;
      x.save(); x.beginPath(); x.rect(ox, oy, CW, CH); x.clip();
      // body with soft side shading
      const g = x.createLinearGradient(cx - w, 0, cx + w, 0); g.addColorStop(0, shade(shirt, .62)); g.addColorStop(.45, shade(shirt, 1.05)); g.addColorStop(1, shade(shirt, .7));
      x.fillStyle = g; x.beginPath(); x.moveTo(cx - w, oy + CH); x.quadraticCurveTo(cx - w - 1, oy + 58, cx - 13, oy + 52); x.lineTo(cx + 13, oy + 52); x.quadraticCurveTo(cx + w + 1, oy + 58, cx + w, oy + CH); x.fill();
      // arms: resting, or raised above the head when cheering
      x.strokeStyle = shade(shirt, .8); x.lineWidth = 9; x.lineCap = 'round';
      if (up) { x.beginPath(); x.moveTo(cx - w + 4, oy + 60); x.lineTo(cx - w - 2, oy + 30); x.lineTo(cx - w + 2, oy + 8); x.moveTo(cx + w - 4, oy + 60); x.lineTo(cx + w + 2, oy + 30); x.lineTo(cx + w - 2, oy + 8); x.stroke(); x.fillStyle = skin; for (const s2 of [-1, 1]) { x.beginPath(); x.arc(cx + s2 * (w - 2), oy + 7, 5, 0, 7); x.fill() } }
      else { x.beginPath(); x.moveTo(cx - w + 4, oy + 62); x.lineTo(cx - w + 2, oy + 96); x.moveTo(cx + w - 4, oy + 62); x.lineTo(cx + w - 2, oy + 96); x.stroke() }
      if (scarf) { x.fillStyle = col < 8 ? '#ffffff' : col < 12 ? shade(c1, 1.2) : '#c8102e'; x.fillRect(cx - 13, oy + 50, 26, 7); x.fillRect(cx + 4, oy + 55, 7, 22) }
      // neck, head with light from above-left, hair, simple facial shading
      x.fillStyle = shade(skin, .85); x.fillRect(cx - 5, oy + 42, 10, 12);
      const hg = x.createRadialGradient(cx - 4, oy + 28, 2, cx, oy + 32, 14); hg.addColorStop(0, shade(skin, 1.12)); hg.addColorStop(1, shade(skin, .78));
      x.fillStyle = hg; x.beginPath(); x.ellipse(cx, oy + 32, 10.5, 13, 0, 0, 7); x.fill();
      x.fillStyle = 'rgba(40,20,10,.55)'; x.fillRect(cx - 6, oy + 30, 3, 2); x.fillRect(cx + 3, oy + 30, 3, 2); x.fillRect(cx - 3, oy + 38, 6, 1.5);
      x.fillStyle = hat ? (col < 8 ? c0 : col < 12 ? c1 : '#222') : hair; x.beginPath(); x.ellipse(cx, oy + (hat ? 22 : 24), hat ? 12 : 10.8, hat ? 8 : 7.5 + rnd(8) * 3, 0, Math.PI, 0); x.fill(); if (hat) x.fillRect(cx - 13, oy + 21, 26, 3);
      x.restore();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function goalTex(col) {
    const c = document.createElement('canvas'); c.width = 2048; c.height = 128; const x = c.getContext('2d');
    for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#101010' : col; x.fillRect(i * 256, 0, 256, 128); x.fillStyle = i % 2 ? col : '#ffffff'; x.font = '900 86px Barlow, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('GOAL!', i * 256 + 128, 68) }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
  }
  function adTex(names) {
    const c = document.createElement('canvas'); c.width = 4096; c.height = 128; const x = c.getContext('2d');
    const msgs = ['FLOODLIGHT FC', 'PLAY FAIR', names[0], 'RESPECT', names[1], 'FOOTBALL FOR ALL', 'NO TO RACISM', 'FLOODLIGHT FC'];
    const cols = [['#0d2a5e', '#ffffff'], ['#d4202c', '#ffffff'], ['#101010', '#ffd23f'], ['#1f8a4c', '#ffffff']];
    const w = c.width / msgs.length;
    msgs.forEach((m, i) => { const [bg, fg] = cols[i % cols.length]; x.fillStyle = bg; x.fillRect(i * w, 0, w, 128); x.fillStyle = fg; x.font = '800 64px Barlow, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(m).toUpperCase().slice(0, 22), i * w + w / 2, 66) });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t;
  }
  function buildEnv(D, S0) {
    if (envGroup) { scene.remove(envGroup); envGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => { if (m.map) m.map.dispose(); m.dispose() }) } }) }
    envGroup = new THREE.Group(); scene.add(envGroup); nets = []; lampMats = [];
    const { PW, PH, M, GH, GZ, MD } = D, ND = MD.ND, big = MD.n > 4;
    // ground
    const pt = pitchTexture(D, S0.night, S0.wet);
    pitchMat = new THREE.MeshStandardMaterial({ map: pt.tex, roughness: S0.wet ? .55 : .93, metalness: 0, bumpMap: grassDetailTex(), bumpScale: .6 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(pt.W, pt.H), pitchMat); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; envGroup.add(ground);
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(PW + 160, PH + 160), new THREE.MeshStandardMaterial({ color: 0x2b3a2c, roughness: 1 })); apron.rotation.x = -Math.PI / 2; apron.position.y = -.02; apron.receiveShadow = true; envGroup.add(apron);
    // goals
    const postMat = new THREE.MeshStandardMaterial({ color: 0xf6f6f6, roughness: .35, metalness: .1 });
    const pr = .06;
    for (const s of [0, 1]) {
      const gx = (s ? PW : 0) - PW / 2, d = s ? 1 : -1, g = new THREE.Group(); g.position.x = gx;
      const post = new THREE.CylinderGeometry(pr, pr, GZ + pr, 16);
      for (const z of [-GH, GH]) { const m = new THREE.Mesh(post, postMat); m.position.set(0, (GZ + pr) / 2, z); m.castShadow = true; g.add(m) }
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr, 2 * GH + 2 * pr, 16), postMat); bar.rotation.x = Math.PI / 2; bar.position.set(0, GZ, 0); bar.castShadow = true; g.add(bar);
      // back frame (thin, angled stanchions)
      const fm = new THREE.MeshStandardMaterial({ color: 0xdedede, roughness: .5 });
      for (const z of [-GH, GH]) { const a = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, Math.hypot(ND, GZ), 8), fm); a.position.set(d * ND / 2, GZ / 2, z); a.rotation.z = d * Math.atan2(ND, GZ); g.add(a); const b2 = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, ND, 8), fm); b2.rotation.z = Math.PI / 2; b2.position.set(d * ND / 2, .02, z); g.add(b2) }
      const bb = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 2 * GH, 8), fm); bb.rotation.x = Math.PI / 2; bb.position.set(d * ND, .02, 0); g.add(bb);
      // deformable net: grid of line segments over back, roof and sides
      const net = makeNet(GH, GZ, ND, d); g.add(net.lines); nets.push(Object.assign(net, { gx, d }));
      envGroup.add(g);
    }
    // corner flags
    const flagMat = new THREE.MeshStandardMaterial({ color: 0xffd23f, side: THREE.DoubleSide, roughness: .8 }), poleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .5 });
    for (const cx of [0, PW]) for (const cz of [0, PH]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, 1.5, 6), poleMat); p.position.set(cx - PW / 2, .75, cz - PH / 2); p.castShadow = true; envGroup.add(p); const f = new THREE.Mesh(new THREE.PlaneGeometry(.45, .32), flagMat); f.position.set(cx - PW / 2 + .23, 1.33, cz - PH / 2); f.userData.flag = 1; envGroup.add(f) }
    // advertising boards
    adTexA = adTex(S0.teamNames); adTexG = goalTex(S0.teamCols[0]);
    const adM = new THREE.MeshStandardMaterial({ map: adTexA, roughness: .6, emissive: 0xffffff, emissiveIntensity: S0.night ? .35 : .05, emissiveMap: null });
    adM.emissiveMap = adM.map; adMat = adM; lampMats.push({ m: adM, day: .25, night: .55 });
    const bh = .9, off = big ? 4 : 2.2;
    const boards = [[PW + 2 * off, -PH / 2 - off, 0, 0], [PW + 2 * off, PH / 2 + off, Math.PI, 0], [PH + 2 * off, -PW / 2 - off, Math.PI / 2, 1], [PH + 2 * off, PW / 2 + off, -Math.PI / 2, 1]];
    const TW = 3.6; // tunnel walkway width
    for (const [len0, pos, rot, side] of boards) for (const part of (!side && pos < 0 ? [-1, 1] : [0])) {
      const len = part ? (len0 - TW - .6) / 2 : len0;
      const geo = new THREE.BoxGeometry(len, bh, .12); const m = new THREE.Mesh(geo, [new THREE.MeshStandardMaterial({ color: 0x222222 }), new THREE.MeshStandardMaterial({ color: 0x222222 }), new THREE.MeshStandardMaterial({ color: 0x111111 }), new THREE.MeshStandardMaterial({ color: 0x111111 }), adM, adM]);
      adTexA.repeat.set(len / 60, 1); adTexG.repeat.set(len / 30, 1);
      if (side) { m.position.set(pos, bh / 2, 0); m.rotation.y = rot } else { m.position.set(part * (TW / 2 + .3 + len / 2), bh / 2, pos); m.rotation.y = rot }
      m.castShadow = true; m.receiveShadow = true; envGroup.add(m);
    }
    // benches / dugouts on the near touchline
    if (big) {
      const dug = new THREE.MeshStandardMaterial({ color: 0x1b2430, roughness: .6 }), glass = new THREE.MeshStandardMaterial({ color: 0x9fc7e8, transparent: true, opacity: .35, roughness: .1, metalness: .1 }), seat = new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: .7 });
      for (const s of [-1, 1]) {
        const g = new THREE.Group(); g.position.set(s * 9, 0, PH / 2 + off + 1.6); g.rotation.y = Math.PI;
        const back = new THREE.Mesh(new THREE.BoxGeometry(7, 1.9, .1), dug); back.position.set(0, .95, -.9); const roof = new THREE.Mesh(new THREE.BoxGeometry(7, .06, 1.9), glass); roof.position.set(0, 1.95, 0);
        const bench = new THREE.Mesh(new THREE.BoxGeometry(6.6, .45, .55), seat); bench.position.set(0, .23, -.55);
        for (const m of [back, roof, bench]) { m.castShadow = true; m.receiveShadow = true; g.add(m) }
        envGroup.add(g);
      }
    }
    // stands, crowd, roof, floodlight masts
    const standMat = new THREE.MeshStandardMaterial({ color: 0x4a515c, roughness: .9 }), seatMat = new THREE.MeshStandardMaterial({ color: 0x23324a, roughness: .8 });
    const gap = big ? 8 : 5, rows = big ? 24 : 12, rd = .8, rh = .42;
    const sides = [{ len: PW + 2 * gap, cx: 0, cz: -PH / 2 - gap, ry: 0 }, { len: PW + 2 * gap, cx: 0, cz: PH / 2 + gap, ry: Math.PI }, { len: PH + 2 * gap, cx: -PW / 2 - gap, cz: 0, ry: Math.PI / 2 }, { len: PH + 2 * gap, cx: PW / 2 + gap, cz: 0, ry: -Math.PI / 2 }];
    const seats = [];
    { // players' tunnel: an entrance block in the far stand at halfway, and a ribbed walkway out towards the touchline
      const z0 = -PH / 2 - gap, TW2 = 3.6, TH = 2.7, hD = 2, g = new THREE.Group(); tunnel = g;
      const conc = new THREE.MeshStandardMaterial({ color: 0x5b6470, roughness: .8 }), dark = new THREE.MeshBasicMaterial({ color: 0x07090c }), fab = new THREE.MeshStandardMaterial({ color: 0x16243a, roughness: .7, side: THREE.DoubleSide }), stripeM = new THREE.MeshStandardMaterial({ color: S0.teamCols[0], roughness: .6, side: THREE.DoubleSide });
      const wallL = new THREE.Mesh(new THREE.BoxGeometry(.6, TH + .5, hD), conc); wallL.position.set(-TW2 / 2 - .3, (TH + .5) / 2, z0 + hD / 2); const wallR = wallL.clone(); wallR.position.x *= -1;
      const top = new THREE.Mesh(new THREE.BoxGeometry(TW2 + 1.2, .5, hD), conc); top.position.set(0, TH + .25, z0 + hD / 2);
      const inner = new THREE.Mesh(new THREE.PlaneGeometry(TW2, TH), dark); inner.position.set(0, TH / 2, z0 + .02);
      const roofIn = new THREE.Mesh(new THREE.PlaneGeometry(TW2, hD), dark); roofIn.rotation.x = Math.PI / 2; roofIn.position.set(0, TH - .01, z0 + hD / 2);
      const lightStrip = new THREE.Mesh(new THREE.BoxGeometry(TW2 * .8, .05, .2), new THREE.MeshBasicMaterial({ color: 0xfff3d0 })); lightStrip.position.set(0, TH - .06, z0 + .6);
      const sc = document.createElement('canvas'); sc.width = 512; sc.height = 96; const sx = sc.getContext('2d'); sx.fillStyle = '#0b1220'; sx.fillRect(0, 0, 512, 96); sx.fillStyle = '#ffe14d'; sx.font = '900 54px Barlow, sans-serif'; sx.textAlign = 'center'; sx.textBaseline = 'middle'; sx.fillText('FLOODLIGHT FC', 256, 50);
      const st2 = new THREE.CanvasTexture(sc); st2.colorSpace = THREE.SRGBColorSpace; const sign = new THREE.Mesh(new THREE.PlaneGeometry(TW2 + 1, (TW2 + 1) * 96 / 512), new THREE.MeshBasicMaterial({ map: st2 })); sign.position.set(0, TH + .5 + .45, z0 + hD + .01);
      g.add(wallL, wallR, top, inner, roofIn, lightStrip, sign);
      // the walkway: an arched, ribbed canopy over a dark mat from the entrance to just short of the touchline
      const wLen = gap - hD - 1.3, rad = TW2 / 2;
      if (wLen > .6) { const cg = new THREE.CylinderGeometry(rad, rad, wLen, 28, 1, true, -Math.PI / 2, Math.PI); cg.rotateX(-Math.PI / 2); const can = new THREE.Mesh(cg, fab); can.scale.y = (TH - .1) / rad; can.position.set(0, 0, z0 + hD + wLen / 2); g.add(can);
        for (let z = 0; z <= wLen + .01; z += Math.max(.8, wLen / Math.round(wLen / .9))) { const rb = new THREE.Mesh(new THREE.TorusGeometry(rad + .02, .05, 6, 28, Math.PI), z > wLen - .2 || z < .1 ? stripeM : conc); rb.scale.y = (TH - .1) / rad; rb.position.set(0, 0, z0 + hD + z); g.add(rb) }
        const mat2 = new THREE.Mesh(new THREE.PlaneGeometry(TW2 - .2, wLen + hD), new THREE.MeshStandardMaterial({ color: 0x1f2a24, roughness: 1 })); mat2.rotation.x = -Math.PI / 2; mat2.position.set(0, .012, z0 + (wLen + hD) / 2); g.add(mat2) }
      envGroup.add(g) }
    for (const sd of sides) {
      const g = new THREE.Group(); g.position.set(sd.cx, 0, sd.cz); g.rotation.y = sd.ry;
      // stepped terrace built as one extruded profile (front faces the pitch along +z in local space)
      const sh = new THREE.Shape(); sh.moveTo(0, 0); for (let r = 0; r < rows; r++) { sh.lineTo(-(r) * rd, 1.2 + r * rh); sh.lineTo(-(r + 1) * rd, 1.2 + r * rh) } sh.lineTo(-rows * rd, 0); sh.lineTo(0, 0);
      const geo = new THREE.ExtrudeGeometry(sh, { depth: sd.len, bevelEnabled: false }); geo.rotateY(-Math.PI / 2); geo.translate(sd.len / 2, 0, 0);
      const terrace = new THREE.Mesh(geo, seatMat); terrace.receiveShadow = true; g.add(terrace);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(sd.len, .05, .05), new THREE.MeshStandardMaterial({ color: 0xc9ced4, metalness: .8, roughness: .35 })); rail.position.set(0, 2.15, .02); g.add(rail);
      for (let a = -sd.len / 2 + 11 * .55 + .27; a < sd.len / 2; a += 22 * .55) { const st = new THREE.Mesh(new THREE.BoxGeometry(.9, .04, rows * rd), standMat); st.position.set(a, 1.2 + rows * rh / 2, -rows * rd / 2); st.rotation.x = Math.atan2(rh, rd); g.add(st) }
      const roof = new THREE.Mesh(new THREE.BoxGeometry(sd.len, .3, rows * rd * .9), new THREE.MeshStandardMaterial({ color: 0x8b939c, roughness: .6, metalness: .3 })); roof.position.set(0, 1.2 + rows * rh + 4.5, -rows * rd * .55); roof.castShadow = Qs.shadow >= 2048; g.add(roof);
      const back = new THREE.Mesh(new THREE.BoxGeometry(sd.len, 1.2 + rows * rh + 4.6, .4), standMat); back.position.set(0, (1.2 + rows * rh + 4.6) / 2, -rows * rd - .2); g.add(back);
      envGroup.add(g);
      for (let r = 0; r < rows; r++) seats.push({ g, sd, r });
    }
    // crowd: instanced billboards (spectators), coloured by team support, animated in the vertex shader
    const N = Qs.crowd, geoP = new THREE.PlaneGeometry(.52, .91); geoP.translate(0, .42, 0);
    const crowdMat = new THREE.MeshStandardMaterial({ map: crowdAtlas(S0.teamCols[0], S0.teamCols[1]), alphaTest: .5, roughness: .95, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: .22 }); crowdMat.emissiveMap = crowdMat.map;
    crowdMat.onBeforeCompile = sh => { sh.uniforms.uTime = crowdU.time; sh.uniforms.uCheer = crowdU.cheer; sh.uniforms.uSing = crowdU.sing; sh.uniforms.uSingT = crowdU.singT; sh.uniforms.uBeat = crowdU.beat; sh.vertexShader = 'uniform float uTime;uniform float uCheer;uniform float uSing;uniform float uSingT;uniform float uBeat;attribute float aVar;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed.y+= 0.025*sin(uTime*1.1+ph) + up*(0.12+0.18*max(0.0,sin(uTime*8.0+ph)))*(1.0-0.6*sg) + sg*0.05*abs(sin(uBeat*3.14159));\n transformed.x+= sg*0.09*sin(uBeat*1.5708+ph*0.05);`).replace('#include <uv_vertex>', `#include <uv_vertex>\n float ph=float(gl_InstanceID)*1.731; float tm=aVar<7.5?0.0:(aVar<11.5?1.0:2.0); float sg=uSing*(1.0-step(0.5,abs(tm-uSingT))); float up=max(step(0.35,uCheer)*step(fract(ph*0.37),0.78), sg*step(0.0,sin(uBeat*3.14159))*step(fract(ph*0.53),0.6));\n vMapUv=vec2((vMapUv.x+aVar)/16.0,(vMapUv.y+(1.0-up))/2.0);`) };
    const aVar = new Float32Array(N); geoP.setAttribute('aVar', new THREE.InstancedBufferAttribute(aVar, 1)); crowdMesh = new THREE.InstancedMesh(geoP, crowdMat, N); crowdMesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    const m4 = new THREE.Matrix4(), q = new Q(), pos = new V3(), scl = new V3(1, 1, 1), col = new THREE.Color();
    const c0 = new THREE.Color(S0.teamCols[0]), c1 = new THREE.Color(S0.teamCols[1]), neutral = [0xdedede, 0x2a2a2a, 0x3b4a6b, 0x7a6a55, 0xa0a8b0];
    const totalSeats = seats.reduce((a, s) => a + s.sd.len / .55, 0), keep = Math.min(1, N / totalSeats);
    let k = 0;
    for (const s of seats) {
      const n = Math.floor(s.sd.len / .55);
      for (let i = 0; i < n && k < N; i++) {
        if (i % 22 == 11 || Math.random() > keep * 1.05) continue; // stairway aisles
        if (s.sd === sides[0] && s.r < 8 && Math.abs(-s.sd.len / 2 + (i + .5) * .55) < 2.9) continue; // tunnel entrance
        const lx = -s.sd.len / 2 + (i + .5) * .55 + (Math.random() - .5) * .15, ly = 1.2 + s.r * rh, lz = -(s.r + .45) * rd;
        pos.set(lx, ly, lz).applyAxisAngle(new V3(0, 1, 0), s.sd.ry).add(new V3(s.sd.cx, 0, s.sd.cz));
        q.setFromAxisAngle(new V3(0, 1, 0), s.sd.ry); const hs = .9 + Math.random() * .25; scl.set(hs, hs, hs);
        m4.compose(pos, q, scl); crowdMesh.setMatrixAt(k, m4);
        const home = s.sd.cx < 0 || (s.sd.cz !== 0 && lx < 0); const r = Math.random();
        aVar[k] = r < .62 ? (home ? (Math.random() * 8 | 0) : 8 + (Math.random() * 4 | 0)) : r < .74 ? (home ? 8 + (Math.random() * 4 | 0) : (Math.random() * 8 | 0)) : 12 + (Math.random() * 4 | 0); const lv = .82 + Math.random() * .2; col.setRGB(lv, lv, lv); crowdMesh.setColorAt(k, col); k++;
      }
    }
    crowdMesh.count = k; crowdMesh.instanceColor.needsUpdate = true; envGroup.add(crowdMesh);
    // supporters' flags in the stands, waving in the vertex shader
    // fans' bands at the front of each end: drummers and trumpeters in their team's colours
    band = [];
    { const skinC = [0x8d5524, 0xc68642, 0xe0ac69, 0x5a3a22, 0xf1c27d], gold = new THREE.MeshStandardMaterial({ color: 0xd9a92b, metalness: .85, roughness: .3 }), drumM = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: .5 });
      for (const tm of [0, 1]) { const sd = sides[tm == 0 ? 2 : 3], col = new THREE.MeshStandardMaterial({ color: S0.teamCols[tm], roughness: .85 }), rimM = new THREE.MeshStandardMaterial({ color: S0.teamCols[tm], roughness: .4 });
        for (let i = 0; i < (big ? 6 : 4); i++) { const kind = i % 3 == 2 ? 'tr' : 'dr', g = new THREE.Group(), skin = new THREE.MeshStandardMaterial({ color: skinC[(i * 3 + tm) % skinC.length], roughness: .7 });
          const body = new THREE.Mesh(new THREE.CapsuleGeometry(.17, .42, 4, 8), col); body.position.y = .62; const head = new THREE.Mesh(new THREE.SphereGeometry(.11, 12, 10), skin); head.position.y = 1.06;
          const legs = new THREE.Mesh(new THREE.CapsuleGeometry(.12, .3, 4, 6), new THREE.MeshStandardMaterial({ color: 0x222833 })); legs.position.y = .27; g.add(body, head, legs);
          const arm = sx => { const pv = new THREE.Group(); pv.position.set(sx * .2, .84, 0); const a = new THREE.Mesh(new THREE.CapsuleGeometry(.045, .3, 3, 6), skin); a.position.y = -.17; pv.add(a); g.add(pv); return pv };
          const aL = arm(-1), aR = arm(1); let inst = null;
          if (kind == 'dr') { inst = new THREE.Group(); const d = new THREE.Mesh(new THREE.CylinderGeometry(.24, .24, .26, 20), drumM); d.rotation.x = Math.PI / 2; const r1 = new THREE.Mesh(new THREE.TorusGeometry(.24, .025, 6, 20), rimM), r2 = r1.clone(); r1.position.z = .13; r2.position.z = -.13; inst.add(d, r1, r2); inst.position.set(0, .55, .26); g.add(inst);
            for (const a of [aL, aR]) { const st2 = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .32, 5), new THREE.MeshStandardMaterial({ color: 0xd8c49a })); st2.position.set(0, -.36, .12); st2.rotation.x = 1.2; a.add(st2) } }
          else { inst = new THREE.Group(); const tube = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .34, 6), gold); tube.rotation.x = Math.PI / 2; tube.position.z = .17; const bell = new THREE.Mesh(new THREE.ConeGeometry(.08, .14, 14, 1, true), gold); bell.rotation.x = -Math.PI / 2; bell.position.z = .38; inst.add(tube, bell); inst.position.set(0, 1.02, .1); g.add(inst) }
          const lx = (i - ((big ? 6 : 4) - 1) / 2) * .75, pos2 = new V3(lx, 1.2 + .5 * rh, -.35 * rd).applyAxisAngle(new V3(0, 1, 0), sd.ry).add(new V3(sd.cx, 0, sd.cz));
          g.position.copy(pos2); g.rotation.y = sd.ry + Math.PI; g.scale.setScalar(.95); envGroup.add(g); band.push({ g, kind, tm, aL, aR, inst, ph: i * .37 }) } } }
    flags = [];
    for (let f = 0; f < (big ? 18 : 6); f++) {
      const sd = sides[f % 4], r = 2 + (f * 7) % (rows - 4), lx = (((f * 37) % 100) / 100 - .5) * sd.len * .85;
      const fc = document.createElement('canvas'); fc.width = 64; fc.height = 40; const fx = fc.getContext('2d'); const ca = f % 3 == 2 ? S0.teamCols[1] : S0.teamCols[0]; fx.fillStyle = ca; fx.fillRect(0, 0, 64, 40); fx.fillStyle = '#ffffff'; if (f % 2) fx.fillRect(0, 14, 64, 12); else fx.fillRect(26, 0, 12, 40);
      const fm = new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(fc), side: THREE.DoubleSide, roughness: .9 }); fm.map.colorSpace = THREE.SRGBColorSpace;
      fm.onBeforeCompile = sh => { sh.uniforms.uTime = crowdU.time; sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n float u=position.x+0.6; transformed.z+=sin(uTime*3.0+u*4.0+${f}.0)*0.12*u; transformed.y+=sin(uTime*2.3+u*3.0)*0.04*u;`) };
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(1.2, .75, 8, 2), fm); const pole = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, 1.6, 5), poleMat);
      const p0 = new V3(lx, 1.2 + r * rh + 1.4, -(r + .45) * rd).applyAxisAngle(new V3(0, 1, 0), sd.ry).add(new V3(sd.cx, 0, sd.cz));
      fl.position.copy(p0).add(new V3(.6, .4, 0).applyAxisAngle(new V3(0, 1, 0), sd.ry)); fl.rotation.y = sd.ry; pole.position.copy(p0); envGroup.add(fl, pole);
    }
    // photographers crouched behind the goal lines
    if (big) {
      const pc = document.createElement('canvas'); pc.width = 64; pc.height = 64; const px = pc.getContext('2d');
      px.fillStyle = '#ff7a1a'; px.beginPath(); px.ellipse(32, 44, 18, 16, 0, 0, 7); px.fill(); px.fillStyle = '#d9a57a'; px.beginPath(); px.arc(32, 20, 9, 0, 7); px.fill(); px.fillStyle = '#1b1b1b'; px.fillRect(20, 14, 24, 8); px.fillRect(28, 22, 9, 14); px.fillStyle = '#222'; px.fillRect(12, 56, 40, 8);
      const pm = new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(pc), alphaTest: .5, side: THREE.DoubleSide, roughness: .9 }); pm.map.colorSpace = THREE.SRGBColorSpace;
      const pg = new THREE.PlaneGeometry(.75, .75); pg.translate(0, .37, 0); photoMesh = new THREE.InstancedMesh(pg, pm, 20); const m4b = new THREE.Matrix4(); let pk = 0;
      for (const sx of [-1, 1]) for (let k2 = 0; k2 < 10; k2++) { const z = (k2 < 5 ? -1 : 1) * (GH + 4 + (k2 % 5) * 2.2); m4b.compose(new V3(sx * (PW / 2 + off - .9), 0, z), new Q().setFromAxisAngle(new V3(0, 1, 0), sx > 0 ? -Math.PI / 2 : Math.PI / 2), new V3(1, 1, 1)); photoMesh.setMatrixAt(pk++, m4b) }
      envGroup.add(photoMesh);
    }
    // floodlight masts
    if (big) {
      const mastMat = new THREE.MeshStandardMaterial({ color: 0x6d747c, metalness: .5, roughness: .5 });
      const lampMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xfff6e0, emissiveIntensity: 0 }); lampMats.push({ m: lampMat, day: .15, night: 3.2 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const g = new THREE.Group(); g.position.set(sx * (PW / 2 + gap + 14), 0, sz * (PH / 2 + gap + 14));
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(.5, .9, 42, 8), mastMat); mast.position.y = 21; g.add(mast);
        const head = new THREE.Mesh(new THREE.BoxGeometry(8, 5, .6), lampMat); head.position.y = 43; head.lookAt(new V3(-sx * 60, -20, -sz * 60)); g.add(head);
        envGroup.add(g);
      }
    }
  }
  function makeNet(GH, GZ, ND, d) {
    // vertices on a regular mesh; segments connect neighbours. Rest positions kept for the spring.
    const pts = [], segs = [], step = .25;
    const idx = (arr, k) => arr.push(k);
    const nx = Math.round(2 * GH / step), ny = Math.round(GZ / step), nd = Math.max(2, Math.round(ND / step));
    const grid = (fn, a, b) => { const base = pts.length / 3; for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) { const p = fn(i / a, j / b); pts.push(p[0], p[1], p[2]) } for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) { const k = base + j * (a + 1) + i; if (i < a) segs.push(k, k + 1); if (j < b) segs.push(k, k + a + 1) } };
    grid((u, v) => [d * ND, v * GZ, -GH + u * 2 * GH], nx, ny); // back
    grid((u, v) => [d * v * ND, GZ, -GH + u * 2 * GH], nx, nd); // roof
    grid((u, v) => [d * u * ND, v * GZ * (1 - u * 0) , -GH], nd, ny); // side
    grid((u, v) => [d * u * ND, v * GZ, GH], nd, ny);
    const pos = new Float32Array(pts), rest = pos.slice(), vel = new Float32Array(pos.length);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(segs);
    const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xf2f2f2, transparent: true, opacity: .55 }));
    return { lines, pos, rest, vel, active: 0 };
  }
  function stepNets(dt, S0) {
    const b = S0.b;
    for (const n of nets) {
      const lx = b.x - S0.PW / 2 - n.gx, ly = b.z + .11, lz = b.y - S0.PH / 2;
      const inside = lx * n.d > -.1 && Math.abs(lz) < S0.GH + .3 && b.z < S0.GZ + .3;
      if (inside) n.active = 2.5; if (n.active <= 0) continue; n.active -= dt;
      const P = n.pos, Rr = n.rest, Vv = n.vel, h = Math.min(dt, 1 / 30);
      for (let i = 0; i < P.length; i += 3) {
        let fx = (Rr[i] - P[i]) * 60, fy = (Rr[i + 1] - P[i + 1]) * 60, fz = (Rr[i + 2] - P[i + 2]) * 60;
        if (inside) { const dx = P[i] - lx, dy = P[i + 1] - ly, dz = P[i + 2] - lz, dd = dx * dx + dy * dy + dz * dz; if (dd < .5) { const s = (S0.bs * .9) * (1 - dd / .5); fx += n.d * s * 40; fy += (dy) * s * 6; fz += dz * s * 6 } }
        Vv[i] = (Vv[i] + fx * h) * .9; Vv[i + 1] = (Vv[i + 1] + fy * h) * .9; Vv[i + 2] = (Vv[i + 2] + fz * h) * .9;
        P[i] += Vv[i] * h; P[i + 1] += Vv[i + 1] * h; P[i + 2] += Vv[i + 2] * h;
      }
      n.lines.geometry.attributes.position.needsUpdate = true;
    }
  }

  /* ================= Kit shader & body regions ================= */
  // Each vertex gets a region from its dominant bone and its bind-pose position (centimetres, T-pose, facing +Z).
  // 0 skin · 1 shirt · 2 shorts · 3 socks · 4 boots · 5 trim · 6 hands (gloves for keepers) · 7 hair · 8 forearm (sleeve for keepers)
  function classify(geo, bones, ext) {
    const pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, n = pos.count;
    // normalise to centimetres of a 181 cm figure, whatever units and height the model was authored in
    const U = 181 / Math.max(1e-6, ext.max - ext.min), y0 = ext.min; geo.userData.kitScale = U; geo.userData.kitY0 = y0;
    const reg = new Float32Array(n), kuv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      let best = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = si.getComponent(i, k) } }
      const bn = bones[best].name.replace('mixamorig', ''), x = pos.getX(i) * U, y = (pos.getY(i) - y0) * U, z = pos.getZ(i) * U, ax = Math.abs(x);
      let r = 0;
      if (/Head|Eye/.test(bn)) r = (y > 171 && z < 4) || (y > 163 && z < -4) ? 7 : 0;
      else if (bn == 'Neck') r = y < 147 ? 5 : 0;
      else if (/Spine|Shoulder/.test(bn)) r = 1;
      else if (bn == 'Hips') r = y > 100 ? 1 : 2;
      else if (/Arm$/.test(bn) && !/Fore/.test(bn)) r = ax < 26.5 ? (ax > 25 ? 5 : 1) : 0;
      else if (/ForeArm/.test(bn)) r = 8;
      else if (/Hand/.test(bn)) r = 6;
      else if (/UpLeg/.test(bn)) r = y > 71 ? 2 : 0;
      else if (/Leg$/.test(bn)) r = y > 48 ? 0 : (y > 45.5 ? 5 : 3);
      else if (/Foot/.test(bn)) r = y > 13 ? 3 : 4;
      else if (/Toe/.test(bn)) r = 4;
      // keep the shirt over the waist band of the shorts
      if (r == 2 && y > 99) r = 1;
      reg[i] = r;
      // back print coordinates: name and number on the upper back (x -17..17 cm, y 108..147 cm)
      kuv[i * 2] = (x + 15) / 30; kuv[i * 2 + 1] = (y - 116) / 34;
      if (z > 2) { kuv[i * 2] = -1 } // front of the body: no print
    }
    geo.setAttribute('kreg', new THREE.BufferAttribute(reg, 1)); geo.setAttribute('kuv', new THREE.BufferAttribute(kuv, 2));
  }
  const vestTex = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 300; const x = c.getContext('2d'); x.fillStyle = '#000'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = 'italic 700 46px "Comic Sans MS", "Marker Felt", cursive';
    ['FOR THE', 'FANS', 'ALWAYS', 'WITH US'].forEach((l, i) => { x.save(); x.translate(128, 52 + i * 64); x.rotate((i % 2 ? -1 : 1) * .03); x.fillText(l, 0, 0); x.restore() }); const t = new THREE.CanvasTexture(c); return t })();
  function kitMaterial() {
    const u = {
      cols: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color()] },
      printMap: { value: null }, printCol: { value: new THREE.Color() }, design: { value: 0 }, sec: { value: new THREE.Color() }, vest: { value: 0 }, vestMap: { value: vestTex },
    };
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .72, metalness: 0 });
    m.userData.u = u;
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u);
      sh.uniforms.kitScale = { value: m.userData.kitScale || 100 }; sh.uniforms.kitY0 = { value: m.userData.kitY0 || 0 };
      sh.vertexShader = 'uniform float kitScale;uniform float kitY0;attribute float kreg;attribute vec2 kuv;varying float vReg;varying vec2 vKuv;varying vec3 vBind;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vReg=kreg; vKuv=kuv; vBind=vec3(position.x*kitScale,(position.y-kitY0)*kitScale,position.z*kitScale);');
      sh.fragmentShader = 'uniform float vest;uniform sampler2D vestMap;uniform vec3 cols[9];uniform sampler2D printMap;uniform vec3 printCol;uniform float design;uniform vec3 sec;varying float vReg;varying vec2 vKuv;varying vec3 vBind;\n' +
        sh.fragmentShader
          .replace('#include <color_fragment>', `#include <color_fragment>
  int ri=int(vReg+0.5); vec3 kc=cols[0];
  if(ri==1)kc=cols[1]; else if(ri==2)kc=cols[2]; else if(ri==3)kc=cols[3]; else if(ri==4)kc=cols[4]; else if(ri==5)kc=cols[5]; else if(ri==6)kc=cols[6]; else if(ri==7)kc=cols[7]; else if(ri==8)kc=cols[8];
  if(ri==1){
    if(design>0.5&&design<1.5){ if(abs(vBind.x)>12.0&&abs(vBind.x)<17.0&&vBind.y<138.0) kc=sec; }
    else if(design>1.5&&design<2.5){ if(abs(vBind.x)<26.0&&mod(floor((vBind.x+40.0)/5.5),2.0)>0.5) kc=sec; }
    else if(design>2.5&&design<8.5){ if(mod(floor((vBind.y)/6.0),2.0)>0.5) kc=sec; }
    if(design<8.5&&vKuv.x>=0.0&&vKuv.x<=1.0&&vKuv.y>=0.0&&vKuv.y<=1.0&&vBind.z<0.0){ float a=texture2D(printMap,vec2(1.0-vKuv.x,vKuv.y)).a; kc=mix(kc,printCol,a); }
    // stitched seams at the shoulders and down the sides
    float seam=smoothstep(0.35,0.0,abs(abs(vBind.x)-17.5))*step(110.0,vBind.y)*step(vBind.y,142.0)+smoothstep(0.4,0.0,abs(vBind.y-143.0))*step(10.0,abs(vBind.x));
    kc*=1.0-0.18*clamp(seam,0.0,1.0);
    // knit texture
    kc*=0.96+0.04*sin(vBind.x*9.0)*sin(vBind.y*9.0);
  }
  if(ri==3){ kc*=0.94+0.06*sin(vBind.y*6.0); }
  if(design>8.5&&(ri==1||ri==5)){ // shirt off: sleeveless white vest with a handwritten message on the front
    if(abs(vBind.x)>14.0&&vBind.y>118.0) kc=cols[0]; else { kc=vec3(0.93); if(vBind.z>0.0){ vec2 vu=vec2((vBind.x+13.0)/26.0,(vBind.y-104.0)/34.0); if(vu.x>0.0&&vu.x<1.0&&vu.y>0.0&&vu.y<1.0){ float a=texture2D(printMap,vec2(vu.x,vu.y)).a; kc=mix(kc,vec3(0.12,0.22,0.75),a); } } }
  }
  #ifdef USE_MAP
  if(ri==0||ri==7) kc=diffuseColor.rgb;
  #endif
  diffuseColor.rgb=kc;`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  { int rj=int(vReg+0.5); roughnessFactor = rj==0?0.58: rj==7?0.75: rj==4?0.32: rj==6?0.55: 0.8; }`);
    };
    m.customProgramCacheKey = () => 'kit3';
    return m;
  }
  function printTexture(name, no) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 296; const x = c.getContext('2d');
    x.clearRect(0, 0, 256, 296); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const sn = String(name || '').split(' ').pop().toUpperCase().slice(0, 12);
    x.font = `800 ${sn.length > 9 ? 30 : 38}px Barlow, Arial, sans-serif`; x.fillText(sn, 128, 40);
    x.font = '900 170px Teko, Barlow, Arial, sans-serif'; x.fillText(String(no || ''), 128, 190);
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
  }

  /* ================= Player factory ================= */
  const base = gltf.scene; const clips = Object.fromEntries(gltf.animations.map(a => [a.name, a]));
  const ext = { min: 1e9, max: -1e9 }; base.traverse(o => { if (o.isSkinnedMesh) { o.geometry.computeBoundingBox(); ext.min = Math.min(ext.min, o.geometry.boundingBox.min.y); ext.max = Math.max(ext.max, o.geometry.boundingBox.max.y) } });
  base.traverse(o => { if (o.isSkinnedMesh) { classify(o.geometry, o.skeleton.bones, ext); o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false } });
  // calibrate the local axis of each joint we drive procedurally, measured on the bind pose
  const AX = {};
  {
    base.updateMatrixWorld(true);
    const B = n => base.getObjectByName('mixamorig' + n), wp = (o, v = new V3()) => o.getWorldPosition(v);
    const cal = (key, bone, child, dir) => {
      const b = B(bone), c = B(child), p0 = wp(c); let best = null;
      for (const a of ['x', 'y', 'z']) { const ax = new V3(a == 'x' ? 1 : 0, a == 'y' ? 1 : 0, a == 'z' ? 1 : 0), q0 = b.quaternion.clone(); b.quaternion.multiply(new Q().setFromAxisAngle(ax, .3)); base.updateMatrixWorld(true); const d = wp(c).sub(p0).normalize().dot(dir); b.quaternion.copy(q0); base.updateMatrixWorld(true); if (!best || Math.abs(d) > Math.abs(best.d)) best = { ax, d } }
      AX[key] = { ax: best.ax, s: Math.sign(best.d) || 1 };
    };
    const F = new V3(0, 0, 1), U = new V3(0, 1, 0), Rr = new V3(1, 0, 0);
    for (const s of ['Left', 'Right']) {
      cal(s + 'Thigh', s + 'UpLeg', s + 'Leg', F); cal(s + 'Knee', s + 'Leg', s + 'Foot', F.clone().negate());
      cal(s + 'ThighOut', s + 'UpLeg', s + 'Leg', s == 'Left' ? Rr : Rr.clone().negate());
      cal(s + 'ArmUp', s + 'Arm', s + 'ForeArm', U); cal(s + 'ArmFwd', s + 'Arm', s + 'ForeArm', F);
      cal(s + 'Elbow', s + 'ForeArm', s + 'Hand', F);
    }
    cal('SpineFwd', 'Spine', 'Neck', F); cal('SpineSide', 'Spine', 'Neck', Rr); cal('SpineTwist', 'Spine1', 'LeftShoulder', F);
    cal('HeadYaw', 'Head', 'LeftEye', Rr.clone().negate()); cal('HeadNod', 'Neck', 'HeadTop_End', F);
  }
  const tq = new Q();
  const rot = (b, key, a) => { if (!b || !a) return; const A = AX[key]; b.quaternion.multiply(tq.setFromAxisAngle(A.ax, a * A.s)) };
  const actors = [];
  function makeActor() {
    const root = new THREE.Group(), model = SkeletonUtils.clone(base); root.add(model); scene.add(root);
    const mats = [], bones = {};
    model.traverse(o => {
      if (o.isSkinnedMesh) { const m = kitMaterial(); m.userData.kitScale = o.geometry.userData.kitScale; m.userData.kitY0 = o.geometry.userData.kitY0; const om = o.material; if (om && om.map) { m.map = om.map; m.userData.orig = 1; if (om.normalMap) m.normalMap = om.normalMap } o.material = m; mats.push(m); o.castShadow = true; o.receiveShadow = Qs.selfShadow; o.frustumCulled = false }
      if (o.isBone) bones[o.name.replace('mixamorig', '')] = o;
    });
    const mixer = new THREE.AnimationMixer(model), act = {};
    for (const k of ['idle', 'walk', 'run', 'agree', 'headShake']) { if (!clips[k]) continue; const a = mixer.clipAction(clips[k]); a.play(); a.setEffectiveWeight(k == 'idle' ? 1 : 0); act[k] = a }
    const blob = new THREE.Mesh(blobGeo, blobMat); blob.renderOrder = 1; scene.add(blob);
    const card = new THREE.Mesh(new THREE.PlaneGeometry(.075, .11), new THREE.MeshBasicMaterial({ color: 0xffd400, side: THREE.DoubleSide })); card.visible = false;
    if (bones.RightHand) { bones.RightHand.add(card); card.position.set(0, 12, 0); card.scale.setScalar(100) }
    const A = { root, model, mixer, act, bones, mats, card, blob, sig: '', x: 0, z: 0, vx: 0, vz: 0, spd: 0, yaw: 0, yawV: 0, ph: 0, lean: 0, roll: 0, k: null, kN: -1, hN: -1, tN: -1, sl: 0, dive: 0, down: 0, hold: 0, cel: 0, arm: 0, armT: Math.random() * 5, shake: 0, fresh: true, scale: 1, used: false, crouch: 0, frame: 0 };
    actors.push(A); return A;
  }
  function hashF(A) { return ((A.mats[0] && A.mats[0].id || 1) * 0.6180339) % 1 }
  function hashS(s) { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }
  const SKINS = ['#f6d2b5', '#eebd96', '#d9a47a', '#c68642', '#a86b3c', '#8d5524', '#6b3e1f', '#4a2a15', '#e8b98c', '#7a4a2a'];
  const HAIR = ['#1b130d', '#2c1b10', '#4a3020', '#6b4a2b', '#a87a3d', '#d8b46a', '#0d0d0d', '#3a2a1e'];
  const BOOTS = ['#111111', '#f2f2f2', '#ff4d1a', '#18c0ff', '#ffd400', '#c4ff2e', '#ff2e8a', '#2a2a2a', '#e8e8e8', '#6a2cff'];
  const STRIPES = /^(Juventus|Barcelona|Inter|Inter Milan|Atlético Madrid|Newcastle|Newcastle United|Athletic Club|Brentford|Porto|FC Porto|Sunderland|PSV|Botafogo|Atalanta)$/;
  function dress(A, d) {
    // d: {name,no,t,role,kit:{col,sec,dk,gk,gkd,name,kit}, ref, med}
    const L = d.lk, sig = [d.name, d.no, d.kit.col, d.kit.sec, d.kit.dk, d.role, d.mode, d.skin, L ? [L.hair, L.boot, L.ht, L.bu, L.ft].join() : ''].join('|'); if (A.sig == sig) return; A.sig = sig;
    const h = hashS(d.name || 'x'), gk = d.role == 'GK';
    const skin = d.skin || SKINS[h % SKINS.length], hair = L ? L.hair : HAIR[(h >>> 4) % HAIR.length], boot = L ? L.boot : BOOTS[(h >>> 8) % BOOTS.length];
    const shirt = gk ? d.kit.gk : d.kit.col, trim = gk ? d.kit.gkd : (d.kit.dk || d.kit.sec);
    const shorts = gk ? d.kit.gkd : (d.ref ? '#111111' : (d.kit.shorts || (Math.abs(lum(d.kit.sec) - lum(d.kit.col)) > 40 ? d.kit.sec : d.kit.dk))), socks = gk ? d.kit.gk : (d.ref ? '#111111' : d.kit.col);
    const design = d.ref || gk ? 0 : (d.kit.kit == 'Home' && STRIPES.test(d.kit.name || '')) ? 2 : (h >>> 12) % 5 == 0 ? 1 : 0;
    const printCol = lum(shirt) > 150 ? '#141414' : '#ffffff';
    const tex = d.no != null ? printTexture(d.name, d.no) : null;
    for (const m of A.mats) {
      const u = m.userData.u, c = u.cols.value;
      c[0].set(skin); c[1].set(shirt); c[2].set(shorts); c[3].set(socks); c[4].set(boot); c[5].set(trim); c[6].set(gk ? '#f2f2f2' : skin); c[7].set(hair); c[8].set(gk ? shirt : skin);
      for (const k of c) k.convertSRGBToLinear();
      if (u.printMap.value && u.printMap.value !== tex && u.printMap.value !== vestTex && u.printMap.value !== blankTex) u.printMap.value.dispose(); A.vest = 0; u.printMap.value = tex || blankTex; u.printCol.value.set(printCol).convertSRGBToLinear(); u.design.value = design; u.sec.value.set(d.kit.sec).convertSRGBToLinear();
    }
    // body build: height, shoulder width, thigh muscle and chest from the player's name (stable per player)
    const ht = L ? L.ht / 100 : gk ? 1.88 + ((h >>> 3) % 9) * .01 : 1.70 + ((h >>> 3) % 19) * .01, sc = ht / 1.81; A.scale = sc; A.model.scale.setScalar(sc);
    const B = A.bones, mus = L ? (L.bu == 'slim' ? .9 : L.bu == 'strong' ? 1.1 : 1) : .94 + ((h >>> 16) % 13) * .012, ch = L ? (L.bu == 'slim' ? .9 : L.bu == 'strong' ? 1.12 : 1) : .95 + ((h >>> 20) % 11) * .012;
    for (const s of ['Left', 'Right']) { if (B[s + 'UpLeg']) B[s + 'UpLeg'].scale.set(mus, 1, mus); if (B[s + 'Leg']) B[s + 'Leg'].scale.set(1 / mus, 1, 1 / mus) }
    if (B.Spine1) B.Spine1.scale.set(ch, 1, ch); if (B.Neck) B.Neck.scale.set(1 / ch, 1, 1 / ch);
    A.foot = L ? (L.ft == 'L' ? 'Left' : 'Right') : (h >>> 24) % 4 == 0 ? 'Left' : 'Right'; A.style = ((h >>> 5) % 3) / 2; // running style: arm carriage
  }
  const blankTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); blankTex.needsUpdate = true;
  function lum(h) { const c = new THREE.Color(h); return (c.r * .3 + c.g * .59 + c.b * .11) * 255 }

  /* ================= Animation ================= */
  // Locomotion is a speed-driven blend of idle / walk / run with phase-synchronised walk and run cycles,
  // so feet keep their rhythm through the blend. Stride length grows with speed (procedural thigh/knee amplification),
  // and cadence is derived from speed / stride so feet do not skate. Football actions are procedural layers on top.
  const WALK_L = 1.31, RUN_L = 2.38; // metres covered per animation cycle (measured from the clips)
  function animate(A, d, dt, S0) {
    const B = A.bones;
    // ---- motion estimate (works for live play, replays and online play)
    const nx = d.x - S0.PW / 2, nz = d.y - S0.PH / 2;
    if (A.fresh) { A.x = nx; A.z = nz; A.vx = A.vz = 0; A.yaw = Math.atan2(Math.cos(d.f), Math.sin(d.f)); A.fresh = false }
    const ivx = (nx - A.x) / Math.max(dt, 1e-3), ivz = (nz - A.z) / Math.max(dt, 1e-3), tele = Math.hypot(nx - A.x, nz - A.z) > 3;
    const kv = tele ? 1 : Math.min(1, dt * 10); A.vx = tele ? 0 : lerp(A.vx, ivx, kv); A.vz = tele ? 0 : lerp(A.vz, ivz, kv);
    const prevSpd = A.spd; A.spd = Math.hypot(A.vx, A.vz); const acc = (A.spd - prevSpd) / Math.max(dt, 1e-3);
    A.x = nx; A.z = nz;
    // ---- body orientation turns through the hips with a limited turn rate (momentum)
    const tyaw = d.yawOv != null ? Math.atan2(Math.cos(d.yawOv), Math.sin(d.yawOv)) : Math.atan2(Math.cos(d.f), Math.sin(d.f)), da = angD(A.yaw, tyaw), rate = (A.spd > 5 ? 5 : 9) * dt;
    const step = tele ? da : clamp(da, -rate, rate); A.yaw += step; A.yawV = lerp(A.yawV, step / Math.max(dt, 1e-3), Math.min(1, dt * 8));
    // backpedal / strafe: compare velocity to facing
    const fx = Math.sin(A.yaw), fz = Math.cos(A.yaw), fwd = (A.vx * fx + A.vz * fz), side = (A.vx * fz - A.vz * fx);
    const back = A.spd > .6 && fwd < -.4 * A.spd;
    // ---- locomotion blend
    const s = A.spd, wIdle = clamp(1 - s / 1.1, 0, 1), wRun = clamp((s - 2.2) / 1.8, 0, 1), wWalk = clamp(1 - wIdle - wRun, 0, 1);
    const amp = 1 + clamp((s - 3.4) / 4.8, 0, 1) * .5, L = lerp(WALK_L, RUN_L * amp, wRun / Math.max(.001, wRun + wWalk));
    A.ph = (A.ph + (s > .2 ? s / L : 0) * dt * (back ? -1 : 1)) % 1; if (A.ph < 0) A.ph += 1;
    const a = A.act; const special = d.special;
    const wShake = A.shake > 0 ? Math.min(1, A.shake) * (1 - Math.min(1, s / 1.5)) : 0; A.shake = Math.max(0, A.shake - dt);
    const wAgree = d.agree ? 1 : 0;
    const k0 = 1 - Math.max(wShake, wAgree);
    a.idle.setEffectiveWeight(wIdle * k0); a.walk.setEffectiveWeight(wWalk * k0); a.run.setEffectiveWeight(wRun * k0);
    if (a.headShake) a.headShake.setEffectiveWeight(wShake); if (a.agree) a.agree.setEffectiveWeight(wAgree);
    a.walk.time = A.ph * a.walk.getClip().duration; a.run.time = A.ph * a.run.getClip().duration;
    a.walk.timeScale = a.run.timeScale = 0;
    A.mixer.update(dt);
    // ---- procedural layers
    const rr = (key, ang) => { const [side2, k2] = key.includes('.') ? key.split('.') : [null, key]; rot(B[side2], k2, ang) };
    // stride amplification at sprint speed (longer steps instead of faster feet)
    if (wRun > 0 && amp > 1) for (const sd of ['Left', 'Right']) { const t = B[sd + 'UpLeg'], kn = B[sd + 'Leg']; if (t) { t.quaternion.slerp(tq.identity(), 0); } const ph = (A.ph + (sd == 'Left' ? 0 : .5)) % 1, sw = Math.sin(ph * Math.PI * 2); rot(t, sd + 'Thigh', sw * .32 * (amp - 1) * wRun); rot(kn, sd + 'Knee', Math.max(0, -sw) * .5 * (amp - 1) * wRun) }
    // lean: forward with speed and acceleration, back when braking, into turns
    const tl = clamp(s * .022 + clamp(acc, -8, 8) * .02, -.18, .32) * (back ? -.6 : 1); A.lean = lerp(A.lean, tl, Math.min(1, dt * 6));
    const tr = clamp(-A.yawV * s * .018 - side * .02, -.35, .35); A.roll = lerp(A.roll, tr, Math.min(1, dt * 6));
    rot(B.Spine, 'SpineFwd', A.lean * .6); rot(B.Spine1, 'SpineFwd', A.lean * .4); rot(B.Spine, 'SpineSide', A.roll * .5);
    // arm carriage: sprinters pump harder, some players carry arms wider
    if (wRun > 0) for (const sd of ['Left', 'Right']) rot(B[sd + 'Arm'], sd + 'ArmUp', -.12 * A.style * wRun);
    // head tracks the ball (procedural look-at, limited range)
    if (d.look && B.Head) { const bx = d.look[0] - S0.PW / 2 - A.x, bz = d.look[1] - S0.PH / 2 - A.z, want = clamp(angD(A.yaw, Math.atan2(bx, bz)), -1.1, 1.1); A.look = lerp(A.look || 0, want, Math.min(1, dt * 5)); rot(B.Head, 'HeadYaw', A.look * .7); rot(B.Neck, 'HeadYaw', A.look * .3) }
    // keeper set position
    const crouch = d.role == 'GK' && d.near && !special ? 1 : d.ready ? .6 : 0; A.crouch = lerp(A.crouch, crouch * (1 - wRun), Math.min(1, dt * 5));
    if (A.crouch > .01) { const c = A.crouch; for (const sd of ['Left', 'Right']) { rot(B[sd + 'UpLeg'], sd + 'Thigh', .55 * c); rot(B[sd + 'Leg'], sd + 'Knee', .95 * c); rot(B[sd + 'Arm'], sd + 'ArmUp', -.55 * c); rot(B[sd + 'Arm'], sd + 'ArmFwd', .45 * c); rot(B[sd + 'ForeArm'], sd + 'Elbow', .5 * c) } rot(B.Spine, 'SpineFwd', .35 * c) }
    let yOff = -A.crouch * .16 * A.scale, tilt = 0, rollB = 0, fwdShift = 0, spin = 0;
    // kicks: backswing → contact (≈0.1 s, when the visual ball leaves the foot) → follow-through → recovery
    if (d.kN != null && d.kN !== A.kN) { if (A.kN >= 0 || !A.fresh2) A.k = { t: 0, pow: d.kPow, loft: d.kLoft, foot: A.foot }; A.kN = d.kN; A.fresh2 = 1 }
    if (A.k) {
      const K = A.k; K.t += dt; const t = K.t, P = .55 + .45 * K.pow, f = K.foot, o = f == 'Left' ? 'Right' : 'Left';
      const th = t < .1 ? lerp(-.65 * P, .25, sm(t / .1)) : t < .26 ? lerp(.25, 1.05 * P + K.loft * .3, sm((t - .1) / .16)) : lerp(1.05 * P + K.loft * .3, 0, sm(clamp((t - .26) / .34, 0, 1)));
      const kn = t < .1 ? lerp(1.25 * P, .1, sm(t / .1)) : t < .3 ? lerp(.1, .45, (t - .1) / .2) : lerp(.45, 0, sm(clamp((t - .3) / .3, 0, 1)));
      rot(B[f + 'UpLeg'], f + 'Thigh', th); rot(B[f + 'Leg'], f + 'Knee', kn); rot(B[o + 'UpLeg'], o + 'Thigh', .25 * P * (1 - sm(clamp(t / .6, 0, 1)))); rot(B[o + 'Leg'], o + 'Knee', .3 * P * (1 - sm(clamp(t / .6, 0, 1))));
      const w = Math.sin(clamp(t / .6, 0, 1) * Math.PI);
      rot(B[o + 'Arm'], o + 'ArmUp', .7 * w * P); rot(B[o + 'Arm'], o + 'ArmFwd', .5 * w); rot(B[f + 'Arm'], f + 'ArmFwd', -.5 * w * P);
      rot(B.Spine, 'SpineTwist', (f == 'Right' ? -1 : 1) * .35 * w * P); rot(B.Spine, 'SpineFwd', (K.loft > .5 ? -.15 : .12) * w);
      if (t > .65) A.k = null;
    }
    // standing tackle: leg extended into the ball
    if (d.tN != null && d.tN !== A.tN) { if (A.tNi) A.tk = { t: 0 }; A.tN = d.tN; A.tNi = 1 }
    if (A.tk) { const t = A.tk.t += dt, w = Math.sin(clamp(t / .45, 0, 1) * Math.PI), f = A.foot; rot(B[f + 'UpLeg'], f + 'Thigh', .9 * w); rot(B[f + 'UpLeg'], f + 'ThighOut', .25 * w); rot(B.Spine, 'SpineFwd', .2 * w); if (t > .45) A.tk = null }
    // headers: jump, arms up for balance, neck snaps through the ball
    if (d.hN != null && d.hN !== A.hN) { if (A.hNi) A.hd = { t: 0 }; A.hN = d.hN; A.hNi = 1 }
    if (A.hd) { const t = A.hd.t += dt, j = Math.sin(clamp(t / .55, 0, 1) * Math.PI); yOff += .42 * j; rot(B.Neck, 'HeadNod', t < .22 ? -.4 * (t / .22) : lerp(-.4, .5, clamp((t - .22) / .12, 0, 1)) * (1 - clamp((t - .4) / .2, 0, 1))); for (const sd of ['Left', 'Right']) { rot(B[sd + 'Arm'], sd + 'ArmUp', .9 * j); rot(B[sd + 'Leg'], sd + 'Knee', .7 * j) } if (t > .6) A.hd = null }
    // slide tackle: body goes back, lead leg extends along the ground
    A.sl = lerp(A.sl, d.slide ? 1 : 0, Math.min(1, dt * (d.slide ? 10 : 4)));
    // slide tackle (like the reference photos): down on one hip, lead leg straight along the grass into the ball,
    // the other leg tucked underneath, the near hand planted behind for balance, upper body leaning back but upright
    if (A.sl > .01) { const w = A.sl, f = A.foot, o = f == 'Left' ? 'Right' : 'Left', sideSg = o == 'Left' ? 1 : -1;
      yOff -= .74 * A.scale * w; fwdShift -= .35 * w; tilt -= .28 * w; rollB += -sideSg * .32 * w;
      rot(B[f + 'UpLeg'], f + 'Thigh', 1.5 * w); rot(B[f + 'Leg'], f + 'Knee', .05 * w);
      rot(B[o + 'UpLeg'], o + 'Thigh', .85 * w); rot(B[o + 'UpLeg'], o + 'ThighOut', .45 * w); rot(B[o + 'Leg'], o + 'Knee', 2.1 * w);
      rot(B.Spine, 'SpineFwd', -.18 * w); rot(B.Spine1, 'SpineFwd', .1 * w); rot(B.Spine, 'SpineSide', sideSg * .2 * w);
      rot(B[o + 'Arm'], o + 'ArmUp', .25 * w); rot(B[o + 'Arm'], o + 'ArmFwd', -.75 * w); rot(B[o + 'ForeArm'], o + 'Elbow', .1 * w);
      rot(B[f + 'Arm'], f + 'ArmUp', 1.05 * w); rot(B[f + 'Arm'], f + 'ArmFwd', .35 * w); rot(B[f + 'ForeArm'], f + 'Elbow', .5 * w);
      rot(B.Neck, 'HeadNod', .25 * w) }
    // goalkeeper dive (side from the simulation), catch, recovery
    const dv = d.dive ? (d.dive > 0 ? 1 : -1) : 0; A.dive = lerp(A.dive, dv, Math.min(1, dt * (dv ? 11 : 3)));
    // goalkeeper dive (like the reference photos): high balls = launched and nearly flat, leading hand stretched to the ball;
    // low balls = down on the side, both hands forward; a catch = ball hugged to the chest on landing; top leg bent up
    if (Math.abs(A.dive) > .01) { const w = Math.abs(A.dive), sg = Math.sign(A.dive), H = d.diveH ?? .8, ft = d.diveT || 0, high = H > 1.15, low = H < .45;
      const Ls = sg > 0 ? 'Left' : 'Right', Ts = sg > 0 ? 'Right' : 'Left', air = d.downG ? 0 : Math.sin(Math.min(1, ft / .6) * Math.PI);
      rollB += -sg * (high ? 1.32 : low ? 1.5 : 1.42) * w;
      yOff += (d.downG ? .06 : high ? .35 + .55 * air : low ? .08 + .06 * air : .2 + .3 * air) * w;
      rot(B[Ts + 'UpLeg'], Ts + 'Thigh', (high ? .55 : .7) * w); rot(B[Ts + 'Leg'], Ts + 'Knee', (high ? 1.1 : .9) * w); rot(B[Ls + 'UpLeg'], Ls + 'Thigh', .12 * w); rot(B[Ls + 'Leg'], Ls + 'Knee', .2 * w);
      if (d.caught && ft > .35) { for (const sd of ['Left', 'Right']) { rot(B[sd + 'Arm'], sd + 'ArmFwd', 1.25 * w); rot(B[sd + 'ForeArm'], sd + 'Elbow', 1.35 * w) } rot(B.Spine, 'SpineFwd', .3 * w); rot(B.Neck, 'HeadNod', .25 * w) }
      else if (low) { for (const sd of ['Left', 'Right']) { rot(B[sd + 'Arm'], sd + 'ArmFwd', 1.15 * w); rot(B[sd + 'Arm'], sd + 'ArmUp', (sd == Ls ? 1.2 : .7) * w); rot(B[sd + 'ForeArm'], sd + 'Elbow', .35 * w) } rot(B.Neck, 'HeadNod', .15 * w) }
      else { rot(B[Ls + 'Arm'], Ls + 'ArmUp', 2.75 * w); rot(B[Ts + 'Arm'], Ts + 'ArmUp', (high ? 2.3 : 1.9) * w); rot(B[Ts + 'Arm'], Ts + 'ArmFwd', .35 * w); rot(B[Ts + 'ForeArm'], Ts + 'Elbow', .45 * w); rot(B.Neck, 'HeadNod', -.2 * w) }
      rot(B.Spine, 'SpineSide', -sg * .22 * w) }
    A.hold = lerp(A.hold, d.hold ? 1 : 0, Math.min(1, dt * 8));
    // keeper catches (like the reference photo): high balls taken above the head with both hands, chest-high balls cradled,
    // low balls scooped on one knee; then the ball comes into the chest
    if (A.hold > .01) { const w = A.hold, ct = d.catchT ?? 9, cz = d.catchZ || 0, fresh = ct < .9 && !d.dive && d.role == 'GK', k = fresh ? 1 - sm(clamp((ct - .55) / .35, 0, 1)) : 0;
      if (fresh && cz > 1.35) { for (const sd of ['Left', 'Right']) { rot(B[sd + 'Arm'], sd + 'ArmUp', 2.3 * k * w); rot(B[sd + 'Arm'], sd + 'ArmFwd', (.55 * k + 1.1 * (1 - k)) * w); rot(B[sd + 'ForeArm'], sd + 'Elbow', (.8 * k + 1.2 * (1 - k)) * w) } rot(B.Neck, 'HeadNod', -.3 * k * w); yOff += .12 * k * Math.max(0, cz - 1.8) }
      else if (fresh && cz < .4) { for (const sd of ['Left', 'Right']) { rot(B[sd + 'Arm'], sd + 'ArmFwd', (.8 * k + 1.1 * (1 - k)) * w); rot(B[sd + 'ForeArm'], sd + 'Elbow', (.5 * k + 1.2 * (1 - k)) * w) } const L2 = A.foot == 'Left' ? 'Right' : 'Left', R2 = A.foot; rot(B[L2 + 'UpLeg'], L2 + 'Thigh', -.15 * k * w); rot(B[L2 + 'Leg'], L2 + 'Knee', 1.9 * k * w); rot(B[R2 + 'UpLeg'], R2 + 'Thigh', 1.4 * k * w); rot(B[R2 + 'Leg'], R2 + 'Knee', 1.45 * k * w); rot(B.Spine, 'SpineFwd', .35 * k * w); yOff -= .46 * k * w * A.scale }
      else { for (const sd of ['Left', 'Right']) { rot(B[sd + 'Arm'], sd + 'ArmFwd', 1.1 * w); rot(B[sd + 'ForeArm'], sd + 'Elbow', 1.25 * w) } if (fresh) rot(B.Spine, 'SpineFwd', .25 * k * w) } }
    // nutmegged: legs caught wide apart as the ball goes through, knees bent, head dropping to watch it, arms out
    if (d.nut != null) { const w = Math.sin(clamp(d.nut / 1.05, 0, 1) * Math.PI); for (const sd of ['Left', 'Right']) { rot(B[sd + 'UpLeg'], sd + 'ThighOut', .42 * w); rot(B[sd + 'Leg'], sd + 'Knee', .35 * w); rot(B[sd + 'Arm'], sd + 'ArmUp', .45 * w) } rot(B.Spine, 'SpineFwd', .25 * w); rot(B.Neck, 'HeadNod', .5 * w); yOff -= .06 * w }
    // fouled / injured / getting up
    A.down = lerp(A.down, d.down ? 1 : 0, Math.min(1, dt * (d.down ? 6 : 2.2)));
    if (A.down > .01) { const w = A.down, onBack = d.yawOv != null; tilt -= (onBack ? -1.45 : 1.45) * w; yOff += .02 * w; fwdShift += (onBack ? .2 : -.2) * w; for (const sd of ['Left', 'Right']) { rot(B[sd + 'Leg'], sd + 'Knee', .6 * w); rot(B[sd + 'Arm'], sd + 'ArmUp', .4 * w) } if (d.pain) rot(B[A.foot + 'UpLeg'], A.foot + 'Thigh', .9 * w * (.6 + .4 * Math.sin(performance.now() / 300))) }
    if (d.lift) yOff += d.lift;
    if (d.yawOv != null && d.down) fwdShift += .85; // lie centred on the stretcher, not from the feet
    if (d.carryArms) for (const sd of ['Left', 'Right']) { rot(B[sd + 'Arm'], sd + 'ArmFwd', .55); rot(B[sd + 'ForeArm'], sd + 'Elbow', .35); rot(B.Spine, 'SpineFwd', .06) }
    // falls (like the reference photos): tripped players pitch forward with arms out, then land on the side with a leg up;
    // fouled/injured players curl up holding the knee or shin; beaten defenders slip onto their side; then they get back up
    A.fall = lerp(A.fall || 0, d.fallK ? 1 : 0, Math.min(1, dt * (d.fallK ? 10 : 4)));
    if (A.fall > .01 && (d.fallK || A.fallK)) { if (d.fallK) A.fallK = d.fallK; const k = A.fallK, ft = d.fallT || 0, up = d.fallK ? clamp(1 - (d.guLeft - .05) / .45, 0, 1) : 1, w = A.fall * (1 - .85 * up), f = A.foot, o = f == 'Left' ? 'Right' : 'Left', sideSg = (hashF(A) > .5 ? 1 : -1);
      const goingDown = clamp(ft / .35, 0, 1), lying = sm(clamp((ft - .25) / .3, 0, 1));
      if (k == 'trip' || k == 'slip') {
        // in the air: chest forward (trip) or sideways (slip), arms reaching out to break the fall
        tilt += (k == 'trip' ? 1.15 : .45) * goingDown * (1 - lying) * w; rollB += sideSg * (k == 'trip' ? .4 : .9) * goingDown * (1 - lying) * w;
        for (const sd of ['Left', 'Right']) { rot(B[sd + 'Arm'], sd + 'ArmFwd', 1.2 * goingDown * (1 - lying) * w); rot(B[sd + 'Arm'], sd + 'ArmUp', .7 * (1 - lying) * w) }
        rot(B[o + 'UpLeg'], o + 'Thigh', -.45 * goingDown * (1 - lying) * w); rot(B[o + 'Leg'], o + 'Knee', .9 * (1 - lying) * w);
        // on the grass: lying on the side, top leg up in the air, an arm on the ground
        rollB += sideSg * 1.45 * lying * w; tilt += .25 * lying * w; yOff += .05 * lying * w;
        const T2 = sideSg > 0 ? 'Right' : 'Left', B2 = sideSg > 0 ? 'Left' : 'Right';
        rot(B[T2 + 'UpLeg'], T2 + 'Thigh', 1.05 * lying * w); rot(B[T2 + 'Leg'], T2 + 'Knee', .7 * lying * w); rot(B[B2 + 'UpLeg'], B2 + 'Thigh', .5 * lying * w); rot(B[B2 + 'Leg'], B2 + 'Knee', 1.2 * lying * w);
        rot(B[B2 + 'Arm'], B2 + 'ArmUp', 1.6 * lying * w); rot(B[T2 + 'Arm'], T2 + 'ArmFwd', .8 * lying * w); rot(B[T2 + 'ForeArm'], T2 + 'Elbow', .6 * lying * w);
      } else { // hurt: curled on the side, knees pulled up, both hands on the leg, rocking
        const rk = Math.sin(performance.now() / 260) * .08;
        tilt += .9 * goingDown * (1 - lying) * w; rollB += sideSg * (1.45 * lying + rk * lying) * w; yOff += .05 * lying * w;
        for (const sd of ['Left', 'Right']) { rot(B[sd + 'UpLeg'], sd + 'Thigh', (sd == f ? 1.45 : 1.1) * lying * w); rot(B[sd + 'Leg'], sd + 'Knee', (sd == f ? 2.0 : 1.5) * lying * w); rot(B[sd + 'Arm'], sd + 'ArmFwd', 1.2 * lying * w); rot(B[sd + 'Arm'], sd + 'ArmUp', -.1 * lying * w); rot(B[sd + 'ForeArm'], sd + 'Elbow', 1.0 * lying * w) }
        rot(B.Spine, 'SpineFwd', .45 * lying * w); rot(B.Neck, 'HeadNod', .45 * lying * w);
      }
    } else if (A.fall <= .01) A.fallK = null;
    // celebrations
    const cel = d.cel; A.cel = lerp(A.cel, cel ? 1 : 0, Math.min(1, dt * 5));
    if (A.cel > .01 && cel) {
      const w = A.cel, t = performance.now() / 1000;
      if (cel == 'arms' || cel == 'mate') { for (const sd of ['Left', 'Right']) rot(B[sd + 'Arm'], sd + 'ArmUp', (cel == 'mate' ? 1.3 : 1.9 + .25 * Math.sin(t * 8 + (sd == 'Left' ? 0 : 1.6))) * w) }
      else if (cel == 'sky') { for (const sd of ['Left', 'Right']) { rot(B[sd + 'Arm'], sd + 'ArmUp', 2.5 * w); rot(B[sd + 'Arm'], sd + 'ArmFwd', .3 * w) } rot(B.Neck, 'HeadNod', -.45 * w) }
      else if (cel == 'wide') { for (const sd of ['Left', 'Right']) rot(B[sd + 'Arm'], sd + 'ArmUp', 1.45 * w) }
      else if (cel == 'jump') { yOff += Math.max(0, Math.sin(t * 5)) * .5 * w; for (const sd of ['Left', 'Right']) { rot(B[sd + 'Arm'], sd + 'ArmUp', .2 * w); rot(B[sd + 'Arm'], sd + 'ArmFwd', -.35 * w) } }
      else if (cel == 'knee') { for (const sd of ['Left', 'Right']) { rot(B[sd + 'UpLeg'], sd + 'Thigh', -.1 * w); rot(B[sd + 'Leg'], sd + 'Knee', 1.95 * w); rot(B[sd + 'Arm'], sd + 'ArmFwd', -.55 * w); rot(B[sd + 'Arm'], sd + 'ArmUp', .25 * w); rot(B[sd + 'ForeArm'], sd + 'Elbow', .35 * w) } rot(B.Spine, 'SpineFwd', -.32 * w); rot(B.Spine1, 'SpineFwd', -.15 * w); rot(B.Neck, 'HeadNod', -.45 * w); yOff -= .5 * w * A.scale }
      else if (cel == 'belly') { tilt += 1.35 * w; yOff += .05 * w; for (const sd of ['Left', 'Right']) rot(B[sd + 'Arm'], sd + 'ArmUp', 2.6 * w) }
      else if (cel == 'fold') { for (const sd of ['Left', 'Right']) { rot(B[sd + 'Arm'], sd + 'ArmFwd', 1.15 * w); rot(B[sd + 'ForeArm'], sd + 'Elbow', 2.0 * w) } }
      else if (cel == 'spin') { const ct = d.celT || 0; if (ct < 1.6) { for (const sd of ['Left', 'Right']) rot(B[sd + 'Arm'], sd + 'ArmUp', 1.4 * w) } else if (ct < 2.4) { const u = (ct - 1.6) / .8, j = Math.sin(u * Math.PI); yOff += j * .75 * w; spin = u * Math.PI * 2 * w; for (const sd of ['Left', 'Right']) { rot(B[sd + 'Arm'], sd + 'ArmUp', (1.4 + 1.1 * j) * w); rot(B[sd + 'ForeArm'], sd + 'Elbow', 1.5 * j * w); rot(B[sd + 'UpLeg'], sd + 'Thigh', .45 * j * w); rot(B[sd + 'Leg'], sd + 'Knee', .9 * j * w) } } else { for (const sd of ['Left', 'Right']) { rot(B[sd + 'Arm'], sd + 'ArmUp', .5 * w); rot(B[sd + 'Arm'], sd + 'ArmFwd', -.5 * w) } rot(B.Spine, 'SpineFwd', -.15 * w); for (const sd of ['Left', 'Right']) rot(B[sd + 'UpLeg'], sd + 'ThighOut', .18 * w) } }
      else if (cel == 'jude') { for (const sd of ['Left', 'Right']) { rot(B[sd + 'Arm'], sd + 'ArmUp', 1.35 * w); rot(B[sd + 'UpLeg'], sd + 'ThighOut', .16 * w) } rot(B.Spine, 'SpineFwd', -.2 * w); rot(B.Neck, 'HeadNod', -.25 * w) }
      else if (cel == 'kane') { for (const sd of ['Left', 'Right']) { rot(B[sd + 'Arm'], sd + 'ArmUp', 1.1 * w); rot(B[sd + 'Arm'], sd + 'ArmFwd', .6 * w) } rot(B.Spine, 'SpineFwd', -.12 * w) }
      else if (cel == 'ear') { rot(B.RightArm, 'RightArmUp', 2.3 * w); rot(B.RightForeArm, 'RightElbow', 2.1 * w); rot(B.LeftArm, 'LeftArmUp', 1.1 * w); rot(B.Head, 'HeadYaw', -.3 * w) }
      else if (cel == 'shh' || cel == 'flute') { rot(B.RightArm, 'RightArmFwd', 1.0 * w); rot(B.RightForeArm, 'RightElbow', 2.3 * w); if (cel == 'flute') { rot(B.LeftArm, 'LeftArmFwd', 1.1 * w); rot(B.LeftForeArm, 'LeftElbow', 2.0 * w) } }
      else if (cel == 'phone') { rot(B.RightArm, 'RightArmUp', 1.9 * w); rot(B.RightForeArm, 'RightElbow', 2.4 * w) }
      else if (cel == 'dance') { const s2 = Math.sin(t * 7); rollB += s2 * .12 * w; for (const sd of ['Left', 'Right']) { const k = sd == 'Left' ? s2 : -s2; rot(B[sd + 'Arm'], sd + 'ArmUp', (.6 + .5 * k) * w); rot(B[sd + 'ForeArm'], sd + 'Elbow', 1.2 * w); rot(B[sd + 'UpLeg'], sd + 'Thigh', Math.max(0, k) * .5 * w); rot(B[sd + 'Leg'], sd + 'Knee', Math.max(0, k) * .8 * w) } rot(B.Spine, 'SpineSide', s2 * .2 * w) }
      else if (cel == 'rock') { const s2 = Math.sin(t * 4); for (const sd of ['Left', 'Right']) { rot(B[sd + 'Arm'], sd + 'ArmFwd', (.9 + .25 * s2 * (sd == 'Left' ? 1 : -1)) * w); rot(B[sd + 'ForeArm'], sd + 'Elbow', 1.5 * w) } rot(B.Spine, 'SpineTwist', s2 * .25 * w) }
      else if (cel == 'robot') { const s2 = Math.sign(Math.sin(t * 5)); for (const sd of ['Left', 'Right']) { const k = sd == 'Left' ? s2 : -s2; rot(B[sd + 'Arm'], sd + 'ArmFwd', (k > 0 ? 1.5 : .2) * w); rot(B[sd + 'ForeArm'], sd + 'Elbow', (k > 0 ? 0 : 1.5) * w) } }
      else if (cel == 'salute') { rot(B.RightArm, 'RightArmUp', 2.2 * w); rot(B.RightForeArm, 'RightElbow', 2.3 * w); rot(B.Neck, 'HeadNod', -.1 * w) }
      else if (cel == 'bow') { rot(B.Spine, 'SpineFwd', .9 * w); rot(B.Spine1, 'SpineFwd', .3 * w); rot(B.RightArm, 'RightArmFwd', .9 * w); rot(B.RightForeArm, 'RightElbow', 1.6 * w); rot(B.LeftArm, 'LeftArmUp', .7 * w) }
      else if (cel == 'pump') { const s2 = Math.max(0, Math.sin(t * 6)); rot(B.RightArm, 'RightArmFwd', .5 * w); rot(B.RightForeArm, 'RightElbow', (1.2 + 1.0 * s2) * w); rot(B.LeftArm, 'LeftArmUp', .4 * w); rot(B.Spine, 'SpineFwd', .15 * w) }
      else if (cel == 'zen') { for (const sd of ['Left', 'Right']) { rot(B[sd + 'UpLeg'], sd + 'Thigh', 1.5 * w); rot(B[sd + 'UpLeg'], sd + 'ThighOut', .9 * w); rot(B[sd + 'Leg'], sd + 'Knee', 2.2 * w); rot(B[sd + 'Arm'], sd + 'ArmUp', -.2 * w); rot(B[sd + 'Arm'], sd + 'ArmFwd', .45 * w); rot(B[sd + 'ForeArm'], sd + 'Elbow', .6 * w) } yOff -= .72 * w * A.scale }
      else if (cel == 'surf') { rollB += .3 * w; for (const sd of ['Left', 'Right']) { rot(B[sd + 'Arm'], sd + 'ArmUp', 1.4 * w); rot(B[sd + 'UpLeg'], sd + 'ThighOut', .3 * w); rot(B[sd + 'Leg'], sd + 'Knee', .5 * w) } yOff -= .1 * w }
      else if (cel == 'hug') { const bob = Math.max(0, Math.sin(t * 6 + A.ph * 6)) * .12; yOff += bob * w; for (const sd of ['Left', 'Right']) { rot(B[sd + 'Arm'], sd + 'ArmFwd', 1.2 * w); rot(B[sd + 'Arm'], sd + 'ArmUp', .55 * w); rot(B[sd + 'ForeArm'], sd + 'Elbow', 1.05 * w) } rot(B.Spine, 'SpineFwd', .22 * w); rot(B.Neck, 'HeadNod', -.2 * w) }
      else if (cel == 'shirtoff') { rot(B.RightArm, 'RightArmFwd', .45 * w); rot(B.RightForeArm, 'RightElbow', 1.7 * w); rot(B.LeftArm, 'LeftArmUp', .9 * w); rot(B.LeftArm, 'LeftArmFwd', .25 * w); rot(B.Spine, 'SpineFwd', -.15 * w); rot(B.Neck, 'HeadNod', -.3 * w) }
      else if (cel == 'cup') { for (const sd of ['Left', 'Right']) { rot(B[sd + 'Arm'], sd + 'ArmUp', 2.75 * w); rot(B[sd + 'ForeArm'], sd + 'Elbow', .35 * w) } }
    }
    { const v = cel == 'shirtoff' && (d.celT || 0) > .8 ? 1 : 0; if ((A.vest || 0) !== v) { A.vest = v; for (const m of A.mats) { const u = m.userData.u; if (v) { u.keepD = u.design.value; u.keepP = u.printMap.value; u.design.value = 9; u.printMap.value = vestTex } else { u.design.value = u.keepD || 0; u.printMap.value = u.keepP || blankTex } } } }
    // calling for the ball / pointing into space
    A.arm = lerp(A.arm, d.call ? 1 : 0, Math.min(1, dt * 6)); if (A.arm > .01) { rot(B.RightArm, 'RightArmUp', 2.4 * A.arm); rot(B.RightArm, 'RightArmFwd', .4 * A.arm) }
    // referee signals
    if (d.signal) { rot(B.RightArm, 'RightArmUp', 2.6); A.card.visible = d.signal == 'y' || d.signal == 'r'; A.card.material.color.set(d.signal == 'r' ? 0xd4202c : 0xffd400) } else A.card.visible = false;
    // tired: hands on knees when standing
    if (d.tired && s < .4 && !special) { rot(B.Spine, 'SpineFwd', .55); for (const sd of ['Left', 'Right']) { rot(B[sd + 'Arm'], sd + 'ArmFwd', .75); rot(B[sd + 'ForeArm'], sd + 'Elbow', .2) } }
    // ---- root transform: yaw, whole-body tilt (slides, falls, dives), height
    const R0 = A.root; R0.position.set(A.x + Math.sin(A.yaw) * fwdShift, yOff, A.z + Math.cos(A.yaw) * fwdShift);
    R0.rotation.set(0, 0, 0); R0.rotateY(A.yaw + spin); if (tilt) R0.rotateX(-tilt); if (rollB) R0.rotateZ(rollB);
    if (Math.abs(tilt) > .5) R0.position.y += .15 + Math.sin(Math.abs(tilt)) * .12;
    // contact shadow under the feet (softens and shrinks when airborne), plus turf thrown up by slides, dives and big strikes
    const air = Math.max(0, R0.position.y); A.blob.position.set(R0.position.x, .015, R0.position.z); const bs = (tilt < -.5 || Math.abs(rollB) > .6 ? 1.7 : .95) * A.scale / (1 + air * 2); A.blob.scale.set(bs, 1, bs * (tilt < -.5 ? 1.6 : 1)); A.blob.rotation.y = A.yaw; A.blob.material.opacity = .55;
    const fxv = Math.sin(A.yaw), fzv = Math.cos(A.yaw);
    if (d.slide && !A.wasSl) turf(A.x, A.z, 40, 2.2, fxv, fzv); A.wasSl = d.slide;
    if (d.slide && Math.random() < dt * 25) turf(A.x + fxv * .6, A.z + fzv * .6, 4, 1.2, fxv, fzv);
    if (d.dive && !A.wasDv) A.dvT = .45; A.wasDv = !!d.dive; if (A.dvT > 0) { A.dvT -= dt; if (A.dvT <= 0) turf(A.x, A.z, 30, 1.6, 0, 0) }
    if ((d.cel == 'knee' || d.cel == 'belly') && s > 1.5 && Math.random() < dt * 30) turf(A.x, A.z, 5, 1.4, fxv, fzv);
    if (A.k && A.k.t < dt * 1.5 + .1 && A.k.t >= .1 - dt && A.k.pow > .65 && !A.k.dug) { A.k.dug = 1; turf(A.x + fxv * .4, A.z + fzv * .4, 16, 1.3, fxv, fzv) }
  }

  /* ================= Ball ================= */
  const ballTex = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#f7f7f7'; x.fillRect(0, 0, 512, 256); x.fillStyle = '#151515'; for (let i = 0; i < 12; i++) { const px = (i % 6) * 85 + (i > 5 ? 42 : 0), py = i > 5 ? 180 : 70; x.beginPath(); for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 - Math.PI / 2; x.lineTo(px + Math.cos(a) * 22, py + Math.sin(a) * 26) } x.fill() } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t })();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(.11, 24, 16), new THREE.MeshStandardMaterial({ map: ballTex, roughness: .45 })); ball.castShadow = true; scene.add(ball);
  const bHist = []; let kickVis = null, lastBallN = -1;

  /* ================= Contact shadows, turf particles, close-up grass ================= */
  const blobTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(.55, 'rgba(0,0,0,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c) })();
  const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: .55, polygonOffset: true, polygonOffsetFactor: -2 });
  const ballBlob = new THREE.Mesh(blobGeo, blobMat); ballBlob.renderOrder = 1; scene.add(ballBlob);
  const PN = 700, pGeo = new THREE.BufferGeometry(), pPos = new Float32Array(PN * 3), pCol = new Float32Array(PN * 3), pVel = new Float32Array(PN * 3), pLife = new Float32Array(PN);
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const parts = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: .05, vertexColors: true, sizeAttenuation: true })); parts.frustumCulled = false; scene.add(parts); let pNext = 0;
  function turf(x, z, n, power, dirx, dirz) { n = Math.min(n, Qs.parts / 8 | 0); for (let i = 0; i < n; i++) { const k = pNext++ % PN; pPos[k * 3] = x + (Math.random() - .5) * .3; pPos[k * 3 + 1] = .03; pPos[k * 3 + 2] = z + (Math.random() - .5) * .3; const sp = power * (.6 + Math.random()); pVel[k * 3] = (dirx || 0) * sp * .8 + (Math.random() - .5) * sp; pVel[k * 3 + 1] = 1 + Math.random() * 2.2 * power; pVel[k * 3 + 2] = (dirz || 0) * sp * .8 + (Math.random() - .5) * sp; pLife[k] = .6 + Math.random() * .6; const dirt = Math.random() < .3; pCol[k * 3] = dirt ? .35 : .18 + Math.random() * .1; pCol[k * 3 + 1] = dirt ? .27 : .42 + Math.random() * .15; pCol[k * 3 + 2] = dirt ? .16 : .12 } pGeo.attributes.color.needsUpdate = true }
  function stepParts(dt) { let any = false; for (let k = 0; k < PN; k++) { if (pLife[k] <= 0) { if (pPos[k * 3 + 1] > -50) pPos[k * 3 + 1] = -100; continue } any = true; pLife[k] -= dt; pVel[k * 3 + 1] -= 9.8 * dt; pPos[k * 3] += pVel[k * 3] * dt; pPos[k * 3 + 1] = Math.max(.01, pPos[k * 3 + 1] + pVel[k * 3 + 1] * dt); pPos[k * 3 + 2] += pVel[k * 3 + 2] * dt } if (any) pGeo.attributes.position.needsUpdate = true }
  for (let k = 0; k < PN; k++) pPos[k * 3 + 1] = -100;
  // grass blades: a patch of instanced blades that follows the camera's focus, so close shots show real turf
  let blades = null; const bladeU = { time: crowdU.time };
  function makeBlades(n) {
    if (blades) { scene.remove(blades); blades.geometry.dispose(); blades.material.dispose(); blades = null } if (!n) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.006, 0, 0, .006, 0, 0, 0, 1, 0]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
    const m = new THREE.MeshStandardMaterial({ color: 0x4f9a46, roughness: .85, side: THREE.DoubleSide });
    m.onBeforeCompile = sh => { sh.uniforms.uTime = bladeU.time; sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vec4 wp=instanceMatrix*vec4(0.0,0.0,0.0,1.0); float sw=sin(uTime*1.7+wp.x*0.7+wp.z*0.5)*0.025*position.y; transformed.x+=sw; transformed.z+=sw*0.6;') };
    blades = new THREE.InstancedMesh(g, m, n); const m4 = new THREE.Matrix4(), q = new Q(), sc = new V3(), col = new THREE.Color(), R = 9;
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * R, h = .045 + Math.random() * .06; q.setFromAxisAngle(new V3(0, 1, 0), Math.random() * 6.28).multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), (Math.random() - .5) * .5)); sc.set(1 + Math.random(), h, 1); m4.compose(new V3(Math.cos(a) * r, 0, Math.sin(a) * r), q, sc); blades.setMatrixAt(i, m4); col.setHSL(.27 + Math.random() * .05, .45 + Math.random() * .2, .28 + Math.random() * .14); blades.setColorAt(i, col) }
    blades.frustumCulled = false; blades.receiveShadow = true; scene.add(blades);
  }
  makeBlades(Qs.blades);

  /* ================= Overlays in 3D (control rings) ================= */
  const ringGeo = new THREE.RingGeometry(.62, .78, 40); ringGeo.rotateX(-Math.PI / 2);
  const arrowGeo = new THREE.BufferGeometry().setFromPoints([new V3(0, 0, 1.15), new V3(-.2, 0, .86), new V3(.2, 0, .86)]); arrowGeo.setIndex([0, 1, 2]);
  const rings = [];
  function ringFor(i) { while (rings.length <= i) { const g = new THREE.Group(); const m = new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: .9, depthWrite: false, side: THREE.DoubleSide }); g.add(new THREE.Mesh(ringGeo, m), new THREE.Mesh(arrowGeo, m)); g.renderOrder = 2; scene.add(g); rings.push({ g, m }) } return rings[i] }
  const landMk = (() => { const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: .85, depthWrite: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 48).rotateX(-Math.PI / 2), m), dot = new THREE.Mesh(new THREE.CircleGeometry(.14, 20).rotateX(-Math.PI / 2), m), outer = new THREE.Mesh(new THREE.RingGeometry(.97, 1, 48).rotateX(-Math.PI / 2), m);
    g.add(ring, dot, outer); g.userData = { ring, outer, m }; g.renderOrder = 3; g.visible = false; scene.add(g); return g })();
  const passRing = new THREE.Mesh(new THREE.RingGeometry(.55, .62, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .55, depthWrite: false })); scene.add(passRing);

  /* ================= Stretcher ================= */
  const stretcher = (() => { const g = new THREE.Group(), fm = new THREE.MeshStandardMaterial({ color: 0xb8bec6, metalness: .7, roughness: .35 }), bm = new THREE.MeshStandardMaterial({ color: 0xd4202c, roughness: .8 });
    for (const z of [-.28, .28]) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, 2.5, 8), fm); pole.rotation.z = Math.PI / 2; pole.position.set(0, 0, z); pole.castShadow = true; g.add(pole) }
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.95, .03, .56), bm); bed.castShadow = true; bed.receiveShadow = true; g.add(bed);
    const pil = new THREE.Mesh(new THREE.BoxGeometry(.3, .06, .45), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: .9 })); pil.position.set(.8, .04, 0); g.add(pil);
    g.visible = false; scene.add(g); return g })();

  /* ================= Trophy & confetti ================= */
  const trophy = (() => { const pts = [[0, 0], [.16, 0], [.16, .05], [.07, .08], [.05, .2], [.06, .3], [.15, .38], [.2, .55], [.19, .62], [0, .58]].map(p => new THREE.Vector2(p[0], p[1])); const g = new THREE.Group(); const mat = new THREE.MeshStandardMaterial({ color: 0xffd24a, metalness: 1, roughness: .22 }); const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), mat); body.castShadow = true; g.add(body); for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.TorusGeometry(.09, .016, 8, 20, Math.PI * 1.2), mat); h.position.set(s * .19, .45, 0); h.rotation.z = s > 0 ? -Math.PI * .6 : Math.PI * 1.6; g.add(h) } g.visible = false; scene.add(g); return g })();
  const confN = 900, confGeo = new THREE.BufferGeometry(), confPos = new Float32Array(confN * 3), confCol = new Float32Array(confN * 3), confVel = new Float32Array(confN * 3);
  confGeo.setAttribute('position', new THREE.BufferAttribute(confPos, 3)); confGeo.setAttribute('color', new THREE.BufferAttribute(confCol, 3));
  const confetti = new THREE.Points(confGeo, new THREE.PointsMaterial({ size: .16, vertexColors: true })); confetti.visible = false; scene.add(confetti); let confOn = false;

  /* ================= Officials ================= */
  const REFKIT = { col: '#101010', sec: '#ffd23f', dk: '#ffd23f', gk: '#101010', gkd: '#101010', name: 'Referee', kit: 'Home' }, ARKIT = { col: '#101010', sec: '#ffd23f', dk: '#3a3a3a', gk: '#101010', gkd: '#101010', name: 'AR', kit: 'Home' };
  const off = { ref: { x: 0, y: 0, f: 0 }, ar1: { x: 0, y: 0, f: 0 }, ar2: { x: 0, y: 0, f: 0 }, sig: null, sigT: 0, lastMsg: '' };
  function moveTo(o, tx, ty, vmax, dt) { const dx = tx - o.x, dy = ty - o.y, d = Math.hypot(dx, dy); if (d > .05) { const v = Math.min(vmax, d * 1.6) * dt; o.x += dx / d * Math.min(v, d); o.y += dy / d * Math.min(v, d); if (d > .3) o.f = Math.atan2(dy, dx) } }

  /* ================= Camera ================= */
  const cam = { pos: new V3(0, 30, 60), tgt: new V3(), vel: new V3(), fov: 40, mode: 'broad', orbit: 0, init: false };
  function camStep(dt, S0, vb, focusA) {
    const { PW, PH } = S0, G = S0.G, mode = S0.cam, rot = S0.rot;
    if (S0.camOv) { const o = S0.camOv; camera.position.set(...o.pos); camera.lookAt(...o.look); camera.fov = o.fov || 35; camera.updateProjectionMatrix(); return }
    let fx = vb.x, fz = vb.z;
    const bvx = G.b.vx, bvy = G.b.vy, bsp = Math.hypot(bvx, bvy);
    let tx = fx + bvx * .45, tz = fz + bvy * .25, W = 40, P = null, look = null, fovFix = null;
    if (S0.tunnelCam && !S0.replay) { const big2 = S0.MD.n > 4, gap2 = big2 ? 8 : 5, zt = -PH / 2 - gap2, tt = S0.tunnelCam;
      const P2 = new V3(5.5 - tt * .25, 1.9 + tt * .05, -PH / 2 + 7 - tt * .1), L2 = new V3(.4, 1.3, zt + 2.2 + Math.min(tt * .55, 4));
      cam.pos.lerp(P2, cam.tun ? 1 - Math.exp(-dt * 3) : 1); cam.tgt.lerp(L2, cam.tun ? 1 - Math.exp(-dt * 3) : 1); cam.tun = true; camera.position.copy(cam.pos); camera.lookAt(cam.tgt); camera.fov = 44; camera.updateProjectionMatrix(); cam.init = false; return }
    cam.tun = false;
    const focus = S0.focus; // celebration / intro / injury / lift focus
    if (focus) { tx = focus[0] - PW / 2; tz = focus[1] - PH / 2 }
    const gd = Math.min(Math.abs(vb.x + PW / 2), Math.abs(PW / 2 - vb.x));
    const danger = clamp(1 - (gd - 10) / 22, 0, 1);
    const big = S0.MD.n > 4;
    if (S0.celCam && focusA && !S0.replay) {
      const fxA = focusA.root.position.x, fzA = focusA.root.position.z, ct = S0.celT || 0, yw = focusA.yaw;
      const shot = ct < 2.4 ? 0 : ct < 3.5 ? 1 : ct < 4.9 ? 2 : 3; const cut = shot !== cam.shot; cam.shot = shot; cam.cel = (cam.cel || 0) + dt * .12;
      const inB = (px, pz) => Math.abs(px) < S0.PW / 2 + 3 && Math.abs(pz) < S0.PH / 2 + 3;
      let px, pz, py, lx, ly, lz, fv;
      if (shot == 0 || shot == 3) { const r = shot ? 8.5 : 6.2; let a = yw + .55 + Math.sin(cam.cel) * .35 + (shot ? cam.cel * 2 : 0); px = fxA + Math.sin(a) * r; pz = fzA + Math.cos(a) * r; if (!inB(px, pz)) { a += Math.PI; px = fxA + Math.sin(a) * r; pz = fzA + Math.cos(a) * r } py = shot ? 3.2 : 2.3; lx = fxA; ly = 1.05; lz = fzA; fv = shot ? 38 : 34 }
      else if (shot == 1) { // crowd reaction: look past the scorer into the nearest stand
        const dxs = S0.PW / 2 - Math.abs(fxA), dzs = S0.PH / 2 - Math.abs(fzA), toEnd = dxs < dzs, sx = Math.sign(fxA) || 1, sz = Math.sign(fzA) || 1;
        if (toEnd) { px = sx * (S0.PW / 2 - 14); pz = fzA * .6; lx = sx * (S0.PW / 2 + 16); lz = fzA * .5 } else { px = fxA * .9; pz = sz * (S0.PH / 2 - 12); lx = fxA; lz = sz * (S0.PH / 2 + 16) } py = 2.6; ly = 6.5; fv = 30 }
      else { const a = yw + .25; px = fxA + Math.sin(a) * 2.7; pz = fzA + Math.cos(a) * 2.7; if (!inB(px, pz)) { px = fxA - Math.sin(a) * 2.7; pz = fzA - Math.cos(a) * 2.7 } py = 1.62 * focusA.scale; lx = fxA; ly = 1.45 * focusA.scale + Math.min(0, focusA.root.position.y); lz = fzA; fv = 30 }
      // handheld broadcast camera: tiny, smooth wobble
      const hh = performance.now() / 1000, wob = shot == 1 ? .015 : .03; px += Math.sin(hh * 1.3) * wob; py += Math.sin(hh * 1.7 + 1) * wob; lx += Math.sin(hh * .9 + 2) * wob;
      P = new V3(px, py, pz); look = new V3(lx, ly, lz);
      if (cut || !cam.celOn) { cam.pos.copy(P); cam.tgt.copy(look); cam.fov = fv } else { cam.pos.lerp(P, 1 - Math.exp(-dt * 3.5)); cam.tgt.lerp(look, 1 - Math.exp(-dt * 6)); cam.fov = lerp(cam.fov, fv, 1 - Math.exp(-dt * 3)) }
      cam.celOn = true; camera.position.copy(cam.pos); camera.lookAt(cam.tgt); camera.fov = cam.fov; camera.updateProjectionMatrix();
      if (sun.castShadow) { sun.target.position.set(fxA, 0, fzA); sun.position.set(fxA + S0.sunDir[0] * 80, sunH, fzA + S0.sunDir[1] * 80) }
      return;
    }
    cam.celOn = false; cam.shot = -1;
    if (!S0.replay && cam.rpOn) { cam.rpOn = false; cam.init = false }
    if (S0.replay) {
      if (!cam.rpOn) { cam.rpOn = true; cam.rpShot = ((cam.rpShot ?? -1) + 1) % 4; cam.init = false; cam.vel.set(0, 0, 0) }
      const sh = cam.rpShot, bx = vb.x, bz = vb.z, sx = Math.sign(bx) || 1;
      if (sh == 0) { P = new V3(bx * .7, big ? 11 : 7, -PH / 2 - (big ? 16 : 9)); look = new V3(bx, .6, bz); fovFix = 22 } // reverse angle from the opposite stand
      else if (sh == 1) { P = new V3(sx * (PW / 2 + (big ? 11 : 6)), big ? 6.5 : 4.5, bz * .25); look = new V3(bx, .8, bz); fovFix = 30 } // behind the goal
      else if (sh == 2) { P = new V3(bx * .8, big ? 32 : 20, bz + (big ? 20 : 12)); look = new V3(bx, 0, bz); fovFix = 36 } // high tactical
      else { cam.orbit += dt * .16; const r = 15; P = new V3(tx + Math.cos(cam.orbit) * r, 4.2, tz + Math.abs(Math.sin(cam.orbit)) * r * .8 + 4); look = new V3(tx, .9, tz); fovFix = 32 } // pitch-side tracking
    } else if (rot) { // behind the goal, attacking up the screen
      const cx = clamp(tx - (big ? 30 : 16), -PW / 2 - (big ? 12 : 6), PW / 2 - 10); P = new V3(cx, big ? 15 : 9, tz * .55); look = new V3(cx + (big ? 26 : 14), 0, tz * .8); W = big ? 46 : 28;
    } else if (mode == 'high') { P = new V3(tx * .6, big ? 70 : 34, tz * .4 + (big ? 22 : 10)); look = new V3(tx * .75, 0, tz * .6); W = big ? 80 : 42 }
    else if (mode == 'wide') { P = new V3(tx * .5, big ? 34 : 18, PH / 2 + (big ? 30 : 14)); look = new V3(tx * .65, 0, tz * .35); W = big ? 92 : 50 }
    else if (mode == 'player' && S0.ctrlP) { const cp = S0.ctrlP; const px = cp.x - PW / 2, pz = cp.y - PH / 2; tx = px * .7 + fx * .3; tz = pz * .7 + fz * .3; P = new V3(tx, 9, tz + 15); look = new V3(tx, .6, tz - 1); W = 20 }
    else if (mode == 'tele') { P = new V3(tx * .85, 16, PH / 2 + 6); look = new V3(tx, 0, tz * .85); W = 26 + bsp * .3 }
    else if (mode != 'dyn') { // main TV camera: fixed on a gantry high in the main stand at the halfway line; it only pans, tilts and zooms
      const gap = big ? 8 : 5, rows = big ? 24 : 12, back = big ? 9 : 4.5;
      P = new V3(0, 1.2 + (back / .8) * .42 + (big ? 7.5 : 4.2), PH / 2 + gap + back);
      // operator framing: lead the play in the direction it is moving, keep the ball a little below the centre of the picture
      const lead = clamp(bvx * .55, -9, 9), ph = G.ph;
      look = new V3(clamp(vb.x + lead, -PW / 2 + 6, PW / 2 - 6), .4, vb.z * .78 + clamp(bvy * .2, -4, 4) - 1.5);
      if (focus) look.set(tx, .6, tz);
      // zoom: about a third of the pitch in open play, wider for long balls, goal kicks and restarts, tighter in the box
      // zoom like a TV operator: push in on a player on the ball, pull out as soon as the ball is played long, tighten near goal
      const own = G.own >= 0, carrier = own ? G.p[G.own] : null, csp = carrier ? Math.hypot(carrier.vx || 0, carrier.vy || 0) : 0, base = big ? 40 : 26;
      if (own && bsp < 11) { cam.dribT = (cam.dribT || 0) + dt } else cam.dribT = 0;
      const push = clamp((cam.dribT - .6) / 1.6, 0, 1); // the longer he keeps it, the tighter the shot
      W = base * (1 - .38 * push * (csp > 3.5 ? 1 : .8)); W += clamp(bsp - 12, 0, 22) * (big ? 1.7 : 1.1); W -= danger * (big ? 8 : 5);
      W += (big ? 2.2 : 1.2) * Math.sin(performance.now() / 1000 * .37); // a slight drift, never perfectly still
      if (ph == 'restart' || ph == 'half' || ph == 'intro') W += big ? 14 : 8;
      const under = clamp(1 - (PH / 2 - vb.z) / 18, 0, 1); W += under * (big ? 8 : 4); // ball right below the gantry: open up
      if (focus) W = Math.min(W, 18);
      // tripod head: a spring with a little inertia, like a person panning a heavy broadcast camera
      if (!cam.init) { cam.pos.copy(P); cam.tgt.copy(look); cam.vel.set(0, 0, 0); cam.fov = 30; cam.init = true; cam.bW = W }
      const k = 5.5, c = 2 * Math.sqrt(k) * 1.05; const acc = new V3().subVectors(look, cam.tgt).multiplyScalar(k).addScaledVector(cam.vel, -c);
      cam.vel.addScaledVector(acc, dt); const mx = 26; if (cam.vel.length() > mx) cam.vel.setLength(mx); cam.tgt.addScaledVector(cam.vel, dt);
      cam.pos.lerp(P, 1 - Math.exp(-dt * 4));
      cam.bW = lerp(cam.bW, W, 1 - Math.exp(-dt * (W > cam.bW ? 2.4 : 0.8))); // zoom out quickly, zoom in gently
      camera.position.copy(cam.pos); camera.lookAt(cam.tgt);
      const dist = cam.pos.distanceTo(cam.tgt), hf = 2 * Math.atan(cam.bW / 2 / dist), vf = 2 * Math.atan(Math.tan(hf / 2) / camera.aspect) * 180 / Math.PI;
      cam.fov = clamp(vf, 9, 50); camera.fov = cam.fov; camera.updateProjectionMatrix();
      if (sun.castShadow) { const c2 = cam.tgt, sz = 68 / Qs.shadow, sx = Math.round(c2.x / sz) * sz, szz = Math.round(c2.z / sz) * sz; sun.target.position.set(sx, 0, szz); sun.position.set(sx + S0.sunDir[0] * 80, sunH, szz + S0.sunDir[1] * 80); const sc = sun.shadow.camera, half = clamp(cam.bW * .75, 24, 46); if (sc.right != half) { sc.left = -half; sc.right = half; sc.top = half * .75; sc.bottom = -half * .75; sc.updateProjectionMatrix() } }
      return;
    }
    else { // dynamic
      const dyn = mode == 'dyn';
      W = (big ? 34 : 24) + clamp(bsp - 12, 0, 18) * .9 - (dyn ? danger * 12 : danger * 4); if (dyn) W += clamp(bsp - 8, 0, 20) * .6;
      P = new V3(tx * .82, big ? 22 : 12, PH / 2 + (big ? 4 : 2)); look = new V3(tx, 0, tz * .82 - 1);
    }
    if (focus) W = Math.min(W, 18);
    // critically damped smoothing, no shake
    const kp = cam.init ? 1 - Math.exp(-dt * 2.4) : 1, kt = cam.init ? 1 - Math.exp(-dt * 3.2) : 1; cam.init = true;
    cam.pos.lerp(P, kp); cam.tgt.lerp(look, kt);
    camera.position.copy(cam.pos); camera.lookAt(cam.tgt);
    const dist = cam.pos.distanceTo(cam.tgt), hf = 2 * Math.atan(W / 2 / dist), vf = 2 * Math.atan(Math.tan(hf / 2) / camera.aspect) * 180 / Math.PI;
    const want = fovFix || clamp(vf, 14, 58); cam.fov = lerp(cam.fov, want, 1 - Math.exp(-dt * 2.2)); camera.fov = cam.fov; camera.updateProjectionMatrix();
    // keep the shadow map focused on the action (texel-snapped to avoid shimmering)
    if (sun.castShadow) { const c = cam.tgt, sz = 68 / Qs.shadow, sx = Math.round(c.x / sz) * sz, szz = Math.round(c.z / sz) * sz; sun.target.position.set(sx, 0, szz); sun.position.set(sx + S0.sunDir[0] * 80, sunH, szz + S0.sunDir[1] * 80); const sc = sun.shadow.camera, half = clamp(W * .75, 24, 46); if (sc.right != half) { sc.left = -half; sc.right = half; sc.top = half * .75; sc.bottom = -half * .75; sc.updateProjectionMatrix() } }
  }

  /* ================= Per-frame update ================= */
  const perf = { frames: 0, t0: performance.now(), fps: 0, ms: 0, msAvg: 0 };
  let W0 = 0, H0 = 0;
  function resize(w, h, dpr) { const pr = Math.max(.5, Math.min(dpr || 1, Qs.pr, Math.sqrt((qualityName == 'ultra' ? 4.2e6 : 2.6e6) / Math.max(1, w * h)))); if (w != W0 || h != H0 || renderer.getPixelRatio() != pr) { renderer.setPixelRatio(pr); renderer.setSize(w, h, false); W0 = w; H0 = h; camera.aspect = w / h; camera.updateProjectionMatrix() } }
  function envFor(S0) {
    const sig = [S0.PW, S0.PH, S0.night, S0.wet, S0.teamCols.join(), S0.teamNames.join(), qualityName].join('|');
    if (sig != lastTeamsSig) { lastTeamsSig = sig; buildEnv(S0, S0) }
    const sky = S0.sky || (S0.night ? 'night' : 'day');
    if (isNight !== sky) {
      isNight = sky;
      const P = {
        day:      { bg: 0x9cc8ea, fog: 0xb9d6ee, hs: 0xcfe6ff, hg: 0x30502a, hi: .95, sc: 0xfff1dd, si: 2.7, f: 0,   ex: 1.0,  sh: 90 },
        sunset:   { bg: 0xeaa47e, fog: 0xdba584, hs: 0xffd2ad, hg: 0x4a4430, hi: 1.15, sc: 0xffbb80, si: 3.1, f: .45, ex: 1.18, sh: 38 },
        overcast: { bg: 0xb3bcc6, fog: 0xb8c0ca, hs: 0xe8edf3, hg: 0x445444, hi: 1.6, sc: 0xeef2f7, si: 1.0, f: .3, ex: 1.15, sh: 120 },
        night:    { bg: 0x070b14, fog: 0x070b14, hs: 0x8ea4c8, hg: 0x101810, hi: .55, sc: 0xf2f4ff, si: 2.1, f: .55, ex: 1.15, sh: 90 },
      }[sky] || {};
      scene.background = new THREE.Color(P.bg); scene.fog = new THREE.Fog(P.fog, 160, 520);
      hemi.color.set(P.hs); hemi.groundColor.set(P.hg); hemi.intensity = P.hi; sun.color.set(P.sc); sun.intensity = P.si; sunH = P.sh;
      fill1.intensity = fill2.intensity = P.f; fill1.position.set(-60, 70, -50); fill2.position.set(60, 70, 50);
      sun.shadow.radius = sky == 'overcast' ? 9 : 3; renderer.toneMappingExposure = P.ex;
      for (const l of lampMats) l.m.emissiveIntensity = sky == 'night' ? l.night : sky == 'sunset' ? (l.day + l.night) / 3 : l.day;
    }
  }
  function render(dt) {
    const t0 = performance.now(), S0 = st(); if (!S0 || !S0.G) return;
    const G = S0.G; envFor(S0); crowdU.time.value += dt; crowdU.cheer.value = lerp(crowdU.cheer.value, G.cheer > 0 ? 1 : 0, Math.min(1, dt * 4));
    { const sg = S0.song; crowdU.sing.value = lerp(crowdU.sing.value, sg ? sg.fade : 0, Math.min(1, dt * 3)); if (sg) { crowdU.singT.value = sg.team; crowdU.beat.value = sg.beat } else crowdU.beat.value += dt * 1.8;
      for (const m of band) { const on = sg && sg.team == m.tm && sg.fade > .05, b = on ? sg.beat : crowdU.time.value * .5 + m.ph, hit = Math.max(0, Math.sin(b * Math.PI * 2)), alt = Math.max(0, Math.sin(b * Math.PI * 2 + Math.PI));
        if (m.kind == 'dr') { m.aL.rotation.x = on ? -1.0 - .75 * hit : -.9; m.aR.rotation.x = on ? -1.0 - .75 * alt : -.9; m.g.position.y += 0; m.inst.rotation.z = on ? .05 * Math.sin(b * Math.PI) : 0 }
        else { const raise = on ? 1 : 0; m.aL.rotation.x = -1.45 * raise - .1; m.aR.rotation.x = -1.35 * raise - .1; m.inst.visible = true; m.inst.position.y = on ? 1.0 : .62; m.inst.position.z = on ? .1 : .22; m.inst.rotation.x = on ? -.15 + .08 * Math.sin(b * Math.PI) : .9 }
        m.g.children[0].position.y = .62 + (on ? .025 * Math.abs(Math.sin(b * Math.PI)) : 0) } }
    // ball with contact-frame timing: on a new kick the drawn ball waits at the foot until the leg reaches it, then catches up
    const now = t0 / 1000; bHist.push([now, G.b.x, G.b.y, G.b.z]); while (bHist.length > 40) bHist.shift();
    let lag = 0; if (S0.kickN !== lastBallN) { if (lastBallN >= 0 && !S0.replay) kickVis = { t: 0 }; lastBallN = S0.kickN }
    if (kickVis) { kickVis.t += dt; const t = kickVis.t; lag = t < .1 ? t : .1 * Math.max(0, 1 - (t - .1) / .35); if (t > .45) kickVis = null }
    let bx = G.b.x, by = G.b.y, bz = G.b.z;
    if (lag > 0) { const tt = now - lag; for (let i = bHist.length - 1; i > 0; i--) { if (bHist[i - 1][0] <= tt) { const a = bHist[i - 1], b2 = bHist[i], u = clamp((tt - a[0]) / Math.max(1e-4, b2[0] - a[0]), 0, 1); bx = lerp(a[1], b2[1], u); by = lerp(a[2], b2[2], u); bz = lerp(a[3], b2[3], u); break } } }
    const pbx = ball.position.x, pbz = ball.position.z; ball.position.set(bx - S0.PW / 2, bz + .11, by - S0.PH / 2);
    const mvx = ball.position.x - pbx, mvz = ball.position.z - pbz, md = Math.hypot(mvx, mvz); if (md > 1e-4 && md < 5) ball.rotateOnWorldAxis(new V3(mvz / md, 0, -mvx / md), md / .11);
    ball.visible = !S0.hideBall; ballBlob.position.set(ball.position.x, .014, ball.position.z); const bbs = .32 / (1 + bz * 1.5); ballBlob.scale.set(bbs, 1, bbs);
    stepParts(dt);
    if (blades) { const tg = cam.tgt; blades.position.set(Math.round(tg.x / .5) * .5, 0, Math.round(tg.z / .5) * .5); blades.visible = camera.position.distanceTo(tg) < 13 && camera.fov < 45 }
    if (adMat) { const want = S0.goalFlash ? adTexG : adTexA; if (adMat.map !== want) { adMat.map = want; adMat.emissiveMap = want } want.offset.x = (want.offset.x + dt * (S0.goalFlash ? .12 : .015)) % 1; adMat.emissiveIntensity = S0.goalFlash ? .6 + .4 * Math.abs(Math.sin(now * 6)) : (isNight == 'night' ? .55 : .25) }
    // actors
    const list = S0.actors; let n = 0; const animAll = (perf.frames % Qs.animEvery) == 0;
    let focusA = null, holdA = null; for (const d of list) { const A = actors[n] || makeActor(); n++; if (d.focus) focusA = A; if (S0.ballHeld && d.name == S0.ballHeld) holdA = A; A.root.visible = true; dress(A, d); if (animAll || d.focus) animate(A, d, dt * (Qs.animEvery), S0) }
    for (let i = n; i < actors.length; i++) { actors[i].root.visible = false; actors[i].blob.visible = false; actors[i].fresh = true } for (let i = 0; i < n; i++) actors[i].blob.visible = true;
    // a keeper holding the ball carries it at his chest, also while lying after a diving catch
    if (holdA && holdA.bones.LeftHand && holdA.bones.RightHand) { const v = holdA.bones.LeftHand.getWorldPosition(new V3()).add(holdA.bones.RightHand.getWorldPosition(new V3())).multiplyScalar(.5); v.x += Math.sin(holdA.yaw) * .07; v.z += Math.cos(holdA.yaw) * .07; ball.position.copy(v); ballBlob.position.set(v.x, .014, v.z) }
    // control rings
    let ri = 0; for (const r of S0.rings) { const R = ringFor(ri++); R.g.visible = true; R.g.position.set(r.x - S0.PW / 2, .03, r.y - S0.PH / 2); R.g.rotation.y = Math.atan2(Math.cos(r.f), Math.sin(r.f)); R.m.color.set(r.col) } for (let i = ri; i < rings.length; i++) rings[i].g.visible = false;
    if (S0.land) { const L2 = S0.land, pu = .5 + .5 * Math.sin(now * 8.3), r = .45 + Math.min(1, L2.t / 1.6) * .75; landMk.visible = true; landMk.position.set(L2.x - S0.PW / 2, .035, L2.y - S0.PH / 2); landMk.userData.ring.scale.setScalar(r); landMk.userData.outer.scale.setScalar(r + .35); landMk.userData.m.opacity = .55 + .35 * pu } else landMk.visible = false;
    passRing.visible = !!S0.passTo; if (S0.passTo) passRing.position.set(S0.passTo[0] - S0.PW / 2, .03, S0.passTo[1] - S0.PH / 2);
    if (S0.stretcher) { const sr = S0.stretcher; stretcher.visible = true; stretcher.position.set(sr.x - S0.PW / 2, Math.max(.06, sr.h), sr.y - S0.PH / 2); stretcher.rotation.set(0, -sr.ang, 0) } else stretcher.visible = false;
    // trophy lift
    if (S0.lift) { trophy.visible = true; trophy.position.set(S0.lift.x - S0.PW / 2, S0.lift.h, S0.lift.y - S0.PH / 2); trophy.rotation.y += dt * .3; if (!confOn) { confOn = true; confetti.visible = true; for (let i = 0; i < confN; i++) { confPos[i * 3] = S0.lift.x - S0.PW / 2 + (Math.random() - .5) * 26; confPos[i * 3 + 1] = 6 + Math.random() * 14; confPos[i * 3 + 2] = S0.lift.y - S0.PH / 2 + (Math.random() - .5) * 18; confVel[i * 3 + 1] = -.6 - Math.random(); const c = new THREE.Color(['#ffd23f', '#ffffff', S0.teamCols[0], '#e8b200'][i % 4]); confCol.set([c.r, c.g, c.b], i * 3) } confGeo.attributes.color.needsUpdate = true } for (let i = 0; i < confN; i++) { confPos[i * 3 + 1] += confVel[i * 3 + 1] * dt; confPos[i * 3] += Math.sin(now * 2 + i) * dt * .4; if (confPos[i * 3 + 1] < 0) confPos[i * 3 + 1] = 12 + Math.random() * 6 } confGeo.attributes.position.needsUpdate = true }
    else if (confOn || trophy.visible) { confOn = false; confetti.visible = false; trophy.visible = false }
    stepNets(dt, Object.assign(S0, { b: { x: bx, y: by, z: bz }, bs: Math.min(1, Math.hypot(G.b.vx, G.b.vy) / 8) }));
    camStep(dt, S0, { x: ball.position.x, z: ball.position.z }, focusA);
    renderer.render(scene, camera);
    const ms = performance.now() - t0; perf.frames++; perf.msAvg = perf.msAvg ? perf.msAvg * .95 + ms * .05 : ms;
    if (t0 - perf.t0 > 1000) { perf.fps = perf.frames * 1000 / (t0 - perf.t0); perf.frames = 0; perf.t0 = t0 }
  }
  const pv = new V3();
  function proj(x, y, h, S0) { pv.set(x - S0.PW / 2, h, y - S0.PH / 2).project(camera); return [(pv.x + 1) / 2 * W0, (1 - pv.y) / 2 * H0, pv.z < 1] }
  function setQuality(name) { qualityName = name; Qs = QUAL[name] || QUAL.high; setShadow(Qs.shadow); makeBlades(Qs.blades); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Qs.pr)); lastTeamsSig = ''; for (const A of actors) A.model.traverse(o => { if (o.isSkinnedMesh) o.receiveShadow = Qs.selfShadow }) }
  function dispose() { renderer.dispose() }
  return { render, resize, proj, setQuality, dispose, perf, isLost: () => lost || renderer.getContext().isContextLost(), info: () => renderer.info, actors, camera, scene };
}
