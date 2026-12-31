/* ---------- the little friend who lives on the planet ---------- */
const BUDDIES = [
  { id: "bunny", name: "Bunny" },
  { id: "kitty", name: "Kitty" },
  { id: "panda", name: "Panda" },
  { id: "puppy", name: "Puppy" },
  { id: "penguin", name: "Penguin" },
];

const COATS = {
  bunny: { fur: "#fff1ec", belly: "#ffffff", inner: "#ffa9c2", paw: "#fff1ec", foot: "#ffdbe5", hat: ["#6fc4ff", "#ffffff"], pom: "#ffd84d", at: [0, .53, .3, 0, .72] },
  kitty: { fur: "#ffb05c", belly: "#fff0da", inner: "#ff8fa8", paw: "#ffc88a", foot: "#fff0da", hat: ["#ab8bff", "#ffffff"], pom: "#ff7fa6", at: [-.04, .6, .1, .22, .9] },
  panda: { fur: "#fffaf4", belly: "#fffaf4", inner: "#40325c", paw: "#40325c", foot: "#40325c", hat: ["#ff7fa6", "#ffe1ea"], pom: "#6fc4ff", at: [-.1, .6, .1, .24, .92] },
  puppy: { fur: "#efbc76", belly: "#fff1d6", inner: "#ae7040", paw: "#efbc76", foot: "#fff1d6", hat: ["#56cd94", "#ffffff"], pom: "#ffd84d", at: [-.14, .59, .1, .3, .9] },
  penguin: { fur: "#4b5590", belly: "#fffaf4", inner: "#ff9d3c", paw: "#4b5590", foot: "#ff9d3c", hat: ["#ffd24d", "#ff7fa6"], pom: "#ffffff", at: [-.16, .58, .08, .34, .9] },
};

const hatMatCache = new Map();
function hatMat(colors) {
  const key = colors.join("|");
  let m = hatMatCache.get(key);
  if (!m) {
    m = new THREE.MeshToonMaterial({ map: hatTex(colors), gradientMap: ramp() });
    hatMatCache.set(key, m);
  }
  return m;
}
let BLUSH_MAT = null;
function blushMat() {
  if (!BLUSH_MAT) BLUSH_MAT = new THREE.MeshBasicMaterial({ color: "#ff7fa8", transparent: true, opacity: .62, depthWrite: false });
  return BLUSH_MAT;
}
function hatTex(colors) {
  const c = canvas2d(128, 128), g = c.getContext("2d");
  g.fillStyle = colors[0];
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = colors[1];
  g.lineWidth = 15;
  for (let x = -128; x < 256; x += 42) { g.beginPath(); g.moveTo(x, 140); g.lineTo(x + 110, -12); g.stroke(); }
  return canvasTex(c);
}

