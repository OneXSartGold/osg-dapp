// The two 3D scenes of the Home page: "forge" (blocks joining a chain, with
// the member's own locks written on their blocks) and "year" (2027 in gold
// blocks). Loaded on demand; if it cannot start, the page shows its plain form.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

const rnd = (i) => {
  const x = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};
const cl = (x) => Math.max(0, Math.min(1, x)),
  ez = (x) => {
    x = cl(x);
    return x * x * (3 - 2 * x);
  };
const mod = (a, b) => ((a % b) + b) % b,
  HX = "0123456789ABCDEF";
const CYCLE = 4;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function envMap(renderer) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x3a2f22);
  const panel = (c, i, w, h, p) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide }),
    );
    m.position.set(...p);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  panel(0xfff4de, 9, 6, 2, [0, 6, 1.5]);
  panel(0xffdfae, 5, 2.2, 7, [6, 1.5, 2]);
  panel(0xdfeaff, 4.2, 2.6, 7, [-6, 1, 2]);
  panel(0xffffff, 3, 4.5, 0.5, [1.5, 3.2, 6]);
  panel(0xffd9a0, 1.5, 9, 3, [-1, -0.4, 7]);
  panel(0x4a8cff, 5, 8, 2, [0, 0.5, -6]);
  panel(0xffb84d, 1.6, 8, 4, [0, -5, 1]);
  const g = new THREE.PMREMGenerator(renderer),
    t = g.fromScene(s, 0.02).texture;
  g.dispose();
  return t;
}
function atlas() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  g.font = "700 54px 'JetBrains Mono', monospace";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#fff";
  for (let i = 0; i < 16; i++) g.fillText(HX[i], (i % 4) * 64 + 32, Math.floor(i / 4) * 64 + 34);
  const t = new THREE.CanvasTexture(c);
  t.flipY = false;
  return t;
}
const glyphMat = (map, vert) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { map: { value: map }, t: { value: 0 }, px: { value: 1 }, hot: { value: 0 } },
    vertexShader: vert,
    fragmentShader: `uniform sampler2D map; varying vec3 vC; varying float vA; varying float vG; void main(){ float g=floor(vG); vec2 cell=vec2(mod(g,4.),floor(g/4.)); float a=texture2D(map,(cell+gl_PointCoord)/4.).a; gl_FragColor=vec4(vC*a*vA,1.); }`,
  });
