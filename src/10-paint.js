/* ---------- paint: soft toy colours, hand-drawn outlines, puffy shapes ---------- */
const INK = "#2c1a47";
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

let RAMP = null;
function ramp() {
  if (!RAMP) {
    const v = [172, 220, 255];
    const data = new Uint8Array(v.length * 3);
    v.forEach((x, i) => data.set([x, x, x], i * 3));
    RAMP = new THREE.DataTexture(data, v.length, 1, THREE.RGBFormat);
    RAMP.minFilter = RAMP.magFilter = THREE.NearestFilter;
    RAMP.needsUpdate = true;
  }
  return RAMP;
}
const toonCache = new Map();
function toon(color, glowAmt = 0) {
  const key = color + "|" + glowAmt;
  let m = toonCache.get(key);
  if (!m) {
    m = new THREE.MeshToonMaterial({ color, gradientMap: ramp() });
    if (glowAmt) { m.emissive = new THREE.Color(color); m.emissiveIntensity = glowAmt; }
    toonCache.set(key, m);
  }
  return m;
}
const flatCache = new Map();
function flat(color) {
  let m = flatCache.get(color);
  if (!m) flatCache.set(color, (m = new THREE.MeshBasicMaterial({ color })));
  return m;
}

/* the outline is the back of a slightly bigger copy; its width wobbles, like a line redrawn by hand */
const inkTime = { value: 0 };
const inkCache = new Map();
function inkMat(th, color = INK) {
  const key = th + color;
  let m = inkCache.get(key);
  if (!m) {
    m = new THREE.ShaderMaterial({
      uniforms: { uTime: inkTime, uTh: { value: th }, uColor: { value: new THREE.Color(color) } },
      side: THREE.BackSide,
      vertexShader: `
        attribute vec3 smoothNormal; uniform float uTh, uTime;
        void main(){
          float t = floor(uTime * 6.0);
          float n = 0.5 + 0.5 * sin(dot(position, vec3(9.0, 11.0, 10.0)) + t * 2.4);
          vec3 p = position + smoothNormal * uTh * (0.8 + 0.4 * n);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: "uniform vec3 uColor; void main(){ gl_FragColor = vec4(uColor, 1.0); }",
    });
    inkCache.set(key, m);
  }
  return m;
}
/* average the directions of the corners that sit in the same spot */
function averageNormals(geo) {
  const p = geo.attributes.position, n = geo.attributes.normal, sum = new Map();
  const key = i => Math.round(p.getX(i) * 500) + "," + Math.round(p.getY(i) * 500) + "," + Math.round(p.getZ(i) * 500);
  for (let i = 0; i < p.count; i++) {
    const k = key(i), v = sum.get(k) || [0, 0, 0];
    v[0] += n.getX(i); v[1] += n.getY(i); v[2] += n.getZ(i);
    sum.set(k, v);
  }
  const out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const v = sum.get(key(i)), L = Math.hypot(v[0], v[1], v[2]) || 1;
    out.set([v[0] / L, v[1] / L, v[2] / L], i * 3);
  }
  return out;
}
function addInk(mesh, th, color) {
  const geo = mesh.geometry;
  if (!geo.attributes.smoothNormal) geo.setAttribute("smoothNormal", new THREE.BufferAttribute(averageNormals(geo), 3));
  const o = new THREE.Mesh(geo, inkMat(th, color));
  o.raycast = () => {};
  o.userData.ink = true;
  mesh.add(o);
  return mesh;
}
function part(geo, color, o = {}) {
  const m = new THREE.Mesh(geo, o.mat || toon(color, o.glow));
  if (o.p) m.position.set(...o.p);
  if (o.r) m.rotation.set(...o.r);
  if (o.s) m.scale.set(...o.s);
  if (o.ink !== 0) addInk(m, o.ink || .032);
  if (o.to) o.to.add(m);
  return m;
}
const sphere = (r, w = 24, h = 18) => new THREE.SphereGeometry(r, w, h);
const oval = (rx, ry, rz, w = 28, h = 22) => new THREE.SphereGeometry(1, w, h).scale(rx, ry, rz);
const tube = (r1, r2, h, n = 20) => new THREE.CylinderGeometry(r1, r2, h, n);

/* a flat shape blown up like a little cushion */
function puffy(shape, depth, bevel, curve = 18) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 5, curveSegments: curve });
  g.translate(0, 0, -depth / 2);
  g.setAttribute("normal", new THREE.BufferAttribute(averageNormals(g), 3));
  return g;
}
function roundRect(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
function heartShape(k) {
  const s = new THREE.Shape();
  s.moveTo(0, -k);
  s.bezierCurveTo(-k * .25, -k * .7, -k * 1.15, -k * .2, -k * 1.08, k * .34);
  s.bezierCurveTo(-k, k * .98, -k * .25, k * 1.05, 0, k * .48);
  s.bezierCurveTo(k * .25, k * 1.05, k, k * .98, k * 1.08, k * .34);
  s.bezierCurveTo(k * 1.15, -k * .2, k * .25, -k * .7, 0, -k);
  return s;
}
function starShape(R, r, n = 5) {
  const s = new THREE.Shape();
  for (let i = 0; i <= n * 2; i++) {
    const a = i / (n * 2) * TAU + Math.PI / 2, k = i % 2 ? r : R;
    i ? s.lineTo(Math.cos(a) * k, Math.sin(a) * k) : s.moveTo(Math.cos(a) * k, Math.sin(a) * k);
  }
  return s;
}

let DOT = null;
function dotTex() {
  if (!DOT) {
    const c = canvas2d(96, 96), g = c.getContext("2d");
    const gr = g.createRadialGradient(48, 48, 0, 48, 48, 48);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(.3, "rgba(255,255,255,.45)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 96, 96);
    DOT = new THREE.CanvasTexture(c);
  }
  return DOT;
}
function glow(color, scale, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.setScalar(scale);
  s.raycast = () => {};
  return s;
}
function canvasTex(c) {
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}
/* a flat picture that always shows both its colours and its holes */
function decal(tex, w, h, o = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  if (o.p) m.position.set(...o.p);
  if (o.to) o.to.add(m);
  return m;
}
