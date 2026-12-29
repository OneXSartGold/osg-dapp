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
// ---- 2027 written in the night sky by sparklers, with fireworks ----
// One centre line per digit: straight runs, arcs and rounded corners.
function strokeOf(d) {
  const P = [],
    w = 0.62,
    h = 0.86,
    go = (x, y) => P.push(new THREE.Vector2(x, y));
  const arc = (cx, cy, r, a, b) => {
    for (let i = 0, n = Math.ceil(Math.abs(b - a) * 12); i <= n; i++) go(cx + Math.cos(a + ((b - a) * i) / n) * r, cy + Math.sin(a + ((b - a) * i) / n) * r);
  };
  const bend = (c, to, r) => {
    const from = P[P.length - 1],
      u = from.clone().sub(c).normalize(),
      v = to.clone().sub(c).normalize(),
      half = Math.acos(u.dot(v)) / 2;
    const m = u
        .clone()
        .add(v)
        .normalize()
        .multiplyScalar(r / Math.sin(half))
        .add(c),
      a = u.multiplyScalar(r / Math.tan(half)).add(c),
      b = v.multiplyScalar(r / Math.tan(half)).add(c);
    const a0 = Math.atan2(a.y - m.y, a.x - m.x);
    let a1 = Math.atan2(b.y - m.y, b.x - m.x);
    if (a1 - a0 > Math.PI) a1 -= 2 * Math.PI;
    if (a0 - a1 > Math.PI) a1 += 2 * Math.PI;
    arc(m.x, m.y, r, a0, a1);
    go(to.x, to.y);
  };
  const deg = Math.PI / 180,
    V2 = (x, y) => new THREE.Vector2(x, y);
  if (d === 0) {
    arc(0, h - w, w, 90 * deg, 180 * deg);
    arc(0, w - h, w, 180 * deg, 360 * deg);
    arc(0, h - w, w, 0, 90 * deg);
  }
  if (d === 2) {
    arc(0, h - w, w, 172 * deg, -42 * deg);
    bend(V2(-w * 0.98, -h), V2(w, -h), 0.2);
  }
  if (d === 7) {
    go(-w, h);
    bend(V2(w * 0.98, h), V2(-w * 0.28, -h), 0.24);
  }
  // Even steps along the line.
  const L = [0];
  for (let i = 1; i < P.length; i++) L.push(L[i - 1] + P[i].distanceTo(P[i - 1]));
  const N = 110,
    out = [];
  let k = 1;
  for (let i = 0; i <= N; i++) {
    const at = (L[L.length - 1] * i) / N;
    while (k < L.length - 1 && L[k] < at) k++;
    out.push(P[k - 1].clone().lerp(P[k], (at - L[k - 1]) / Math.max(1e-6, L[k] - L[k - 1])));
  }
  return out;
}
class Rail extends THREE.Curve {
  constructor(pts) {
    super();
    this.p = pts;
  }
  getPoint(t, o = new THREE.Vector3()) {
    const x = Math.min(this.p.length - 1.0001, t * (this.p.length - 1)),
      i = Math.floor(x);
    return o.copy(this.p[i]).lerp(this.p[i + 1], x - i);
  }
  getPointAt(t, o) {
    return this.getPoint(t, o);
  }
}
// The line moved sideways, so three rails run side by side.
const beside = (pts, off, z, shut) =>
  pts.map((p, i) => {
    const n = pts.length - 1,
      a = pts[shut && i === 0 ? n - 1 : Math.max(0, i - 1)],
      b = pts[shut && i === n ? 1 : Math.min(n, i + 1)],
      t = b.clone().sub(a).normalize();
    return V(p.x - t.y * off, p.y + t.x * off, z);
  });