function rain(map, o) {
  const N = o.cols * o.len,
    p = new Float32Array(N * 3),
    q = new Float32Array(N * 4);
  for (let i = 0; i < o.cols; i++)
    for (let j = 0; j < o.len; j++) {
      const k = i * o.len + j,
        z = o.z0 + rnd(i + 7) * (o.z1 - o.z0);
      p[k * 3] = (rnd(i) - 0.5) * o.w * (1 - z * 0.09);
      p[k * 3 + 1] = rnd(i + 31) * 20;
      p[k * 3 + 2] = z;
      q[k * 4] = j;
      q[k * 4 + 1] = 0.9 + rnd(i + 60) * 1.7;
      q[k * 4 + 2] = rnd(k + 5);
      q[k * 4 + 3] = o.len;
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(p, 3));
  g.setAttribute("q", new THREE.BufferAttribute(q, 4));
  const m = glyphMat(
    map,
    `attribute vec4 q; uniform float t; uniform float px; uniform float hot; varying vec3 vC; varying float vA; varying float vG; void main(){ float H=${o.h.toFixed(1)}; float y=mod(position.y - t*q.y + q.x*.27, H) - H*.5 + ${o.y.toFixed(1)}; vec4 mv=modelViewMatrix*vec4(position.x,y,position.z,1.); gl_Position=projectionMatrix*mv; gl_PointSize=px*.3/-mv.z; float k=1.-q.x/q.w; float head=step(q.x,.5); vA=(head*.9+.42*k*k)*smoothstep(13.,5.,-mv.z)*smoothstep(1.6,3.2,-mv.z)*smoothstep(H*.5,H*.3,abs(y-${o.y.toFixed(1)})); vec3 cy=vec3(.12,.55,1.); vec3 go=vec3(1.,.66,.2); vC=mix(mix(mix(cy,go,step(.94,q.z)),go,hot),vec3(.8,.93,1.),head*.8); vG=mod(floor(q.z*97.+t*(3.+q.z*6.)),16.); }`,
  );
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  return pts;
}
function stream(map, N) {
  const g = new THREE.BufferGeometry(),
    p = new Float32Array(N * 3),
    a = new Float32Array(N * 2);
  g.setAttribute("position", new THREE.BufferAttribute(p, 3));
  g.setAttribute("a", new THREE.BufferAttribute(a, 2));
  const m = glyphMat(
      map,
      `attribute vec2 a; uniform float px; varying vec3 vC; varying float vA; varying float vG; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=px*.17/-mv.z; vA=a.x; vG=a.y; vC=mix(vec3(.35,.75,1.),vec3(1.,.8,.4),a.x*.5); }`,
    ),
    pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  pts.go = (target, c, n, t, R = 3.4) => {
    for (let i = 0; i < N; i++) {
      const h = Math.floor(i / 5),
        tr = i % 5,
        s = h + n * 40,
        k = cl((c - rnd(s) * 1.5 - tr * 0.035) / 0.85),
        e = k * k,
        th = rnd(s + 1) * 6.283,
        el = rnd(s + 2) * 1.5 - 0.2,
        sw = (1 - e) * 2.4;
      p[i * 3] = target.x + Math.cos(th + sw) * Math.cos(el) * R * (1 - e);
      p[i * 3 + 1] = target.y + Math.sin(el) * R * (1 - e);
      p[i * 3 + 2] = target.z + Math.sin(th + sw) * Math.cos(el) * R * (1 - e);
      a[i * 2] = k > 0 && k < 1 ? Math.min(1, k * 4) * (1 - tr * 0.19) * 1.2 : 0;
      a[i * 2 + 1] = Math.floor(rnd(s + Math.floor(t * 14) + tr) * 16);
    }
    g.attributes.position.needsUpdate = true;
    g.attributes.a.needsUpdate = true;
  };
  return pts;
}
const GOLD = { color: 0xffb640, metalness: 1, roughness: 0.24, clearcoat: 0.6, clearcoatRoughness: 0.12, envMapIntensity: 1.0 };
function blockPool(K) {
  const L = [];
  for (let i = 0; i < K; i++) {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const tx = new THREE.CanvasTexture(c);
    tx.colorSpace = THREE.SRGBColorSpace;
    tx.anisotropy = 4;
    L.push({ id: null, c, tx, m: new THREE.MeshPhysicalMaterial({ ...GOLD, emissive: 0x58c4ff, emissiveMap: tx, emissiveIntensity: 1.15 }) });
  }
  return (id) => {
    const s = L[mod(id, K)];
    if (s.id !== id) {
      s.id = id;
      const g = s.c.getContext("2d");
      g.fillStyle = "#000";
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = "#fff";
      for (let r = 0; r < 5; r++)
        for (let k = 0; k < 3; k++)
          if (rnd(id * 31 + r * 7 + k) > 0.46)
            for (const x of k === 2 ? [2] : [k, 4 - k]) {
              g.beginPath();
              g.roundRect(25 + x * 16, 25 + r * 16, 13, 13, 3);
              g.fill();
            }
      g.strokeStyle = "#8a8a8a";
      g.lineWidth = 1.5;
      g.beginPath();
      g.roundRect(15, 15, 98, 98, 9);
      g.stroke();
      s.tx.needsUpdate = true;
    }
    return s.m;
  };
}
function flash() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d"),
    q = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  q.addColorStop(0, "rgba(255,255,255,1)");
  q.addColorStop(0.25, "rgba(255,214,130,.55)");
  q.addColorStop(1, "rgba(255,170,60,0)");
  g.fillStyle = q;
  g.fillRect(0, 0, 128, 128);
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }),
  );
  return s;
}
function coinMesh() {
  const pts = [
      [0, -0.05],
      [0.4, -0.05],
      [0.42, -0.085],
      [0.5, -0.085],
      [0.52, -0.06],
      [0.52, 0.06],
      [0.5, 0.085],
      [0.42, 0.085],
      [0.4, 0.05],
      [0, 0.05],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    g = new THREE.Group(),
    m = new THREE.MeshPhysicalMaterial({ ...GOLD, roughness: 0.16 });
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 56), m));
  const sh = new THREE.Shape();
  [
    [-0.25, 0.06],
    [-0.13, 0.2],
    [0.13, 0.2],
    [0.25, 0.06],
    [0, -0.25],
  ].forEach(([x, y], i) => sh[i ? "lineTo" : "moveTo"](x, y));
  const e = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.13, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 }), m);
  e.rotation.x = -Math.PI / 2;
  e.position.y = -0.065;
  g.add(e);
  const o = new THREE.Group();
  g.rotation.x = Math.PI / 2;
  o.add(g);
  return o;
}
const HUES = [0x1ea7ff, 0x7b5cff, 0x23d18b].map((c) => new THREE.Color(c)),
  GC = new THREE.Color(0xffb03a),
  TMP = new THREE.Object3D(),
  TC = new THREE.Color();