function makeBuddy(kind) {
  const C = COATS[kind] || COATS.bunny;
  const dark = "#251838";
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  part(oval(.5, .52, .44), C.fur, { p: [0, .58, 0], to: body });
  part(oval(.33, .36, .15), C.belly, { p: [0, .52, .33], to: body, ink: 0 });
  [-1, 1].forEach(s => part(oval(.18, .12, .23), C.foot, { p: [s * .25, .1, .17], to: body }));

  /* the head, and a way to stick things onto its round surface */
  const head = new THREE.Group();
  head.position.set(0, 1.4, .03);
  body.add(head);
  const HX = .74, HY = .65, HZ = .63;
  part(oval(HX, HY, HZ, 40, 30), C.fur, { to: head, ink: .036 });
  const onHead = (x, y) => V(x, y, HZ * Math.sqrt(Math.max(.02, 1 - (x * x) / (HX * HX) - (y * y) / (HY * HY))));
  const stick = (obj, x, y, out = 0) => {
    const p = onHead(x, y), n = V(p.x / (HX * HX), p.y / (HY * HY), p.z / (HZ * HZ)).normalize();
    obj.position.copy(p).addScaledVector(n, out);
    obj.quaternion.setFromUnitVectors(V(0, 0, 1), n);
    head.add(obj);
    return obj;
  };
  const dot = (geo, color, p, to) => { const m = new THREE.Mesh(geo, flat(color)); m.position.set(...p); to.add(m); return m; };

  /* patches that sit under the eyes */
  if (kind === "panda") {
    [-1, 1].forEach(s => {
      const g = new THREE.Group();
      part(oval(.18, .22, .07), C.inner, { to: g, ink: 0 });
      stick(g, s * .27, -.04, -.03).rotateZ(s * .5);
    });
  }
  if (kind === "puppy") {
    const g = new THREE.Group();
    part(oval(.2, .21, .05), C.inner, { to: g, ink: 0 });
    stick(g, .27, -.02, -.025);
  }
  const lift = kind === "penguin" ? .042 : kind === "panda" ? .028 : -.008;
  if (kind === "penguin") {
    [-1, 1].forEach(s => { const g = new THREE.Group(); part(oval(.3, .33, .1), C.belly, { to: g, ink: 0 }); stick(g, s * .17, -.07, -.06); });
  }

  /* big shiny eyes, and the closed happy ones */
  const eyes = [-1, 1].map(s => {
    const e = new THREE.Group();
    if (kind === "panda") dot(oval(.112, .128, .035), "#ffffff", [0, 0, 0], e);
    const k = kind === "panda" ? .76 : 1;
    dot(oval(.098 * k, .118 * k, .055), dark, [0, 0, kind === "panda" ? .018 : 0], e);
    dot(sphere(.036 * k, 12, 10), "#ffffff", [.028 * k, .044 * k, .056], e);
    dot(sphere(.017 * k, 10, 8), "#ffffff", [-.03 * k, -.04 * k, .056], e);
    return stick(e, s * .265, -.03, lift);
  });
  const smiles = [-1, 1].map(s => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.TorusGeometry(.085, .026, 8, 18, Math.PI), flat(dark)));
    g.visible = false;
    return stick(g, s * .265, -.05, lift + .05);
  });

  [-1, 1].forEach(s => {
    const b = new THREE.Mesh(new THREE.CircleGeometry(.1, 24), blushMat());
    b.scale.set(1.35, .82, 1);
    stick(b, s * .455, -.21, kind === "penguin" ? .06 : .018);
  });

  /* nose and mouth */
  const arc = (x, y, r, out) => {
    const g = new THREE.Group(), t = new THREE.Mesh(new THREE.TorusGeometry(r, .016, 8, 18, Math.PI), flat(dark));
    t.rotation.z = Math.PI;
    g.add(t);
    return stick(g, x, y, out);
  };
  const nose = (rx, ry, color, y, out = .022) => { const g = new THREE.Group(); part(oval(rx, ry, .035), color, { to: g, ink: 0 }); return stick(g, 0, y, out); };
  if (kind === "bunny" || kind === "kitty") {
    nose(.052, .036, "#ff6f95", -.14);
    arc(-.042, -.2, .042, .022);
    arc(.042, -.2, .042, .022);
    if (kind === "bunny") [-1, 1].forEach(s => { const g = new THREE.Group(); part(new THREE.BoxGeometry(.046, .058, .022), "#ffffff", { to: g, ink: .01 }); stick(g, s * .026, -.272, .014); });
    if (kind === "kitty") {
      [-1, 1].forEach(s => [0, 1, 2].forEach(i => {
        const w = new THREE.Mesh(tube(.009, .006, .3, 6), flat("#7a4a3a"));
        w.position.set(s * .72, -.15 - i * .075, .36);
        w.rotation.z = Math.PI / 2 + s * (.14 - i * .14);
        w.rotation.y = -s * .25;
        head.add(w);
      }));
    }
  } else if (kind === "panda") {
    nose(.072, .046, dark, -.16);
    arc(-.045, -.235, .044, .022);
    arc(.045, -.235, .044, .022);
  } else if (kind === "puppy") {
    part(oval(.27, .18, .17), C.belly, { p: [0, -.21, .52], to: head, ink: 0 });
    part(oval(.09, .064, .06), dark, { p: [0, -.13, .69], to: head, ink: 0 });
    [-1, 1].forEach(s => { const t = new THREE.Mesh(new THREE.TorusGeometry(.05, .016, 8, 16, Math.PI), flat(dark)); t.position.set(s * .05, -.225, .69); t.rotation.z = Math.PI; head.add(t); });
    part(oval(.055, .068, .026), "#ff7b96", { p: [0, -.31, .665], to: head, ink: .012 });
  } else {
    const beak = part(new THREE.ConeGeometry(.12, .22, 20), "#ff9d3c", { p: [0, -.15, HZ + .08], to: head, ink: .018 });
    beak.rotation.x = Math.PI / 2;
    beak.scale.set(1.25, 1, .72);
  }

  /* ears */
  const ears = [];
  [-1, 1].forEach((s, i) => {
    const ear = new THREE.Group();
    if (kind === "bunny") {
      ear.position.set(s * .27, .5, -.06);
      ear.userData.rest = -s * (i ? .56 : .14);
      part(oval(.155, .47, .095), C.fur, { p: [0, .37, 0], to: ear });
      part(oval(.08, .35, .045), C.inner, { p: [0, .37, .068], to: ear, ink: 0 });
    } else if (kind === "kitty") {
      ear.position.set(s * .45, .52, -.02);
      ear.userData.rest = -s * .58;
      part(new THREE.ConeGeometry(.24, .42, 26), C.fur, { p: [0, .06, 0], to: ear });
      part(new THREE.ConeGeometry(.13, .26, 20), C.inner, { p: [0, .06, .085], to: ear, ink: 0 });
    } else if (kind === "panda") {
      ear.position.set(s * .53, .48, -.05);
      ear.userData.rest = 0;
      part(sphere(.215), C.inner, { to: ear });
    } else if (kind === "puppy") {
      ear.position.set(s * .6, .34, .02);
      ear.userData.rest = s * .42;
      part(oval(.19, .38, .12), C.inner, { p: [s * .06, -.22, 0], to: ear });
    } else return;
    ear.rotation.z = ear.userData.rest;
    head.add(ear);
    ears.push(ear);
  });
  if (kind === "penguin") [-1, 0, 1].forEach(i => part(oval(.04, .12, .04), C.fur, { p: [i * .06 + .1, HY + .05, 0], r: [0, 0, -i * .5 - .2], to: head }));

  /* a party hat */
  const hat = new THREE.Group();
  const cone = new THREE.Mesh(new THREE.ConeGeometry(.25, .52, 32), hatMat(C.hat));
  cone.position.y = .26;
  addInk(cone, .028);
  hat.add(cone);
  part(new THREE.TorusGeometry(.235, .038, 10, 30), C.pom, { p: [0, .025, 0], r: [Math.PI / 2, 0, 0], to: hat, ink: .018 });
  part(sphere(.1), C.pom, { p: [0, .55, 0], to: hat, ink: .024 });
  const [hx, hy, hz, tilt, size] = C.at;
  hat.position.set(hx, hy, hz);
  hat.rotation.set(.08, 0, tilt);
  hat.scale.setScalar(size);
  head.add(hat);

  /* arms: one waves, one holds a sparkler */
  const arms = [-1, 1].map(s => {
    const a = new THREE.Group();
    a.position.set(s * .43, .9, .08);
    part(kind === "penguin" ? oval(.1, .33, .18) : oval(.14, .28, .14), C.paw, { p: [0, -.21, 0], to: a });
    a.rotation.z = s * .45;
    body.add(a);
    return a;
  });
  const wand = new THREE.Group();
  wand.position.set(-.02, -.42, .1);
  wand.rotation.set(.25, 0, .82);
  part(tube(.017, .017, .56, 8).translate(0, .26, 0), "#e6e3f5", { to: wand, ink: .012 });
  const tip = new THREE.Object3D();
  tip.position.y = .57;
  const shine = glow("#ffe29a", .5, .95);
  shine.userData.ownMat = true;
  tip.add(shine);
  wand.add(tip);
  arms[0].add(wand);

  /* tails, bows and scarves */
  let tail = null;
  if (kind === "bunny") part(sphere(.2), "#ffffff", { p: [.4, .34, -.3], to: body });
  if (kind === "kitty") {
    tail = new THREE.Group();
    tail.position.set(.28, .3, -.3);
    const curve = new THREE.CatmullRomCurve3([V(0, 0, 0), V(.45, 0, .03), V(.62, .36, .08), V(.46, .72, .12)]);
    part(new THREE.TubeGeometry(curve, 26, .09, 10), C.fur, { to: tail });
    part(sphere(.09, 14, 12), C.belly, { p: [.46, .72, .12], to: tail });
    body.add(tail);
  }
  if (kind === "puppy") {
    tail = new THREE.Group();
    tail.position.set(.32, .42, -.3);
    tail.userData.rest = -.95;
    part(oval(.09, .26, .09), C.fur, { p: [0, .22, 0], to: tail });
    tail.rotation.z = -.95;
    body.add(tail);
  }
  if (kind === "bunny" || kind === "kitty") {
    const bow = kind === "bunny" ? "#ff6f9c" : "#ff5468";
    [-1, 1].forEach(s => part(new THREE.ConeGeometry(.11, .2, 16), bow, { p: [s * .11, .9, .46], r: [0, 0, s * Math.PI / 2], to: body, ink: .02 }));
    part(sphere(.062), bow, { p: [0, .9, .48], to: body, ink: .018 });
  }
  if (kind === "penguin") {
    part(new THREE.TorusGeometry(.39, .095, 12, 36), "#ff5a7c", { p: [0, .94, .03], r: [Math.PI / 2, 0, 0], to: body });
    part(oval(.1, .25, .06), "#ff5a7c", { p: [.24, .72, .45], r: [0, 0, .24], to: body });
  }

  let blinkAt = rr(1, 3), hopAt = -9, happyTill = 0, waveTill = 0;
  return {
    kind, root, head,
    hop(t) { hopAt = t; happyTill = t + 1.5; waveTill = t + 2.2; },
    happy(t, d) { happyTill = t + d; },
    wave(t, d) { waveTill = t + d; },
    tip: out => tip.getWorldPosition(out),
    update(t, dt) {
      const br = Math.sin(t * 3.1);
      let y = 0, sx = 1 + br * .012, sy = 1 - br * .017;
      const h = t - hopAt;
      if (h >= 0 && h < .98) {
        if (h < .14) { const k = Math.sin(h / .14 * Math.PI / 2); sy *= 1 - .22 * k; sx *= 1 + .14 * k; }
        else if (h < .7) { const k = (h - .14) / .56; y = Math.sin(k * Math.PI) * .95; const st = Math.sin(k * Math.PI * 2); sy *= 1 + .1 * Math.abs(st); sx *= 1 - .06 * Math.abs(st); }
        else { const k = Math.sin((h - .7) / .28 * Math.PI); sy *= 1 - .18 * k; sx *= 1 + .12 * k; }
      }
      body.position.y = y;
      body.scale.set(sx, sy, sx);
      head.rotation.set(Math.sin(t * .9) * .03, Math.sin(t * .73) * .13, Math.sin(t * 1.25) * .085);
      let open = 1;
      const b = t - blinkAt;
      if (b > 0) { if (b < .16) open = Math.abs(b - .08) / .08; else blinkAt = t + rr(1.8, 4.2); }
      const happy = t < happyTill;
      eyes.forEach(e => { e.visible = !happy; e.scale.y = Math.max(.12, open); });
      smiles.forEach(m => (m.visible = happy));
      const waving = t < waveTill || t % 7 > 5.3;
      const goal = waving ? 2.45 + Math.sin(t * 11) * .36 : .45 + Math.sin(t * 2.2) * .05;
      arms[1].rotation.z += (goal - arms[1].rotation.z) * Math.min(1, dt * 11);
      arms[0].rotation.z = -.5 + Math.sin(t * 2.6) * .07;
      shine.material.opacity = .6 + .4 * Math.abs(Math.sin(t * 17));
      ears.forEach((e, i) => (e.rotation.z = e.userData.rest + Math.sin(t * 2.1 + i * 2) * (kind === "panda" ? 0 : .035) + (y ? Math.sin(y * 3) * .12 * (i ? -1 : 1) : 0)));
      if (tail) {
        if (kind === "puppy") tail.rotation.z = tail.userData.rest + Math.sin(t * (happy ? 22 : 9)) * .3;
        else tail.rotation.z = Math.sin(t * 2.4) * .14;
      }
    },
  };
}