function gemMesh() {
  const g = new THREE.LatheGeometry(
    [
      [0, -0.36],
      [0.4, 0.06],
      [0.4, 0.09],
      [0.24, 0.24],
      [0, 0.24],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    8,
  ).toNonIndexed();
  g.computeVertexNormals();
  return new THREE.Mesh(
    g,
    new THREE.MeshPhysicalMaterial({
      color: 0xcfeaff,
      metalness: 1,
      roughness: 0.03,
      iridescence: 1,
      iridescenceIOR: 1.9,
      envMapIntensity: 1.7,
      emissive: 0x1d6fd0,
      emissiveIntensity: 0.35,
      flatShading: true,
    }),
  );
}

const SHELLS = 13,
  OWN = 3,
  RISE = 0.62;
const SKY = [0xffc24a, 0xff4d6d, 0x4fc3ff, 0xb48bff, 0x46e29a, 0xffffff, 0xff8f3f].map((c) => new THREE.Color(c));
function fireworks() {
  const SPARK = 92,
    TAIL = 13,
    UP = 22,
    N = SHELLS * (SPARK * TAIL + UP),
    dir = new Float32Array(N * 3),
    a = new Float32Array(N * 4);
  let k = 0;
  const put = (x, y, z, sh, lag, r, up) => {
    dir.set([x, y, z], k * 3);
    a.set([sh, lag, r, up], k * 4);
    k++;
  };
  for (let s = 0; s < SHELLS; s++) {
    for (let i = 0; i < SPARK; i++) {
      const r = rnd(i * 7 + s * 131),
        y = 1 - (2 * (i + 0.5)) / SPARK,
        q = Math.sqrt(1 - y * y),
        th = i * 2.39996 + s,
        sp = 0.86 + r * 0.24;
      for (let j = 0; j < TAIL; j++) put(Math.cos(th) * q * sp, y * sp, Math.sin(th) * q * sp, s, j / TAIL, r, 0);
    }
    for (let j = 0; j < UP; j++) put(0, 0, 0, s, j / UP, rnd(j + s * 9), 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(dir, 3));
  g.setAttribute("a", new THREE.BufferAttribute(a, 4));
  const at = Array.from({ length: SHELLS }, () => new THREE.Vector4(0, 0, -5, -1)),
    c1 = SKY.slice(0, 1).concat(Array.from({ length: SHELLS - 1 }, () => new THREE.Color())),
    c2 = Array.from({ length: SHELLS }, () => new THREE.Color()),
    kind = Array.from({ length: SHELLS }, () => new THREE.Vector4(0, 1.6, 0, 0));
  c1[0] = new THREE.Color();
  const make = (dim, wave) => {
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: !wave,
      blending: THREE.AdditiveBlending,
      uniforms: {
        at: { value: at },
        c1: { value: c1 },
        c2: { value: c2 },
        kind: { value: kind },
        px: { value: 1 },
        t: { value: 0 },
        dim: { value: dim },
        wave: { value: wave },
      },
      vertexShader: `attribute vec4 a; uniform vec4 at[${SHELLS}]; uniform vec3 c1[${SHELLS}]; uniform vec3 c2[${SHELLS}]; uniform vec4 kind[${SHELLS}]; uniform float px,t,dim,wave; varying vec3 vC;
void main(){ int i=int(a.x+.5); vec4 S=at[i]; vec4 K=kind[i]; vec3 p; float b=0.; float sz=.125; float willow=step(1.5,K.x); float ring=step(.5,K.x)*(1.-willow);
 if(a.w>.5){ float e=S.w-a.y*.3; float u=clamp(e/${RISE},0.,1.); p=vec3(S.x+sin(u*9.+S.x)*.03, mix(0.,S.y,1.-pow(1.-u,2.)), S.z); b=step(0.,e)*step(S.w,${RISE}+.12)*pow(1.-a.y,1.6)*1.3; vC=vec3(1.,.72,.34); sz=.07; }
 else { float life=mix(1.55,2.5,willow); float e=S.w-${RISE}-a.y*mix(.3,.7,willow); vec3 d=position;
  if(ring>.5){ float w=step(.42,a.z); vec3 r=normalize(vec3(d.x,0.,d.z))*1.15; float s=sin(K.z),c=cos(K.z); r=vec3(r.x,-r.z*.8,r.z*.6); r=vec3(r.x*c-r.y*s,r.x*s+r.y*c,r.z); d=mix(d*.5,r,w); }
  float ee=max(e,0.); p=S.xyz+d*K.y*(1.-exp(-3.1*ee)); p.y-=ee*ee*mix(.2,.42,willow);
  float q=clamp((S.w-${RISE})/life,0.,1.); b=step(0.,e)*pow(1.-q,1.25)*pow(1.-a.y,1.3)*1.7; b*=mix(1.,.35+1.3*step(.5,fract(a.z*17.+t*(7.+a.z*6.))),smoothstep(.45,.8,q));
  vC=mix(mix(vec3(1.),c1[i],smoothstep(0.,.13,q)),c2[i],step(.5,fract(a.z*7.3))*smoothstep(.12,.3,q)); }
 p.x+=wave*sin(p.y*7.+t*3.4)*.07; vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=b>.004?max(1.5,px*sz*(1.-a.y*.5)/-mv.z):0.; vC*=b*dim; }`,
      fragmentShader: `varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; float k=max(0.,1.-r); gl_FragColor=vec4(vC*(k*k*1.2+smoothstep(.45,.1,r)*1.5),1.); }`,
    });
    const o = new THREE.Points(g, m);
    o.frustumCulled = false;
    return o;
  };
  return { sky: make(1, 0), water: make(0.34, 1), at, c1, c2, kind };
}