function minis(geo) {
  const im = new THREE.InstancedMesh(
    geo,
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.25, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 }),
    27,
  );
  im.frustumCulled = false;
  for (let i = 0; i < 27; i++) im.setColorAt(i, HUES[0]);
  im.go = (pos, size, c, n, hash, quat, on) => {
    im.visible = on;
    if (!on) return;
    const u = size / 3;
    for (let i = 0; i < 27; i++) {
      const p = cl((c - (i / 27) * 1.35 - rnd(i + n * 40) * 0.12) / 0.7),
        e = 1 - Math.pow(1 - p, 3),
        a = rnd(i * 3 + n) * 6.283,
        r = size * (2.2 + rnd(i * 5 + n) * 1.4);
      TMP.position.set(((i % 3) - 1) * u, (Math.floor(i / 9) - 1) * u, ((Math.floor(i / 3) % 3) - 1) * u).applyQuaternion(quat);
      TMP.position.x += pos.x + Math.cos(a) * r * (1 - e);
      TMP.position.y += pos.y + (1 - e) * r * (0.35 + rnd(i + 9) * 0.6);
      TMP.position.z += pos.z + Math.sin(a) * r * (1 - e);
      TMP.quaternion.copy(quat);
      TMP.rotateX((1 - e) * 5 * (rnd(i) - 0.5));
      TMP.rotateY((1 - e) * 5);
      TMP.scale.setScalar(p > 0 ? u * 0.93 * (0.35 + 0.65 * e) : 0.0001);
      TMP.updateMatrix();
      im.setMatrixAt(i, TMP.matrix);
      const gk = cl(hash * 3.2 - Math.floor(i / 9));
      TC.copy(HUES[i % 3])
        .lerp(GC, gk)
        .multiplyScalar(1.05 + gk * 0.15);
      im.setColorAt(i, TC);
    }
    im.instanceMatrix.needsUpdate = true;
    im.instanceColor.needsUpdate = true;
  };
  return im;
}
const phase = (t) => {
  const n = Math.floor(t / CYCLE),
    c = t - n * CYCLE;
  return { n, c, hash: cl((c - 1.4) / 1.15), seal: c >= 2.6, sk: cl((c - 2.6) / 0.8), mv: ez((c - 3.2) / 0.8) };
};

