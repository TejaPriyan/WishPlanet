/* ---------- the tiny planet and everything around it ---------- */
const World = (() => {
  if (typeof THREE === "undefined") return null;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: $("gl"), antialias: true, alpha: true }); }
  catch (e) { return null; }
  renderer.setClearColor(0x000000, 0);
  let lost = false;
  $("gl").addEventListener("webglcontextlost", e => {
    e.preventDefault();
    lost = true;
    $("fallbackText").textContent = "3D paused by your device to save memory. Tap reload if it doesn\u2019t come back.";
    $("fallback").hidden = false;
  });
  $("gl").addEventListener("webglcontextrestored", () => {
    lost = false;
    $("fallback").hidden = true;
    resize();
    render();
  });
  function disposeTree(root) {
    root.traverse(o => {
      if (o.geometry && !o.userData.ink) o.geometry.dispose();
      if (o.userData.ownMat && o.material) {
        if (o.material.map && o.material.map !== DOT) o.material.map.dispose();
        o.material.dispose();
      }
    });
  }
  const strong = (navigator.hardwareConcurrency || 4) > 4 && (navigator.deviceMemory || 4) >= 4;
  let basePR = Math.min(window.devicePixelRatio || 1, strong ? 2 : 1.5);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 1, 260);
  const R = 4.2;
  const UP = V(0, 1, 0);
  const view = { w: 1, h: 1, top: 70, bottom: 200, side: 0, cw: 6.6, t: 70, b: 200, s: 0, c: 6.6, yaw: 0, vyaw: 0, intro: 0, held: false, idle: 9, near: 19 };
  const shows = { planet: 1, moon: 1, stars: 1, balloons: 1 };
  let clock = 0, duck = 0, duckTill = -9;

  const lights = () => {
    const g = new THREE.Group();
    const key = new THREE.DirectionalLight(0xfff0da, .42);
    key.position.set(-7, 12, 14);
    const rim = new THREE.DirectionalLight(0x9db6ff, .34);
    rim.position.set(10, 9, -6);
    g.add(new THREE.HemisphereLight(0xd6deff, 0xffc7a2, .69), key, rim);
    return g;
  };
  scene.add(lights());

  /* ---- the night sky ---- */
  const skyU = { uTime: { value: 0 }, uAspect: { value: 1 }, uFlash: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: skyU, depthTest: false, depthWrite: false,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `
      uniform float uTime, uAspect, uFlash; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){
        vec2 uv = vUv, p = vec2(uv.x * uAspect, uv.y);
        vec3 c = mix(vec3(0.74, 0.40, 0.62), vec3(0.25, 0.18, 0.49), smoothstep(0.08, 0.52, uv.y));
        c = mix(c, vec3(0.09, 0.078, 0.255), smoothstep(0.46, 0.96, uv.y));
        vec2 q = mat2(0.86, -0.5, 0.5, 0.86) * p;
        c += (n(vec2(q.x * 8.0, q.y * 140.0)) - 0.5) * 0.045 + (n(p * 3.5) - 0.5) * 0.055;
        vec2 g = p * 28.0, id = floor(g), f = fract(g) - 0.5;
        float r = h(id);
        if (r > 0.87) {
          vec2 o = (vec2(h(id + 3.1), h(id + 7.7)) - 0.5) * 0.6;
          float tw = 0.55 + 0.45 * sin(uTime * (1.2 + r * 2.5) + r * 60.0);
          c += vec3(1.0, 0.96, 0.86) * (1.0 - smoothstep(0.0, 0.05 + (r - 0.87) * 0.75, length(f - o))) * tw * smoothstep(0.2, 0.5, uv.y);
        }
        c += vec3(0.9, 0.7, 1.0) * uFlash;
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -100;
  scene.add(sky);

  /* ---- the ground ---- */
  const noise3 = (() => {
    const r = makeRng(31), P = new Float32Array(512);
    for (let i = 0; i < 512; i++) P[i] = r();
    const h = (x, y, z) => P[(x * 73 + y * 179 + z * 283) & 511];
    return (x, y, z) => {
      const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), u = smooth(x - xi), v = smooth(y - yi), w = smooth(z - zi);
      return lerp(
        lerp(lerp(h(xi, yi, zi), h(xi + 1, yi, zi), u), lerp(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
        lerp(lerp(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), lerp(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v), w);
    };
  })();
  const dirAt = (side, front) => V(Math.sin(side), Math.cos(side) * Math.cos(front), Math.cos(side) * Math.sin(front));
  const planet = new THREE.Group();
  scene.add(planet);
  const onSurface = (obj, dir, h = 0, spin = 0) => {
    obj.position.copy(dir).multiplyScalar(R + h);
    obj.quaternion.setFromUnitVectors(UP, dir).multiply(new THREE.Quaternion().setFromAxisAngle(UP, spin));
    return obj;
  };
  {
    const path = new THREE.CatmullRomCurve3([dirAt(.12, 1.25), dirAt(-.06, .92), dirAt(-.3, .66), dirAt(-.33, .34), dirAt(-.48, .1)]).getSpacedPoints(60).map(p => p.normalize());
    const TW = 512, TH = 256, gc = canvas2d(TW, TH), gg = gc.getContext("2d"), img = gg.createImageData(TW, TH), out = img.data;
    const base = [0x66, 0xbd, 0x86], light = [0x7c, 0xcd, 0x93], deep = [0x51, 0xa9, 0x7d], sand = [0xef, 0xc2, 0x87];
    for (let py = 0; py < TH; py++) {
      const th = ((py + .5) / TH) * Math.PI, st = Math.sin(th), dy = Math.cos(th);
      for (let px = 0; px < TW; px++) {
        const ph = ((px + .5) / TW) * TAU, dx = -Math.cos(ph) * st, dz = Math.sin(ph) * st;
        const n = noise3(dx * 3.6 + 7, dy * 3.6, dz * 3.6);
        let c = n > .6 ? light : n < .36 ? deep : base;
        if (dy > .2 && dz > -.1 && dx > -.65 && dx < .3) {
          let near = 9;
          for (let j = 0; j < path.length; j++) {
            const q = path[j], ex = dx - q.x, ey = dy - q.y, ez = dz - q.z, d2 = ex * ex + ey * ey + ez * ez;
            if (d2 < near) near = d2;
          }
          if (near < .0065) {
            const wob = noise3(dx * 14, dy * 14 + 3, dz * 14);
            if (Math.sqrt(near) < .045 + wob * .03) c = sand;
          }
        }
        const off = (py * TW + px) * 4;
        out[off] = c[0]; out[off + 1] = c[1]; out[off + 2] = c[2]; out[off + 3] = 255;
      }
    }
    gg.putImageData(img, 0, 0);
    const groundTex = canvasTex(gc);
    groundTex.wrapS = THREE.RepeatWrapping;
    const geo = new THREE.SphereGeometry(R, 56, 42);
    const ground = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ color: "#ffffff", map: groundTex, gradientMap: ramp() }));
    addInk(ground, .065);
    planet.add(ground);

    /* crayon strokes, tufts and flowers */
    const r = makeRng(5), dir = () => { const z = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - z * z); return V(Math.cos(a) * s, z, Math.sin(a) * s); };
    const clear = d2 => !path.some(q => q.distanceToSquared(d2) < .012);
    const o = new THREE.Object3D();
    const strokes = new THREE.InstancedMesh(new THREE.BoxGeometry(.2, .012, .03), new THREE.MeshBasicMaterial({ color: 0xffffff }), 900);
    const tones = ["#92dba2", "#4a9f72", "#74c692", "#a3e2ac"].map(c => new THREE.Color(c));
    let n = 0;
    for (let i = 0; i < 300; i++) {
      const at = dir(), spin = r() * TAU;
      for (let j = 0; j < 3; j++) {
        const d2 = at.clone().addScaledVector(V(Math.cos(spin), 0, Math.sin(spin)), j * .018).normalize();
        if (!clear(d2)) continue;
        onSurface(o, d2, .004, spin + 1.1); o.scale.set(.7 + r() * .6, 1, 1); o.updateMatrix();
        strokes.setMatrixAt(n, o.matrix); strokes.setColorAt(n, tones[i % tones.length]); n++;
      }
    }
    strokes.count = n;
    const shape = new THREE.Shape();
    for (let i = 0; i <= 40; i++) {
      const a = i / 40 * TAU, k = .09 + .06 * Math.abs(Math.cos(a * 2.5));
      i ? shape.lineTo(Math.cos(a) * k, Math.sin(a) * k) : shape.moveTo(Math.cos(a) * k, Math.sin(a) * k);
    }
    const petal = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
    const eye = new THREE.CircleGeometry(.045, 10).rotateX(-Math.PI / 2).translate(0, .012, 0);
    const petals = new THREE.InstancedMesh(petal, new THREE.MeshBasicMaterial({ color: 0xffffff }), 150);
    const middles = new THREE.InstancedMesh(eye, new THREE.MeshBasicMaterial({ color: "#ffb21f" }), 150);
    const tints = ["#ff9cc0", "#ffffff", "#ffdd66", "#cfa6ff", "#ff8a7a"].map(c => new THREE.Color(c));
    let m = 0;
    for (let i = 0; i < 150; i++) {
      const d2 = dir();
      if (!clear(d2)) continue;
      onSurface(o, d2, .02, r() * TAU); o.scale.setScalar(.75 + r() * .7); o.updateMatrix();
      petals.setMatrixAt(m, o.matrix); middles.setMatrixAt(m, o.matrix); petals.setColorAt(m, tints[Math.floor(r() * tints.length)]); m++;
    }
    petals.count = middles.count = m;
    const tufts = new THREE.InstancedMesh(new THREE.ConeGeometry(.045, .24, 4).translate(0, .1, 0), toon("#449a69"), 330);
    const at = V();
    for (let i = 0; i < 330; i++) {
      const d2 = dir();
      if (i % 3) d2.copy(at).addScaledVector(dir(), .04).normalize(); else at.copy(d2);
      onSurface(o, d2, 0, r() * TAU); o.scale.set(1, clear(d2) ? .6 + r() * .8 : .001, 1); o.updateMatrix();
      tufts.setMatrixAt(i, o.matrix);
    }
    planet.add(strokes, petals, middles, tufts);
    /* little red mushrooms */
    [[-.22, .2, 1], [-.27, .27, .7], [.27, .12, .9], [.8, .2, 1], [.74, .28, .65], [-.82, .32, .9], [.1, -.62, 1.3], [-.5, -.7, 1]].forEach(([a, b, s]) => {
      const g = new THREE.Group();
      part(tube(.05, .068, .18, 12), "#fff3e0", { p: [0, .09, 0], to: g, ink: .018 });
      part(new THREE.SphereGeometry(.15, 24, 12, 0, TAU, 0, Math.PI / 2), "#ff5d78", { p: [0, .16, 0], to: g, ink: .022 });
      [[.04, .29, .07], [-.08, .26, .05], [.09, .24, -.05], [-.02, .24, .12]].forEach(q => part(sphere(.022, 8, 8), "#ffffff", { p: q, to: g, ink: 0 }));
      onSurface(g, dirAt(a, b), -.02, a * 3); g.scale.setScalar(s);
      planet.add(g);
    });
  }

  /* ---- things that stand on the planet ---- */
  function shadowCap(n, radius) {
    const max = radius / R;
    const m = new THREE.Mesh(new THREE.SphereGeometry(R + .016, 30, 7, 0, TAU, 0, max), new THREE.ShaderMaterial({
      uniforms: { uMax: { value: max } }, transparent: true, depthWrite: false,
      vertexShader: "uniform float uMax; varying float vA; void main(){ vA = 1.0 - clamp(acos(clamp(normalize(position).y, -1.0, 1.0)) / uMax, 0.0, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "varying float vA; void main(){ gl_FragColor = vec4(0.09, 0.21, 0.24, smoothstep(0.0, 0.7, vA) * 0.4); }",
    }));
    m.quaternion.setFromUnitVectors(UP, n);
    m.raycast = () => {};
    planet.add(m);
    return m;
  }
  const props = {};
  function prop(key, side, front, o = {}) {
    const g = new THREE.Group(), inner = new THREE.Group();
    g.add(inner);
    const n = dirAt(side, front), up = n.clone().lerp(UP, o.upright || 0).normalize();
    const fwd = V(0, 0, 1).addScaledVector(up, -up.z).normalize();
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(up, fwd), up, fwd));
    g.position.copy(n).multiplyScalar(R - (o.sink === undefined ? .05 : o.sink));
    g.userData.tag = key;
    planet.add(g);
    return (props[key] = { g, inner, appear: 1, wig: -9, shadow: o.shadow ? shadowCap(n, o.shadow) : null });
  }
  /* a generous invisible shape that is easy to tap with a finger */
  function hitBall(r, p, to) {
    const m = new THREE.Mesh(sphere(r, 10, 8), new THREE.MeshBasicMaterial({ visible: false }));
    m.position.set(...p);
    to.add(m);
  }
  const heartTex = (() => {
    const c = canvas2d(96, 96), g = c.getContext("2d");
    g.translate(48, 50);
    g.beginPath();
    g.moveTo(0, 32);
    g.bezierCurveTo(-10, 22, -40, 6, -38, -12);
    g.bezierCurveTo(-36, -34, -10, -34, 0, -16);
    g.bezierCurveTo(10, -34, 36, -34, 38, -12);
    g.bezierCurveTo(40, 6, 10, 22, 0, 32);
    g.fillStyle = "#ff86ac"; g.strokeStyle = INK; g.lineWidth = 6; g.lineJoin = "round";
    g.fill(); g.stroke();
    return canvasTex(c);
  })();
  const spriteOf = (tex, scale) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    s.scale.setScalar(scale);
    s.raycast = () => {};
    return s;
  };

  /* house */
  const windows = [], smoke = [];
  let flickerAt = -9;
  {
    const h = prop("house", -.5, -.08, { upright: .14, shadow: .95 });
    const g = h.inner;
    part(puffy(roundRect(1.34, 1.06, .2), .8, .12), "#ffeaca", { p: [0, .63, 0], to: g });
    const roof = new THREE.Shape();
    roof.moveTo(-.98, 0); roof.lineTo(-.12, .8); roof.quadraticCurveTo(0, .92, .12, .8); roof.lineTo(.98, 0);
    roof.quadraticCurveTo(1.04, -.09, .9, -.09); roof.lineTo(-.9, -.09); roof.quadraticCurveTo(-1.04, -.09, -.98, 0);
    part(puffy(roof, 1.0, .1), "#ff7d98", { p: [0, 1.22, 0], to: g });
    part(puffy(heartShape(.14), .06, .04), "#fff3e2", { p: [0, 1.55, .63], to: g, ink: .02 });
    const door = new THREE.Shape();
    door.moveTo(-.2, 0); door.lineTo(-.2, .34); door.absarc(0, .34, .2, Math.PI, 0, true); door.lineTo(.2, 0); door.lineTo(-.2, 0);
    part(puffy(door, .05, .035), "#a46bd8", { p: [0, .07, .545], to: g, ink: .024 });
    part(puffy(heartShape(.07), .02, .012), null, { mat: flat("#ffe47e"), p: [0, .47, .615], to: g, ink: 0 });
    part(sphere(.032, 10, 8), "#ffd84d", { p: [.11, .29, .62], to: g, ink: .01 });
    [-1, 1].forEach(s => {
      const pane = part(new THREE.CircleGeometry(.19, 28), null, { mat: new THREE.MeshBasicMaterial({ color: "#ffd66e" }), p: [s * .46, .78, .536], to: g, ink: 0 });
      part(new THREE.TorusGeometry(.19, .04, 10, 30), "#8d5cc0", { p: [s * .46, .78, .545], to: g, ink: .016 });
      part(new THREE.BoxGeometry(.36, .035, .02), "#8d5cc0", { p: [s * .46, .78, .55], to: g, ink: 0 });
      part(new THREE.BoxGeometry(.035, .36, .02), "#8d5cc0", { p: [s * .46, .78, .55], to: g, ink: 0 });
      const warm = glow("#ffbd52", 1.0, .5);
      warm.position.set(s * .46, .78, .66);
      g.add(warm);
      windows.push({ pane, warm });
    });
    part(puffy(roundRect(.2, .42, .05), .18, .04), "#c96a8c", { p: [.52, 1.76, -.12], to: g });
    for (let i = 0; i < 4; i++) { const s = spriteOf(heartTex, .2); g.add(s); smoke.push(s); }
    hitBall(1.05, [0, .9, 0], g);
  }

  /* tree with fairy lights */
  const bulbs = [];
  let twinkleAt = -9, topStar = null;
  {
    const h = prop("tree", .52, -.1, { upright: .1, shadow: .95 });
    const g = h.inner;
    part(tube(.13, .2, .95, 16), "#a5704f", { p: [0, .45, 0], to: g });
    const canopy = [[0, 1.42, 0, .72], [-.5, 1.12, .1, .47], [.5, 1.14, .08, .46], [0, 2.03, 0, .5]];
    canopy.forEach(([x, y, z, r]) => part(sphere(r, 32, 24), "#3fbd95", { p: [x, y, z], to: g }));
    const front = (x, y) => canopy.reduce((z, [a, b, c, r]) => { const k = r * r - (x - a) * (x - a) - (y - b) * (y - b); return k > 0 ? Math.max(z, c + Math.sqrt(k)) : z; }, -9);
    const rows = [[1.02, -.66, .66, 6], [1.45, -.5, .5, 5], [1.92, -.3, .32, 3]];
    let i = 0;
    rows.forEach(([y, a, b, count]) => {
      for (let j = 0; j < count; j++, i++) {
        const x = lerp(a, b, j / (count - 1)), yy = y + Math.sin(j / (count - 1) * Math.PI) * -.13 + .05, z = front(x, yy);
        if (z < -5) continue;
        const color = RAINBOW[i % RAINBOW.length];
        const bulb = part(sphere(.062, 12, 10), null, { mat: new THREE.MeshBasicMaterial({ color }), p: [x, yy, z + .035], to: g, ink: .013 });
        const halo = glow(color, .44, .7);
        halo.position.set(x, yy, z + .09);
        g.add(halo);
        bulbs.push({ bulb, halo, phase: i * 1.9 });
      }
    });
    topStar = new THREE.Group();
    topStar.position.set(0, 2.68, 0);
    part(puffy(starShape(.27, .13), .07, .055), "#ffd84d", { glow: .35, to: topStar });
    const halo = glow("#ffdf6b", 1.3, .55);
    halo.position.z = -.1;
    topStar.add(halo);
    g.add(topStar);
    hitBall(1.0, [0, 1.5, 0], g);
  }

  /* a sign with their name */
  let signTex, signName = "";
  {
    const h = prop("sign", -.49, .65, { upright: .42, shadow: .48 });
    const g = h.inner;
    part(tube(.055, .07, .62, 12), "#a5704f", { p: [0, .3, 0], to: g });
    part(puffy(roundRect(1.18, .6, .14), .07, .05), "#ffd29a", { p: [0, .83, 0], to: g });
    signTex = canvasTex(canvas2d(512, 256));
    decal(signTex, 1.18, .59, { p: [0, .83, .092], to: g });
    hitBall(.65, [0, .75, 0], g);
  }
  function drawSign() {
    const g = signTex.image.getContext("2d");
    g.clearRect(0, 0, 512, 256);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#5d2a68";
    const top = signName ? signName + "\u2019s" : "A tiny";
    let size = 112;
    g.font = `800 ${size}px ${FONT_ROUND}`;
    const w = g.measureText(top).width;
    if (w > 468) size *= 468 / w;
    g.font = `800 ${size}px ${FONT_ROUND}`;
    g.fillText(top, 256, 86);
    g.font = `700 88px ${FONT_CUTE}`;
    g.fillText("planet \u2665", 256, 186);
    signTex.needsUpdate = true;
  }

  /* cake with the new year on top */
  const flames = [];
  let digits = null, cakeYear = 0;
  {
    const h = prop("cake", .45, .56, { upright: .45, shadow: .68 });
    const g = h.inner;
    part(tube(.66, .7, .08, 40), "#cfe0ff", { p: [0, .05, 0], to: g });
    part(tube(.55, .56, .36, 40), "#fff1f5", { p: [0, .27, 0], to: g });
    part(new THREE.TorusGeometry(.525, .065, 12, 40), "#ff8fb5", { p: [0, .45, 0], r: [Math.PI / 2, 0, 0], to: g, ink: .02 });
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; part(oval(.052, .1 + (i % 3) * .03, .052, 12, 10), "#ff8fb5", { p: [Math.cos(a) * .545, .39 - (i % 3) * .022, Math.sin(a) * .545], to: g, ink: .014 }); }
    part(tube(.38, .39, .28, 36), "#ffc6da", { p: [0, .6, 0], to: g });
    part(new THREE.TorusGeometry(.365, .05, 12, 36), "#ffffff", { p: [0, .74, 0], r: [Math.PI / 2, 0, 0], to: g, ink: .016 });
    digits = new THREE.Group();
    g.add(digits);
    hitBall(.75, [0, .6, 0], g);
  }
  function drawCandles(year) {
    cakeYear = year;
    digits.children.slice().forEach(c => { digits.remove(c); disposeTree(c); });
    flames.length = 0;
    String(year).split("").forEach((ch, i) => {
      const x = (i - 1.5) * .2, z = .2 - Math.abs(i - 1.5) * .04;
      const c = canvas2d(96, 128), g = c.getContext("2d");
      g.font = `800 118px ${FONT_ROUND}`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.lineJoin = "round";
      g.lineWidth = 17;
      g.strokeStyle = INK;
      g.strokeText(ch, 48, 70);
      g.fillStyle = RAINBOW[[0, 2, 4, 5][i % 4]];
      g.fillText(ch, 48, 70);
      const dm = decal(canvasTex(c), .25, .33, { p: [x, .93, z], to: digits });
      dm.userData.ownMat = true;
      const f = new THREE.Group();
      f.position.set(x, 1.18, z);
      const fg = glow("#ffab3a", .46, .9);
      fg.userData.ownMat = true;
      f.add(new THREE.Mesh(oval(.033, .064, .033, 10, 10), flat("#fff3ac")), fg);
      digits.add(f);
      flames.push(f);
    });
  }

  /* three presents with a wish in each */
  const gifts = [];
  [[-.2, .8, "#c9a7ff", "#ffe066", .82], [.21, .84, "#8fd6ff", "#ff7fa6", .76], [.67, .3, "#ffb08f", "#7fe0b0", .84]].forEach(([side, front, color, ribbon, s], i) => {
    const p = prop("gift" + i, side, front, { upright: .42, shadow: .42 * s });
    const box = new THREE.Group();
    box.scale.setScalar(s);
    p.inner.add(box);
    part(puffy(roundRect(.5, .46, .06), .5, .05), color, { p: [0, .29, 0], to: box });
    part(new THREE.BoxGeometry(.13, .585, .625), ribbon, { p: [0, .29, 0], to: box, ink: 0 });
    const lid = new THREE.Group();
    lid.position.set(0, .56, 0);
    box.add(lid);
    part(puffy(roundRect(.6, .12, .04), .6, .04), color, { p: [0, .08, 0], to: lid });
    part(new THREE.BoxGeometry(.14, .215, .705), ribbon, { p: [0, .08, 0], to: lid, ink: 0 });
    [-1, 1].forEach(k => part(new THREE.TorusGeometry(.095, .038, 8, 20), ribbon, { p: [k * .085, .24, 0], r: [0, 0, -k * .5], to: lid, ink: .015 }));
    part(sphere(.055, 12, 10), ribbon, { p: [0, .2, .02], to: lid, ink: .013 });
    hitBall(.55 * s, [0, .4, 0], p.inner);
    gifts.push({ p, box, lid, openAt: -99 });
  });

  /* heart balloons */
  const balloons = [];
  [[-2.52, R + 1.62, .9, "#ff6f9c"], [2.56, R + 2.25, .2, "#8fd0ff"]].forEach(([x, y, z, color], i) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.userData.tag = "balloon" + i;
    part(puffy(heartShape(.3), .12, .14), color, { to: g });
    const shine = new THREE.Mesh(oval(.055, .095, .02), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: .8 }));
    shine.position.set(-.15, .12, .212);
    shine.rotation.z = .6;
    g.add(shine);
    const pts = [];
    for (let k = 0; k <= 14; k++) pts.push(V(Math.sin(k * .75) * .06, -.34 - k * .085, 0));
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: "#efe4ff", transparent: true, opacity: .75 }));
    line.raycast = () => {};
    g.add(line);
    hitBall(.55, [0, 0, 0], g);
    planet.add(g);
    balloons.push({ g, x, y, popAt: -99, phase: i * 2.4 });
  });

  /* the friend */
  let buddy = null, buddyKind = "";
  const home = prop("buddy", 0, .5, { upright: .74, shadow: .66, sink: .07 });
  hitBall(1.0, [0, 1.25, 0], home.inner);
  function setBuddy(kind) {
    if (kind === buddyKind) return false;
    if (buddy) {
      home.inner.remove(buddy.root);
      disposeTree(buddy.root);
    }
    buddy = makeBuddy(kind);
    buddyKind = kind;
    buddy.update(clock, 1);
    home.inner.add(buddy.root);
    return true;
  }
  setBuddy("bunny");

  /* flowers that bloom where the ground is touched */
  const planted = [];
  const plantPetalGeo = oval(.1, .032, .066, 12, 8);
  const plantCenterGeo = sphere(.064, 12, 10);
  const plantStemGeo = tube(.018, .022, .2, 6);
  function plant(point) {
    const at = planet.worldToLocal(point.clone()).normalize(), f = new THREE.Group();
    const color = any(["#ff8fb8", "#ffffff", "#ffd54a", "#c79bff", "#ff7a6b", "#7fd3ff"]);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; part(plantPetalGeo, color, { p: [Math.cos(a) * .1, .2, Math.sin(a) * .1], r: [0, -a, 0], to: f, ink: .012 }); }
    part(plantCenterGeo, "#ffb72e", { p: [0, .22, 0], to: f, ink: .012 });
    part(plantStemGeo, "#3f9d68", { p: [0, .1, 0], to: f, ink: 0 });
    onSurface(f, at, -.01, rand() * TAU);
    f.scale.setScalar(.001);
    planet.add(f);
    planted.push({ f, at: clock, s: rr(.9, 1.25) });
    if (planted.length > 40) planet.remove(planted.shift().f);
  }

  /* ---- the sleepy moon ---- */
  const moon = new THREE.Group(), moonBody = new THREE.Group();
  moon.userData.tag = "moon";
  moon.add(moonBody);
  scene.add(moon);
  const moonSleep = new THREE.Group(), moonWake = new THREE.Group(), zs = [];
  let wakeTill = -9;
  {
    const s = new THREE.Shape();
    s.absarc(0, 0, 1, 1.35, -1.35, false);
    s.quadraticCurveTo(-.8, 0, Math.cos(1.35), Math.sin(1.35));
    part(puffy(s, .14, .16, 44), "#ffe288", { glow: .34, to: moonBody, ink: .045 });
    const z = .245, dark = flat("#3b2350");
    [-.8, -.45].forEach(x => {
      const lidArc = new THREE.Mesh(new THREE.TorusGeometry(.095, .022, 8, 18, Math.PI), dark);
      lidArc.position.set(x, .12, z);
      lidArc.rotation.z = Math.PI;
      moonSleep.add(lidArc);
      const eye = new THREE.Mesh(oval(.07, .088, .03), dark);
      eye.position.set(x, .12, z);
      const spark = new THREE.Mesh(sphere(.025, 8, 8), flat("#ffffff"));
      spark.position.set(x + .022, .15, z + .03);
      moonWake.add(eye, spark);
    });
    const smile = new THREE.Mesh(new THREE.TorusGeometry(.085, .022, 8, 18, Math.PI), dark);
    smile.position.set(-.62, -.12, z);
    smile.rotation.z = Math.PI;
    moonBody.add(moonSleep, moonWake, smile);
    [-.9, -.36].forEach((x, i) => {
      const b = new THREE.Mesh(new THREE.CircleGeometry(.09, 18), new THREE.MeshBasicMaterial({ color: "#ff8aa8", transparent: true, opacity: .65, depthWrite: false }));
      b.position.set(x, -.08 - i * .02, z + (i ? .004 : -.01));
      moonBody.add(b);
    });
    const capGeo = new THREE.ConeGeometry(.34, 1.02, 28, 16).translate(0, .51, 0);
    const p = capGeo.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) - .5 * y * y); p.setY(i, y - .2 * y * y * y); }
    capGeo.computeVertexNormals();
    const cap = new THREE.Group();
    part(capGeo, "#9c82ff", { to: cap });
    part(new THREE.TorusGeometry(.32, .075, 10, 30), "#ffffff", { p: [0, .03, 0], r: [Math.PI / 2, 0, 0], to: cap, ink: .025 });
    part(sphere(.14), "#ffffff", { p: [-.56, .8, 0], to: cap, ink: .025 });
    cap.position.set(-.2, .82, .02);
    cap.rotation.z = .5;
    moonBody.add(cap);
    const halo = glow("#ffd98a", 4.8, .34);
    halo.position.set(-.3, 0, -.6);
    moon.add(halo);
    const zc = canvas2d(64, 64), g = zc.getContext("2d");
    g.font = `800 54px ${FONT_ROUND}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.lineWidth = 9;
    g.strokeStyle = INK;
    g.strokeText("z", 32, 34);
    g.fillStyle = "#e8ddff";
    g.fillText("z", 32, 34);
    const zt = canvasTex(zc);
    for (let i = 0; i < 3; i++) { const sp = spriteOf(zt, .4); moon.add(sp); zs.push(sp); }
    hitBall(1.3, [-.3, .1, 0], moon);
  }

  /* ---- little stars with faces ---- */
  const stars = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group(), spin = new THREE.Group();
    g.userData.tag = "star" + i;
    g.add(spin);
    part(puffy(starShape(.9, .5), .12, .14), "#ffd75e", { glow: .32, to: spin, ink: .06 });
    const dark = flat("#3b2350"), z = .215;
    [-1, 1].forEach(s => {
      const e = new THREE.Mesh(oval(.075, .098, .03), dark);
      e.position.set(s * .2, .06, z);
      const w = new THREE.Mesh(sphere(.028, 8, 8), flat("#ffffff"));
      w.position.set(s * .2 + .024, .1, z + .03);
      const b = new THREE.Mesh(new THREE.CircleGeometry(.09, 16), new THREE.MeshBasicMaterial({ color: "#ff8aa8", transparent: true, opacity: .7, depthWrite: false }));
      b.position.set(s * .37, -.1, z + .012);
      spin.add(e, w, b);
    });
    const smile = new THREE.Mesh(new THREE.TorusGeometry(.085, .024, 8, 16, Math.PI), dark);
    smile.position.set(0, -.08, z);
    smile.rotation.z = Math.PI;
    spin.add(smile);
    const halo = glow("#ffe08a", 2.9, .4);
    halo.position.z = -.4;
    g.add(halo);
    hitBall(1.1, [0, 0, 0], g);
    scene.add(g);
    stars.push({ g, spin, spinAt: -9, phase: i * 1.9 });
  }

  /* ---- soft clouds ---- */
  const clouds = [[-4.7, R - .2, -4, 1], [4.9, R + 1.3, -5, .85]].map(([x, y, z, s]) => {
    const g = new THREE.Group();
    [[0, 0, 0, .62], [.62, -.1, .05, .45], [-.6, -.12, 0, .43], [.2, .3, -.05, .43], [-.28, .22, 0, .4]].forEach(([a, b, c, r]) => part(sphere(r, 22, 18), "#c3aef4", { p: [a, b, c], to: g, ink: 0 }));
    g.position.set(x, y, z);
    g.scale.setScalar(s);
    g.userData.x = x;
    scene.add(g);
    return g;
  });

  /* ---- the camera fits the planet into whatever space the words leave free ---- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function frameCamera() {
    const { w, h } = view;
    const hf = Math.max(150, h - view.t - view.b), wf = Math.max(220, w - view.s);
    const y0 = R - 1.4, y1 = R + 3.0, tan = Math.tan(camera.fov * Math.PI / 360);
    const d = Math.max(view.near, (y1 - y0) * h / (2 * tan * hf), view.c * h / (2 * tan * wf));
    const cy = (y0 + y1) / 2, pitch = .14;
    camera.aspect = w / h;
    camera.position.set(0, cy + Math.sin(pitch) * d, Math.cos(pitch) * d);
    camera.lookAt(0, cy, 0);
    camera.setViewOffset(w, h, view.s / 2, h / 2 - (view.t + hf / 2), w, h);
    camera.updateMatrixWorld();
  }
  function aimRay(x, y) {
    ndc.set(x / view.w * 2 - 1, -(y / view.h) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  }
  /* the point in the world behind a spot on the screen, at a given depth */
  function skyPoint(x, y, z = -5) {
    aimRay(x, y);
    const o = ray.ray.origin, d = ray.ray.direction;
    return V().copy(o).addScaledVector(d, (z - o.z) / d.z);
  }
  function placeSky() {
    const { w, t: top } = view, free = w - view.s;
    const unit = skyPoint(0, view.h / 2, -3).distanceTo(skyPoint(w, view.h / 2, -3)) / w;
    const r = clamp(free * .1, 30, 62);
    /* while a name is written in the sky, the moon and the big star tuck themselves into the corners */
    moon.position.copy(skyPoint(r * lerp(1.55, 1.05, duck), lerp(top + r * 1.1 + 6, top - r * .95, duck), -3));
    moon.scale.setScalar(Math.max(.001, r * unit * easeBack(shows.moon) * lerp(1, .6, duck)));
    moon.visible = shows.moon > .001;
    const sr = clamp(free * .042, 13, 26) * unit;
    [[free - lerp(40, 30, duck), top + lerp(34, -36, duck), lerp(1, .75, duck)], [free - 22, top + lerp(122, 146, duck), .7], [28, top + r * 2.6 + 70, .72]].forEach(([x, y, k], i) => {
      const s = stars[i];
      s.g.position.copy(skyPoint(x, y + Math.sin(clock * 1.3 + s.phase) * 5, -3));
      s.g.scale.setScalar(Math.max(.001, sr * k * easeBack(shows.stars)));
      s.g.visible = shows.stars > .001;
    });
  }

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    if (!w || !h) return;
    view.w = w;
    view.h = h;
    renderer.setPixelRatio(basePR);
    renderer.setSize(w, h, false);
    skyU.uAspect.value = w / h;
  }

  /* ---- one step ---- */
  function animate(t, dt) {
    for (const key in props) {
      const p = props[key], a = t - p.wig, s = p.appear >= 1 ? 1 : easeBack(p.appear);
      p.inner.visible = p.appear > .001;
      if (p.shadow) p.shadow.visible = p.inner.visible;
      const jig = a >= 0 && a < 1.3 ? Math.sin(a * 17) * Math.exp(-a * 3.6) : 0;
      p.inner.scale.set(Math.max(.001, s * (1 - jig * .06)), Math.max(.001, s * (1 + jig * .11)), Math.max(.001, s * (1 - jig * .06)));
      p.inner.rotation.z = jig * .09;
    }
    buddy.update(t, dt);

    const lit = t - flickerAt < 1.6 ? (Math.sin((t - flickerAt) * 24) > 0 ? 1 : .25) : 1;
    windows.forEach((w, i) => { w.warm.material.opacity = (.42 + .1 * Math.sin(t * 2.3 + i)) * lit; w.pane.material.color.set(lit < 1 ? "#d99f55" : "#ffd66e"); });
    smoke.forEach((s, i) => {
      const k = (t * .24 + i / smoke.length) % 1;
      s.position.set(.52 + Math.sin(k * 6 + i) * .12 + k * .2, 2.02 + k * 1.0, -.1);
      s.scale.setScalar(.1 + k * .16);
      s.material.opacity = Math.min(1, k * 6) * (1 - smooth(span(k, .6, 1)));
    });
    const fast = t - twinkleAt < 2.5;
    bulbs.forEach((b, i) => {
      const k = .5 + .5 * Math.sin(t * (fast ? 13 : 2.6) + b.phase);
      b.halo.material.opacity = .25 + .65 * k;
      b.bulb.scale.setScalar(.85 + .3 * k);
    });
    topStar.rotation.y = fast ? (t - twinkleAt) * 7 : Math.sin(t * 1.4) * .35;
    flames.forEach((f, i) => f.scale.set(1 - .12 * Math.sin(t * 19 + i * 2), 1 + .2 * Math.sin(t * 13 + i * 3), 1));

    gifts.forEach((g, i) => {
      const a = t - g.openAt;
      let up = 0, tilt = 0, shake = 0;
      if (a >= -.32 && a < 0) shake = Math.sin(a * 45) * .12;
      else if (a >= 0 && a < 3.4) { up = .7 * easeBack(a / .4) + Math.sin(a * 4) * .04; tilt = .75 * easeOut(a / .4); }
      else if (a >= 3.4 && a < 3.8) { const k = 1 - smooth((a - 3.4) / .4); up = .7 * k; tilt = .75 * k; }
      else { const beat = (t + i * 1.9) % 5.7; if (beat < .5) shake = Math.sin(beat * 38) * .07 * (1 - beat * 2); }
      g.lid.position.set(tilt * .34, .56 + up, 0);
      g.lid.rotation.z = -tilt;
      g.box.rotation.z = shake;
    });

    balloons.forEach(b => {
      const a = t - b.popAt, g = b.g;
      let s = 1;
      if (a >= 0 && a < .1) s = 1 + a * 4;
      else if (a >= .1 && a < 4) s = 0;
      else if (a >= 4 && a < 4.7) s = easeBack((a - 4) / .7);
      g.visible = shows.balloons > .001 && s > 0;
      g.scale.setScalar(Math.max(.001, s * easeBack(shows.balloons)));
      g.position.set(b.x + Math.sin(t * .8 + b.phase) * .12, b.y + Math.sin(t * 1.25 + b.phase) * .17, g.position.z);
      g.rotation.z = Math.sin(t * .9 + b.phase) * .13;
    });

    const awake = t < wakeTill;
    moonSleep.visible = !awake;
    moonWake.visible = awake;
    moonBody.rotation.z = Math.sin(t * .7) * .09 + (awake ? Math.sin(t * 9) * .05 : 0);
    zs.forEach((s, i) => {
      const k = (t * .3 + i / 3) % 1;
      s.position.set(.35 + k * 1.1 + Math.sin(k * 7) * .12, .7 + k * .9, .3);
      s.scale.setScalar(.22 + k * .34);
      s.material.opacity = awake ? 0 : Math.min(1, k * 5) * (1 - smooth(span(k, .65, 1)));
    });
    stars.forEach(s => {
      const a = t - s.spinAt;
      s.spin.rotation.y = a >= 0 && a < 1.1 ? easeInOutTurn(a / 1.1) * TAU * 2 : 0;
      s.spin.rotation.z = Math.sin(t * 1.1 + s.phase) * .18;
    });
    clouds.forEach((c, i) => (c.position.x = c.userData.x + Math.sin(t * .13 + i * 2.2) * .7));
    planted.forEach(p => p.f.scale.setScalar(Math.max(.001, p.s * easeBack((t - p.at) / .55))));
  }
  const easeInOutTurn = k => (k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

  function update(t, dt) {
    clock = t;
    inkTime.value = t;
    skyU.uTime.value = t;
    skyU.uFlash.value *= Math.exp(-dt * 6);
    const k = Math.min(1, dt * 4);
    view.t += (view.top - view.t) * k;
    view.b += (view.bottom - view.b) * k;
    view.s += (view.side - view.s) * k;
    view.c += (view.cw - view.c) * k;
    duck += ((t < duckTill ? 1 : 0) - duck) * Math.min(1, dt * 3.5);
    if (!view.held) {
      view.yaw += view.vyaw * dt;
      view.vyaw *= Math.exp(-dt * 2.6);
      view.idle += dt;
      if (view.idle > 2.5) view.yaw += (Math.round(view.yaw / TAU) * TAU - view.yaw) * Math.min(1, dt * 1.8);
    }
    planet.rotation.y = view.yaw + view.intro;
    planet.visible = shows.planet > .001;
    planet.scale.setScalar(Math.max(.001, easeBack(shows.planet)));
    frameCamera();
    animate(t, dt);
    placeSky();
  }
  function render() {
    if (lost) return;
    renderer.render(scene, camera);
  }

  /* ---- what the rest of the page asks for ---- */
  const tmp = V();
  function project(v) {
    tmp.copy(v).project(camera);
    return [(tmp.x + 1) / 2 * view.w, (1 - tmp.y) / 2 * view.h];
  }
  function anchor(key, out = V()) {
    if (key === "buddy") return buddy.head.getWorldPosition(out);
    if (key === "bubble") { buddy.head.getWorldPosition(out); out.y += 1.2; return out; }
    if (key === "sparkler") return buddy.tip(out);
    if (key === "cake") return props.cake.inner.localToWorld(out.set(0, 1.2, 0));
    if (key === "chimney") return props.house.inner.localToWorld(out.set(.52, 2.1, 0));
    if (key === "moon") return moon.localToWorld(out.set(-.4, -1.2, .3));
    if (props[key]) return props[key].inner.localToWorld(out.set(0, .75, 0));
    return out;
  }
  const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  function pick(x, y) {
    aimRay(x, y);
    for (const hit of ray.intersectObjects([planet, moon].concat(stars.map(s => s.g)), true)) {
      if (hit.object.userData.ink || !shown(hit.object)) continue;
      let o = hit.object;
      while (o && !o.userData.tag) o = o.parent;
      return { tag: o ? o.userData.tag : "ground", point: hit.point.clone() };
    }
    return null;
  }
  /* a small portrait of each friend, rendered offscreen so Android/iOS readback is never blank */
  function icon(kind, size = 160) {
    const s = new THREE.Scene(), b = makeBuddy(kind), cam = new THREE.PerspectiveCamera(26, 1, .1, 40);
    b.wave(0, 1);
    b.update(.3, 1);
    b.root.rotation.y = -.1;
    s.add(lights(), b.root);
    cam.position.set(0, 1.7, 6.5);
    cam.lookAt(0, 1.52, 0);
    const prevTarget = renderer.getRenderTarget();
    const rt = new THREE.WebGLRenderTarget(size, size, {
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
    });
    const c = canvas2d(size, size);
    try {
      renderer.setRenderTarget(rt);
      renderer.clear(true, true, false);
      renderer.render(s, cam);
      const px = new Uint8Array(size * size * 4);
      renderer.readRenderTargetPixels(rt, 0, 0, size, size, px);
      const ctx = c.getContext("2d"), img = ctx.createImageData(size, size), out = img.data;
      const row = size * 4;
      for (let y = 0; y < size; y++) {
        const src = (size - 1 - y) * row, dst = y * row;
        out.set(px.subarray(src, src + row), dst);
      }
      ctx.putImageData(img, 0, 0);
    } finally {
      renderer.setRenderTarget(prevTarget);
      rt.dispose();
      disposeTree(b.root);
    }
    return c;
  }
  /* the planet painted at a fixed tall size, for the picture to keep */
  function snapshot(W, H, o, prepare) {
    const keep = Object.assign({}, view), ratio = renderer.getPixelRatio(), size0 = renderer.getSize(new THREE.Vector2());
    Object.assign(view, { w: W, h: H, t: o.top, b: o.bottom, s: 0, c: o.cw, near: o.near || 19 });
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    skyU.uAspect.value = W / H;
    planet.rotation.y = 0;
    frameCamera();
    /* sizes in this picture are in its own dots, so the sky things are placed by hand */
    const unit = skyPoint(0, H / 2, -3).distanceTo(skyPoint(W, H / 2, -3)) / W;
    moon.position.copy(skyPoint(150, o.moonY || 150, -3));
    moon.scale.setScalar(95 * unit);
    [[960, 110, 40], [1010, 520, 30], [70, 560, 32]].forEach(([x, y, r], i) => { stars[i].g.position.copy(skyPoint(x, y, -3)); stars[i].g.scale.setScalar(r * unit); });
    buddy.wave(clock, 1);
    buddy.update(clock, 1);
    if (prepare) prepare();
    render();
    try { renderer.getContext().finish(); } catch (e) { /* best-effort flush */ }
    const c = canvas2d(W, H);
    c.getContext("2d").drawImage(renderer.domElement, 0, 0);
    Object.assign(view, keep);
    renderer.setPixelRatio(ratio);
    renderer.setSize(size0.x, size0.y, false);
    skyU.uAspect.value = view.w / view.h;
    planet.rotation.y = view.yaw + view.intro;
    frameCamera();
    placeSky();
    return c;
  }

  resize();
  window.addEventListener("resize", resize);
  drawSign();
  drawCandles(yearNow());

  return {
    R, scene, camera, renderer, view, resize, update, render, project, anchor, pick, skyPoint, icon, snapshot, setBuddy, plant,
    get buddyKind() { return buddyKind; },
    insets(top, bottom, side, cw) { view.top = top; view.bottom = bottom; view.side = side; view.cw = cw; },
    jump() { view.t = view.top; view.b = view.bottom; view.s = view.side; view.c = view.cw; },
    appear(key, v) { if (key in shows) shows[key] = v; else if (props[key]) props[key].appear = v; },
    intro(a) { view.intro = a; },
    setCard(name, year) { signName = name; drawSign(); if (year !== cakeYear) drawCandles(year); },
    redraw() { drawSign(); drawCandles(cakeYear); },
    poke(key) { if (props[key]) props[key].wig = clock; },
    hop() { buddy.hop(clock); home.wig = -9; },
    wave(d) { buddy.wave(clock, d); buddy.happy(clock, d * .5); },
    flicker() { flickerAt = clock; },
    twinkle() { twinkleAt = clock; },
    wakeMoon(d) { wakeTill = clock + d; },
    duck(d) { duckTill = d > 0 ? clock + d : -9; },
    /* a slow phone gets fewer dots, so that the show still moves at its own speed */
    lighten() { if (basePR <= 1) return; basePR = Math.max(1, basePR - .35); resize(); },
    spinStar(i) { if (stars[i]) stars[i].spinAt = clock; },
    openGift(i) { const g = gifts[i]; if (!g || (clock - g.openAt < 3.4)) return false; g.openAt = clock + .32; return true; },
    popBalloon(i) { const b = balloons[i]; if (b && clock - b.popAt > 4.7) { b.popAt = clock; return true; } return false; },
    flash(a) { skyU.uFlash.value = Math.min(.12, skyU.uFlash.value + a); },
    hold(on) { view.held = on; if (on) view.vyaw = 0; view.idle = 0; },
    drag(dx, dt) { view.yaw += dx * .008; view.vyaw = clamp(dx * .008 / Math.max(dt, .016), -7, 7); view.idle = 0; },
  };
})();