function buildYear(S) {
  S.rain.visible = false;
  S.scene.fog.near = 40;
  S.scene.fog.far = 90;
  S.scene.environmentRotation.y = 0;
  // Fit both rows between the top bar and the words, on tall and short screens.
  const D = [2, 0, 2, 7],
    GX = 0.87,
    ROW = 1.12,
    LOW = 0.34,
    mid = LOW + ROW + 1,
    asp = S.cam.aspect;
  const seen = Math.max(4.35 / 0.57, 3.42 / (0.88 * asp)),
    tan = Math.tan((S.cam.fov * Math.PI) / 360),
    dist = seen / (2 * tan),
    eye = mid - seen * 0.085;
  const gold = new THREE.MeshPhysicalMaterial({ ...GOLD, color: 0xffa42a, roughness: 0.15, envMapIntensity: 0.62, clearcoat: 0.25 });
  const lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 1.75, 0.8) }),
    dull = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.34, 0.2, 0.08) });
  const real = new THREE.Group(),
    mir = new THREE.Group();
  mir.scale.y = -1;
  S.scene.add(real, mir);
  const ball = new THREE.SphereGeometry(1, 14, 10),
    digits = [];
  D.forEach((d, i) => {
    const pts = strokeOf(d),
      shut = d === 0,
      cx = (i % 2 ? 1 : -1) * GX,
      cy = mid + (i < 2 ? ROW : -ROW),
      parts = [],
      rails = [];
    for (const [off, r, z, m] of [
      [0.112, 0.074, 0, gold],
      [0, 0.027, 0.05, lit],
      [-0.112, 0.074, 0, gold],
    ]) {
      const line = beside(pts, off, z, shut),
        geo = new THREE.TubeGeometry(new Rail(line), 150, r, 9, false);
      for (const g of [real, mir]) {
        const t = new THREE.Mesh(geo, g === mir && m === lit ? dull : m);
        t.position.set(cx, cy, 0);
        g.add(t);
        parts.push(t);
        const tip = [0, 1].map((e) => {
          const b = new THREE.Mesh(ball, t.material);
          b.scale.setScalar(r);
          b.position.copy(line[e ? line.length - 1 : 0]);
          b.position.x += cx;
          b.position.y += cy;
          g.add(b);
          return b;
        });
        rails.push(tip);
      }
    }
    const head = flash();
    head.material.opacity = 0.9;
    head.scale.setScalar(0.9);
    S.scene.add(head);
    digits.push({ parts, rails, pts, cx, cy, head, from: 0.15 + i * 0.27 });
  });
  const gems = [real, mir].map((g) => {
    const m = gemMesh();
    m.position.set(GX, mid + ROW, 0.02);
    g.add(m);
    return m;
  });
  const glint = flash();
  S.scene.add(glint);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 60), new THREE.MeshBasicMaterial({ color: 0x040a18, transparent: true, opacity: 0.72 }));
  floor.rotation.x = -Math.PI / 2;
  S.scene.add(floor);
  // Stars.
  const sg = new THREE.BufferGeometry(),
    sp = new Float32Array(240 * 3);
  for (let i = 0; i < 240; i++) sp.set([(rnd(i) - 0.5) * 34, 1 + rnd(i + 300) * 20, -17], i * 3);
  sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xbcd2f2, size: 0.07, transparent: true, opacity: 0.75, fog: false }));
  S.scene.add(stars);
  // Sparks thrown off by the four sparklers.
  const NS = 4 * 46,
    zp = new Float32Array(NS * 3),
    zc = new Float32Array(NS * 3),
    zg = new THREE.BufferGeometry();
  zg.setAttribute("position", new THREE.BufferAttribute(zp, 3));
  zg.setAttribute("color", new THREE.BufferAttribute(zc, 3));
  const spit = new THREE.Points(
    zg,
    new THREE.PointsMaterial({
      size: 0.085,
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      map: glint.material.map,
      fog: false,
    }),
  );
  spit.frustumCulled = false;
  S.scene.add(spit);
  const F = fireworks();
  mir.add(F.water);
  S.scene.add(F.sky);
  const glow = flash();
  glow.position.z = -9;
  glow.renderOrder = -1;
  S.scene.add(glow);
  const lp = new THREE.PointLight(0xffffff, 0, 40, 1);
  S.scene.add(lp);
  const front = new THREE.PointLight(0xffd9a0, 2.4, 30, 1.2);
  front.position.set(-2.2, mid + 3, 5);
  S.scene.add(front);
  // Who bursts when: an opening volley as the last digit closes, then a steady show.
  const slot = Array.from({ length: SHELLS }, () => ({ at: -9, hit: true, big: 0 })),
    wide = seen * asp;
  const fire = (i, T, x, y, z, big, type) => {
    const c = Math.floor(Math.random() * 6),
      s = slot[i];
    s.at = T;
    s.hit = false;
    s.big = big;
    F.at[i].set(x, y, z, 0);
    F.c1[i].copy(type === 2 ? SKY[0] : SKY[c]);
    F.c2[i].copy(type === 2 ? SKY[6] : SKY[(c + 1 + Math.floor(Math.random() * 5)) % 7]);
    F.kind[i].set(type, big, Math.random() * 1.6 - 0.8, 0);
  };
  const plan = [
    [0, -0.27, 0.86, 1.5, 0],
    [0.45, 0.3, 0.92, 1.6, 1],
    [0.95, 0, 0.7, 1.9, 2],
  ];
  [
    [-0.36, 0.95],
    [0.36, 0.8],
    [0, 1],
    [-0.3, 0.55],
    [0.32, 0.5],
  ].forEach(([x, y], i) => plan.push([1.3 + i * 0.13, x, y, 1.7 + (i % 2) * 0.5, i % 3]));
  let next = 0,
    turn = 0,
    after = 2.35,
    own = 0,
    s0 = null,
    now = 0;
  const auto = SHELLS - OWN,
    shoot = (T, x, y, big, type) => {
      const z = -3.6 - Math.random() * 1.8,
        f = (dist - z) / dist;
      fire(turn++ % auto, T, x * wide * f, eye + (y - 0.5) * seen * f, z, big * f * 0.9, type);
    };
  S.booms = [];
  S.burst = (x, y) => {
    const z = -1.2,
      f = (dist - z) / dist;
    fire(auto + (own++ % OWN), now - RISE * 0.45, (x - 0.5) * wide * f, Math.max(0.6, eye + (0.5 - y) * seen * f), z, 1.35, own % 3);
  };
  return (t, P) => {
    if (s0 === null) s0 = t;
    const T = (now = t - s0);
    while (next < plan.length && T >= plan[next][0]) {
      const q = plan[next++];
      shoot(T, q[1], q[2], q[3], q[4]);
    }
    if (next >= plan.length && T > after) {
      after = T + 0.3 + Math.random() * 0.25;
      shoot(T, (Math.random() - 0.5) * 0.8, 0.5 + Math.random() * 0.48, 1.4 + Math.random() * 0.9, Math.floor(Math.random() * 3));
    }
    let shine = 0,
      at = null,
      col = null;
    slot.forEach((s, i) => {
      const e = T - s.at;
      F.at[i].w = e < 4 ? e : -1;
      if (e >= RISE && !s.hit) {
        s.hit = true;
        S.booms.push(s.big);
      }
      const f = e >= RISE ? Math.exp(-(e - RISE) * 5) * (s.hit && s.at > -5 ? 1 : 0) : 0;
      if (f > shine) {
        shine = f;
        at = F.at[i];
        col = F.c1[i];
      }
    });
    for (const m of [F.sky, F.water]) m.material.uniforms.t.value = T;
    glow.visible = shine > 0.01;
    if (at) {
      glow.position.x = at.x * 1.35;
      glow.position.y = at.y * 1.2;
      glow.scale.setScalar(9);
      glow.material.color.copy(col);
      glow.material.opacity = shine * 0.13;
      lp.position.set(at.x, at.y, 1.8);
      lp.color.copy(col);
      lp.intensity = shine * 7;
    }
    digits.forEach((g, i) => {
      const k = ez(cl((T - g.from) / 1.05)),
        n = Math.floor(k * 150) * 9 * 6;
      g.parts.forEach((m) => {
        m.visible = n > 0;
        m.geometry.setDrawRange(0, n);
      });
      g.rails.forEach(([a, b]) => {
        a.visible = k > 0.01;
        b.visible = k > 0.995;
      });
      const x = Math.min(109.99, k * 110),
        j = Math.floor(x),
        p = g.pts[j].clone().lerp(g.pts[j + 1], x - j),
        hot = k > 0 && k < 1;
      g.head.visible = hot;
      g.head.position.set(g.cx + p.x, g.cy + p.y, 0.12);
      g.head.scale.setScalar(0.4 + Math.sin(T * 60 + i) * 0.12);
      for (let q = 0; q < 46; q++) {
        const o = (i * 46 + q) * 3,
          L = 0.42,
          c = mod(T + rnd(q + i * 50) * L, L),
          born = T - c,
          kb = ez(cl((born - g.from) / 1.05)),
          ok = kb > 0 && kb < 1,
          pb = g.pts[Math.min(110, Math.floor(kb * 110))],
          s = q + Math.floor((T + rnd(q + i * 50) * L) / L) * 13,
          th = rnd(s) * 6.283,
          v = 0.5 + rnd(s + 5) * 1.7;
        zp[o] = g.cx + pb.x + Math.cos(th) * v * c;
        zp[o + 1] = g.cy + pb.y + Math.sin(th) * v * c - c * c * 2.4;
        zp[o + 2] = 0.12;
        const f = ok ? (1 - c / L) * 4 : 0;
        zc[o] = f;
        zc[o + 1] = f * 0.74;
        zc[o + 2] = f * 0.36;
      }
    });
    zg.attributes.position.needsUpdate = true;
    zg.attributes.color.needsUpdate = true;
    const beat = 1 + Math.max(0, Math.sin(T * 2.6)) * 0.3;
    lit.color.setRGB(1.7 * beat, 1.12 * beat, 0.5 * beat);
    const gk = 1 - Math.pow(1 - cl((T - 1.25) / 0.6), 3);
    gems.forEach((m) => {
      m.visible = gk > 0;
      m.scale.setScalar(Math.max(0.001, gk * (1 + Math.sin(cl((T - 1.25) / 0.6) * Math.PI) * 0.25)));
      m.rotation.y = T * 1.3;
      m.rotation.x = 0.28;
    });
    const gl = Math.max(0, 1 - Math.abs(mod(T - 1.75, 1.7) - 0.18) / 0.18);
    glint.visible = T > 1.75 && gl > 0;
    glint.position.set(GX + 0.2, mid + ROW + 0.2, 0.5);
    glint.scale.setScalar(0.2 + gl * 0.75);
    stars.material.opacity = 0.6 + Math.sin(T * 3) * 0.12;
    const a = Math.sin(T * 0.7) * 0.09 + P.x * 0.3;
    S.cam.position.set(Math.sin(a) * dist, eye - P.y * 0.3, Math.cos(a) * dist);
    S.cam.lookAt(0, eye, 0);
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
  if (kind === "year") key.intensity = 0.45;
  const rim = new THREE.DirectionalLight(0x3f9dff, 2.2);
  rim.position.set(-5, 2, -3);
  S.scene.add(rim);
  if (kind === "year") rim.intensity = 0.9;
  const upd = { forge: buildForge, year: buildYear }[kind](S);
  S.cam.updateProjectionMatrix();
  const rt = new THREE.WebGLRenderTarget(w * dpr, h * dpr, { type: THREE.HalfFloatType, samples: 4 }),
    C = new EffectComposer(R, rt);
  C.setPixelRatio(dpr);
  C.setSize(w, h);
  C.addPass(new RenderPass(S.scene, S.cam));
  const bl = new UnrealBloomPass(new THREE.Vector2((w * dpr) / 2, (h * dpr) / 2), kind === "year" ? 0.3 : 0.38, kind === "year" ? 0.25 : 0.5, 0.95);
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
    burst(x, y) {
      if (S.burst) S.burst(x, y);
    },
    takeBooms() {
      return S.booms ? S.booms.splice(0) : [];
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