function buildForge(S) {
  const box = new RoundedBoxGeometry(1, 1, 1, 4, 0.09),
    mini = new RoundedBoxGeometry(1, 1, 1, 2, 0.1),
    pool = S.pool,
    dir = V(-1, 0, -0.62).normalize(),
    gap = 1.86,
    K = 9,
    linkM = new THREE.MeshPhysicalMaterial({ ...GOLD, color: 0xd9e4f2, roughness: 0.16 }),
    lg = new THREE.TorusGeometry(0.17, 0.05, 12, 28);
  lg.scale(1.45, 1, 1);
  const q0 = new THREE.Quaternion().setFromUnitVectors(V(1, 0, 0), dir),
    H = 0.62;
  const wireG = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02));
  const make = (root) => {
    const B = [],
      L = [];
    for (let k = 0; k < K; k++) {
      const b = new THREE.Mesh(box, pool(k));
      root.add(b);
      B.push(b);
      const l = new THREE.Group();
      [0, 1].forEach((j) => {
        const m = new THREE.Mesh(lg, linkM);
        m.position.x = (j - 0.5) * 0.3;
        m.rotation.x = j ? Math.PI / 2 : 0;
        l.add(m);
      });
      l.quaternion.copy(q0);
      root.add(l);
      L.push(l);
    }
    const mn = minis(mini);
    root.add(mn);
    const w = new THREE.LineSegments(wireG, new THREE.LineBasicMaterial({ color: 0x59b8ff, transparent: true }));
    root.add(w);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.014, 10, 80), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.2, 1.1) }));
    ring.rotation.x = Math.PI / 2;
    root.add(ring);
    const co = coinMesh();
    root.add(co);
    return { B, L, mn, w, ring, co };
  };
  const real = new THREE.Group(),
    mir = new THREE.Group();
  mir.scale.y = -1;
  S.scene.add(real, mir);
  const R = [make(real), make(mir)];
  const fc = document.createElement("canvas");
  fc.width = fc.height = 256;
  const fg = fc.getContext("2d");
  fg.fillStyle = "#fff";
  fg.fillRect(0, 0, 256, 256);
  const ft = new THREE.CanvasTexture(fc);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.MeshStandardMaterial({ color: 0x060a14, transparent: true, opacity: 0.8, roughness: 0.55, metalness: 0.2, map: ft, envMapIntensity: 0.25 }),
  );
  floor.rotation.x = -Math.PI / 2;
  S.scene.add(floor);
  const grid = new THREE.GridHelper(40, 56, 0x1b5f96, 0x10324f);
  grid.position.y = 0.004;
  grid.material.transparent = true;
  grid.material.opacity = 0.35;
  S.scene.add(grid);
  const fl = flash();
  S.scene.add(fl);
  const lp = new THREE.PointLight(0xffb64a, 0, 9, 1.6);
  S.scene.add(lp);
  const home = V(0.95, H, 0.55),
    st = stream(S.map, 150);
  S.scene.add(st);
  const ringF = new THREE.Mesh(
    new THREE.RingGeometry(0.97, 1, 90),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.6, 0.6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  ringF.rotation.x = -Math.PI / 2;
  ringF.position.set(home.x, 0.012, home.z);
  S.scene.add(ringF);
  const MM = {};
  for (const d of Object.keys(MINE)) MM[d] = mineMat(d, MINE[d]);
  const ofId = (id) => {
    const i = mod(id, 7);
    return S.mine[i === 1 ? 0 : i === 3 ? 1 : i === 5 ? 2 : 9];
  };
  S.B = R[0].B;
  return (t, P) => {
    const p = phase(t),
      pos = (u) => home.clone().addScaledVector(dir, u * gap);
    S.rain.material.uniforms.hot.value = p.seal ? Math.max(0, 1 - p.sk * 1.1) : 0;
    st.go(home, p.c, p.n, t);
    for (const r of R) {
      for (let k = 0; k < K; k++) {
        const b = r.B[k],
          on = k > 0 || p.seal,
          q = pos(k + p.mv);
        b.visible = on;
        {
          const d = k > 0 ? ofId(p.n - k) : 0;
          b.userData.d = d || 0;
          b.material = d ? MM[d] : pool(p.n - k);
          if (d) MM[d].emissiveIntensity = (S.sel === d ? 1.9 : 1.05) + Math.sin(t * 3) * 0.2;
        }
        if (on) {
          b.position.copy(q);
          b.position.y += 0.05 + Math.sin(t * 1.4 + (p.n - k) * 0.9) * 0.045 * (k ? 1 : p.sk);
          b.quaternion.copy(q0);
          b.scale.setScalar(k ? 1 : 1 + 0.13 * Math.sin(cl(p.sk * 1.5) * Math.PI));
        }
        const l = r.L[k],
          lo = k > 0 || p.seal;
        l.visible = lo;
        if (lo) {
          const m = pos(k + p.mv + 0.5);
          l.position.copy(m);
          l.position.y += 0.05;
          l.scale.setScalar(k ? 1 : ez(p.sk * 2));
        }
      }
      r.mn.go(home, 1, p.c, p.n, p.hash, q0, !p.seal);
      const wk = p.seal ? 0 : 1,
        wm = p.mv > 0 ? p.mv : wk;
      r.w.position.copy(p.mv > 0 ? pos(p.mv - 1) : home);
      r.w.quaternion.copy(q0);
      r.w.material.opacity = 0.85 * wm;
      r.w.visible = wm > 0;
      r.ring.visible = p.hash > 0 && p.hash < 1;
      r.ring.position.set(home.x, home.y - 0.56 + p.hash * 1.12, home.z);
      const cp = cl((p.c - 2.75) / 1.05),
        ce = ez(cp);
      r.co.visible = cp > 0 && cp < 1;
      r.co.position.set(home.x - ce * 1.7, home.y + 0.5 + Math.sin(cp * 1.57) * 1.55, home.z + 0.2 + ce * 0.2);
      r.co.rotation.y = t * 6;
      r.co.scale.setScalar(0.75 * Math.min(1, cp * 5) * (1 - 0.55 * ce) * Math.min(1, (1 - cp) * 6));
    }
    const f = p.seal ? Math.pow(1 - p.sk, 2) : 0;
    fl.position.copy(home);
    fl.scale.setScalar(2 + 4 * p.sk);
    fl.material.opacity = f * 0.7;
    lp.position.set(home.x, home.y + 0.6, home.z + 0.9);
    lp.intensity = 4 + f * 26 + p.hash * 4 * (p.seal ? 0 : 1);
    lp.color.set(p.seal || p.hash > 0.3 ? 0xffb64a : 0x4aa8ff);
    ringF.visible = p.seal && p.sk < 1;
    ringF.scale.setScalar(0.8 + p.sk * 3.4);
    ringF.material.opacity = 1 - p.sk;
    const a = Math.sin(t * 0.35) * 0.1 + P.x * 0.35;
    const wd = Math.max(1, 1.12 / S.cam.aspect);
    S.cam.position.set(2.0 + Math.sin(a) * 7 * wd, 2.7 - P.y * 0.7, Math.cos(a) * 7 * wd + 0.3);
    S.cam.lookAt(-0.55, 0.98, -0.5);
  };
}

// Member's own blocks: the lock's days are written on every face.
const MINE = { 540: 0xb48bff, 365: 0x46e29a, 180: 0x45b8ff };
function mineMat(days, hex) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#000";
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "#fff";
  g.lineWidth = 7;
  g.beginPath();
  g.roundRect(30, 30, 196, 196, 20);
  g.stroke();
  g.fillStyle = "#fff";
  g.font = "800 92px 'Bricolage Grotesque', sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(days, 128, 134);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(hex).multiplyScalar(0.75),
    metalness: 0.55,
    roughness: 0.2,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    emissive: 0xffffff,
    emissiveMap: t,
    emissiveIntensity: 1.1,
    envMapIntensity: 1,
  });
}
const DIG = { 2: ["111", "001", "111", "100", "111"], 0: ["111", "101", "101", "101", "111"], 7: ["111", "001", "010", "010", "010"] };
function buildYear(S) {
  const tall = S.cam.aspect < 0.8,
    cells = [];
  [2, 0, 2, 7].forEach((d, i) =>
    DIG[d].forEach((row, y) =>
      [...row].forEach((v, x) => {
        if (v === "1") cells.push(tall ? [(i % 2) * 4 + x - 3, (i < 2 ? 3.2 : -3.2) + 2 - y] : [i * 4 + x - 7, 2 - y]);
      }),
    ),
  );
  const u = tall ? 0.42 : 0.292,
    mid = tall ? 2.72 : 1.35,
    box = new RoundedBoxGeometry(1, 1, 1, 3, 0.13),
    im = new THREE.InstancedMesh(box, new THREE.MeshPhysicalMaterial({ ...GOLD, color: 0xffa92e, roughness: 0.22, envMapIntensity: 0.8 }), cells.length);
  im.frustumCulled = false;
  S.scene.add(im);
  const refl = new THREE.InstancedMesh(box, im.material, cells.length);
  refl.frustumCulled = false;
  const mir = new THREE.Group();
  mir.scale.y = -1;
  mir.add(refl);
  S.scene.add(mir);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.MeshStandardMaterial({ color: 0x060a14, transparent: true, opacity: 0.84, roughness: 0.55, metalness: 0.2, envMapIntensity: 0.25 }),
  );
  floor.rotation.x = -Math.PI / 2;
  S.scene.add(floor);
  const NB = 7,
    NS = 54,
    N = NB * NS,
    p = new Float32Array(N * 3),
    col = new Float32Array(N * 3),
    g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(p, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const sp = new THREE.Points(
    g,
    new THREE.PointsMaterial({
      size: 0.17,
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      map: (() => {
        const f = flash();
        return f.material.map;
      })(),
    }),
  );
  sp.frustumCulled = false;
  S.scene.add(sp);
  const FC = [0xffc24a, 0x5cc4ff, 0xb48bff, 0x46e29a, 0xff8f6b].map((c) => new THREE.Color(c)),
    lp = new THREE.PointLight(0xffc877, 5, 16, 1.1);
  if (tall) {
    lp.intensity = 7;
    lp.distance = 40;
    lp.position.set(-3.5, 7.5, 9);
  } else lp.position.set(0, 3.2, 5.5);
  S.scene.add(lp);
  let s0 = null;
  const dist = tall ? 6.35 / S.cam.aspect : 8.6 * Math.max(1, 1.12 / S.cam.aspect);
  S.scene.fog.near = dist * 0.85;
  S.scene.fog.far = dist * 2.4;
  return (t, P) => {
    if (s0 === null) s0 = t;
    const T = t - s0;
    S.rain.material.uniforms.hot.value = 0.35;
    cells.forEach(([x, y], i) => {
      const k = cl((T - 0.1 - (tall ? 5 - y : x + 7) * 0.05 - rnd(i) * 0.35) / 0.95),
        e = 1 - Math.pow(1 - k, 3),
        a = rnd(i * 3) * 6.283,
        w = Math.max(0, Math.sin(T * 1.5 - x * 0.42));
      TMP.position.set(x * u + Math.cos(a) * 5 * (1 - e), mid + y * u + (1 - e) * (2 + rnd(i + 4) * 3), Math.sin(a) * 4 * (1 - e) + 0.09 * w * e);
      TMP.rotation.set((1 - e) * 6, (1 - e) * 7 * rnd(i), 0);
      TMP.scale.setScalar(k > 0 ? u * 0.94 : 0.0001);
      TMP.updateMatrix();
      im.setMatrixAt(i, TMP.matrix);
      refl.setMatrixAt(i, TMP.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
    refl.instanceMatrix.needsUpdate = true;
    for (let b = 0; b < NB; b++) {
      const L = 2.6,
        q = (T - 1.3 - b * 0.3) / L,
        n = Math.floor(q),
        c = q - n,
        on = q > 0,
        cx = (rnd(b + n * 9) - 0.5) * (tall ? 4 : 5),
        cy = tall ? 2.6 + rnd(b * 2 + n * 5) * 3.6 : 2.15 + rnd(b * 2 + n * 5) * 0.7,
        C = FC[(b + Math.max(0, n) * 2) % 5];
      for (let i = 0; i < NS; i++) {
        const j = b * NS + i,
          th = rnd(i + b * 60) * 6.283,
          z = rnd(i * 2 + b) * 2 - 1,
          r = Math.sqrt(1 - z * z),
          d = (1 - Math.pow(1 - c, 3)) * 1.25;
        p[j * 3] = cx + Math.cos(th) * r * d;
        p[j * 3 + 1] = cy + Math.sin(th) * r * d - c * c * 0.6;
        p[j * 3 + 2] = -1.6 + z * d;
        const f = on ? Math.pow(1 - c, 1.2) * 3.2 : 0;
        col[j * 3] = C.r * f;
        col[j * 3 + 1] = C.g * f;
        col[j * 3 + 2] = C.b * f;
      }
    }
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
    const a = Math.sin(t * 0.4) * 0.16 + P.x * 0.4;
    S.cam.position.set(Math.sin(a) * dist, (tall ? 2.9 : 2.1) - P.y * 0.7, Math.cos(a) * dist);
    S.cam.lookAt(0, tall ? 1.95 : 1.55, 0);
  };
}
export function create(kind, canvas, w, h, dpr, list = []) {
  const mine = [...list];
  const R = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  R.setPixelRatio(dpr);
  R.setSize(w, h, false);
  R.toneMapping = THREE.ACESFilmicToneMapping;
  R.toneMappingExposure = 1.05;
  const S = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(33, w / h, 0.1, 60), mine, sel: 0 };
  const bc = document.createElement("canvas");
  bc.width = 8;
  bc.height = 256;
  const bg = bc.getContext("2d"),
    q = bg.createLinearGradient(0, 0, 0, 256);
  q.addColorStop(0, "#04060c");
  q.addColorStop(0.55, "#0a1a33");
  q.addColorStop(0.72, "#0a1526");
  q.addColorStop(1, "#05070d");
  bg.fillStyle = q;
  bg.fillRect(0, 0, 8, 256);
  const bt = new THREE.CanvasTexture(bc);
  bt.colorSpace = THREE.SRGBColorSpace;
  S.scene.background = bt;
  S.scene.fog = new THREE.Fog(0x071222, 7, 17);
  S.scene.environment = envMap(R);
  S.map = atlas();
  S.pool = blockPool(20);
  S.rain = rain(S.map, { cols: 120, len: 15, w: 13, h: 9, y: 1.4, z0: -8, z1: -1.4 });
  S.rain.renderOrder = -1;
  S.scene.add(S.rain);
  const key = new THREE.DirectionalLight(0xfff0d8, 1.6);
  key.position.set(3, 6, 4);
  S.scene.add(key);
  const rim = new THREE.DirectionalLight(0x3f9dff, 2.2);
  rim.position.set(-5, 2, -3);
  S.scene.add(rim);
  const upd = { forge: buildForge, year: buildYear }[kind](S);
  S.cam.updateProjectionMatrix();
  const rt = new THREE.WebGLRenderTarget(w * dpr, h * dpr, { type: THREE.HalfFloatType, samples: 4 }),
    C = new EffectComposer(R, rt);
  C.setPixelRatio(dpr);
  C.setSize(w, h);
  C.addPass(new RenderPass(S.scene, S.cam));
  const bl = new UnrealBloomPass(new THREE.Vector2((w * dpr) / 2, (h * dpr) / 2), 0.38, 0.5, 0.95);
  C.addPass(bl);
  C.addPass(new OutputPass());
  return {
    render(t, P = { x: 0, y: 0 }) {
      S.rain.material.uniforms.t.value = t + 40;
      const px = (h * dpr) / Math.tan((S.cam.fov * Math.PI) / 360) / 2;
      S.scene.traverse((o) => {
        if (o.isPoints && o.material.uniforms) o.material.uniforms.px.value = px;
      });
      upd(t, P);
      C.render();
    },
    setMine(list) {
      mine.length = 0;
      mine.push(...list);
    },
    select(d) {
      S.sel = d;
    },
    setDpr(d) {
      dpr = d;
      R.setPixelRatio(d);
      R.setSize(w, h, false);
      C.setPixelRatio(d);
      C.setSize(w, h);
    },
    tag(d) {
      const b = (S.B || []).find((x) => x.visible && x.userData.d === d && x.position.z > -5);
      if (!b) return null;
      const v = b.position.clone();
      v.y += 0.75;
      v.project(S.cam);
      return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 };
    },
    pick(x, y) {
      if (!S.B) return 0;
      const rc = new THREE.Raycaster();
      rc.setFromCamera(new THREE.Vector2(x * 2 - 1, 1 - y * 2), S.cam);
      const hit = rc.intersectObjects(
        S.B.filter((o) => o.visible),
        false,
      )[0];
      return hit ? hit.object.userData.d : 0;
    },
    dispose() {
      S.scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        for (const m of [].concat(o.material || [])) {
          if (m.map) m.map.dispose();
          if (m.emissiveMap) m.emissiveMap.dispose();
          m.dispose();
        }
      });
      C.dispose();
      R.dispose();
      R.forceContextLoss();
    },
  };
}
