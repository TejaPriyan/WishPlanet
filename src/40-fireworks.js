/* ---------- fireworks, confetti, and a name written in the sky ---------- */
const FX = (() => {
  if (!World) return null;
  const { scene, camera, renderer } = World;
  const uPx = { value: 800 };

  /* four little pictures side by side: glow, heart, sparkle, paper */
  const atlas = (() => {
    const c = canvas2d(256, 64), g = c.getContext("2d");
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 31);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(.3, "rgba(255,255,255,.92)");
    gr.addColorStop(.56, "rgba(255,255,255,.28)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = "#fff";
    g.beginPath();
    g.moveTo(96, 57);
    g.bezierCurveTo(88, 50, 68, 39, 69, 25);
    g.bezierCurveTo(70, 9, 89, 8, 96, 22);
    g.bezierCurveTo(103, 8, 122, 9, 123, 25);
    g.bezierCurveTo(124, 39, 104, 50, 96, 57);
    g.fill();
    g.beginPath();
    g.moveTo(160, 2);
    g.quadraticCurveTo(164, 28, 190, 32);
    g.quadraticCurveTo(164, 36, 160, 62);
    g.quadraticCurveTo(156, 36, 130, 32);
    g.quadraticCurveTo(156, 28, 160, 2);
    g.fill();
    g.fillRect(200, 19, 48, 26);
    const t = new THREE.CanvasTexture(c);
    t.minFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    return t;
  })();

  function system(N, blending, order) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(N * 3), tint = new Float32Array(N * 4), look = new Float32Array(N * 3);
    const attr = (a, n) => new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage);
    const aPos = attr(pos, 3), aTint = attr(tint, 4), aLook = attr(look, 3);
    geo.setAttribute("position", aPos);
    geo.setAttribute("tint", aTint);
    geo.setAttribute("look", aLook);
    const pts = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: { uPx, uMap: { value: atlas } }, transparent: true, depthWrite: false, blending,
      vertexShader: `
        attribute vec4 tint; attribute vec3 look; uniform float uPx; varying vec4 vTint; varying vec2 vLook;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = look.x * uPx / max(1.0, -mv.z);
          vTint = tint; vLook = look.yz;
        }`,
      fragmentShader: `
        uniform sampler2D uMap; varying vec4 vTint; varying vec2 vLook;
        void main(){
          vec2 p = gl_PointCoord - 0.5;
          float c = cos(vLook.y), s = sin(vLook.y);
          p = mat2(c, -s, s, c) * p + 0.5;
          if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) discard;
          gl_FragColor = vec4(vTint.rgb, vTint.a * texture2D(uMap, vec2((p.x + vLook.x) * 0.25, 1.0 - p.y)).a);
        }`,
    }));
    pts.frustumCulled = false;
    pts.renderOrder = order;
    scene.add(pts);
    const list = new Array(N).fill(null);
    let next = 0;
    return {
      add(p) { list[next] = p; next = (next + 1) % N; },
      clear() { list.fill(null); },
      step(dt, time) {
        for (let i = 0; i < N; i++) {
          const p = list[i], i3 = i * 3;
          if (!p) { look[i3] = 0; continue; }
          p.a += dt;
          if (p.a >= p.l) { list[i] = null; look[i3] = 0; continue; }
          if (p.a < 0) { look[i3] = 0; continue; }
          if (p.hold && p.a < p.hold) {
            const e = easeOut(p.a / p.go);
            p.x = lerp(p.sx, p.tx, e);
            p.y = lerp(p.sy, p.ty, e);
          } else {
            const k = Math.exp(-p.d * dt);
            p.vy -= p.g * dt;
            p.vx *= k; p.vy *= k; p.vz *= k;
            p.x += (p.vx + (p.fl ? Math.sin(p.a * 8 + p.tw) * p.fl : 0)) * dt;
            p.y += p.vy * dt;
            p.z += p.vz * dt;
          }
          let al = Math.min(1, (p.l - p.a) / p.fade) * (p.al || 1);
          if (p.tk) al *= 1 - p.tk * (.5 + .5 * Math.sin(time * p.tf + p.tw));
          pos[i3] = p.x; pos[i3 + 1] = p.y; pos[i3 + 2] = p.z;
          tint[i * 4] = p.r; tint[i * 4 + 1] = p.gr; tint[i * 4 + 2] = p.b; tint[i * 4 + 3] = al;
          look[i3] = p.s; look[i3 + 1] = p.k; look[i3 + 2] = p.rot ? p.rot + p.a * p.spin : 0;
        }
        aPos.needsUpdate = aTint.needsUpdate = aLook.needsUpdate = true;
      },
    };
  }
  const sparks = system(4200, THREE.AdditiveBlending, 12), bits = system(700, THREE.NormalBlending, 11);

  const col = new THREE.Color();
  const rgb = hex => { col.set(hex); return { r: col.r, gr: col.g, b: col.b }; };
  const spark = (color, o) => sparks.add(Object.assign({ a: 0, l: 1, vx: 0, vy: 0, vz: 0, g: 0, d: 0, s: .2, k: 0, fade: .5 }, rgb(color), o));
  const bit = (color, o) => bits.add(Object.assign({ a: 0, l: 1.5, vx: 0, vy: 0, vz: 0, g: 0, d: 1, s: .2, k: 3, fade: .5, tw: rand() * TAU }, rgb(color), o));
  const around = () => { const z = rand() * 2 - 1, a = rand() * TAU, s = Math.sqrt(1 - z * z); return [Math.cos(a) * s, Math.sin(a) * s, z]; };

  /* n points spread along a closed line */
  function along(corners, n) {
    const len = corners.map((p, i) => { const q = corners[(i + 1) % corners.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]); });
    const total = len.reduce((a, b) => a + b, 0), out = [];
    let i = 0, used = 0;
    for (let k = 0; k < n; k++) {
      const at = k / n * total;
      while (used + len[i] < at) { used += len[i]; i++; }
      const t = (at - used) / len[i], a = corners[i], b = corners[(i + 1) % corners.length];
      out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), 0]);
    }
    return out;
  }
  function shapeOf(shape, n) {
    if (shape === "heart") return Array.from({ length: n }, (_, i) => { const t = i / n * TAU; return [Math.pow(Math.sin(t), 3) * 1.12, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 14 + .1, 0]; });
    if (shape === "star") return along(Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? .52 : 1.2; return [Math.cos(a) * k, Math.sin(a) * k]; }), n);
    if (shape === "ring") return Array.from({ length: n }, (_, i) => [Math.cos(i / n * TAU), Math.sin(i / n * TAU), 0]);
    if (shape === "smile") {
      const out = shapeOf("ring", Math.round(n * .58));
      for (let i = 0; i < n * .1; i++) {
        const a = rand() * TAU, k = Math.sqrt(rand()) * .1;
        out.push([-.34 + Math.cos(a) * k, .3 + Math.sin(a) * k * 1.5, 0], [.34 + Math.cos(a) * k, .3 + Math.sin(a) * k * 1.5, 0]);
      }
      for (let i = 0, m = Math.round(n * .22); i < m; i++) { const a = lerp(Math.PI * 1.18, Math.PI * 1.82, i / (m - 1)); out.push([Math.cos(a) * .62, Math.sin(a) * .62, 0]); }
      return out;
    }
    return Array.from({ length: n }, () => { const d = around(), k = rr(.7, 1.05); return [d[0] * k, d[1] * k, d[2] * k]; });
  }

  function burst(at, o = {}) {
    const shape = o.shape || "ball", round = shape === "ball";
    const radius = o.radius || 1.5, drag = 2.7, speed = radius * drag;
    const first = shape === "smile" ? "#ffe066" : shape === "heart" ? "#ff6f9c" : o.color || any(RAINBOW), second = any(RAINBOW);
    const x = at.x, y = at.y, z = at.z;
    shapeOf(shape, o.n || (round ? 120 : 96)).forEach((d, i) => {
      const j = rr(.97, 1.03);
      spark(round && i % 3 === 0 ? second : first, { l: rr(1.4, 2), x, y, z, vx: d[0] * speed * j, vy: d[1] * speed * j, vz: d[2] * speed * j, g: .5, d: drag, s: .26, tk: .35, tf: 21, tw: rand() * TAU, fade: .85 });
    });
    /* late twinkles in the middle (left out of still pictures, where they would sit in a lump) */
    for (let i = 0; i < (o.core === false ? 0 : 8); i++) {
      const v = around();
      spark("#fff4d2", { a: -rr(.05, .35), l: rr(.7, 1.2), x, y, z, vx: v[0] * speed * .9, vy: v[1] * speed * .9, vz: v[2] * speed * .9, g: .8, d: drag, s: rr(.22, .4), k: 2, tk: .6, tf: 17, tw: rand() * TAU });
    }
    spark(first, { l: .4, x, y, z, s: radius * 3, fade: .4, al: .3 });
    World.flash(.045);
    if (!o.quiet) Sound.boom();
  }

  const rockets = [];
  function rocket(to, o = {}) {
    rockets.push({ from: V(to.x + rr(-1.1, 1.1), to.y - rr(3.4, 4.4), to.z), to: to.clone(), t: 0, dur: rr(.55, .75), o });
    if (!o.quiet) Sound.whistle();
  }

  /* the letters of a name, each made of many small lights */
  function word(text, center, width, o = {}) {
    const c = canvas2d(960, 260), g = c.getContext("2d", { willReadFrequently: true });
    g.textAlign = "center";
    g.textBaseline = "middle";
    let size = 190;
    g.font = `800 ${size}px ${FONT_ROUND}`;
    let w = g.measureText(text).width;
    if (w > 920) { size *= 920 / w; g.font = `800 ${size}px ${FONT_ROUND}`; w = 920; }
    g.fillStyle = "#fff";
    g.fillText(text, 480, 138);
    const data = g.getImageData(0, 0, 960, 260).data;
    let area = 0;
    for (let i = 3; i < data.length; i += 16) if (data[i] > 128) area += 4;
    const gap = Math.max(6, Math.sqrt(area / 640)), unit = width / Math.max(w, 460), life = o.life || 4.6;
    const safeW = Math.max(1, w);
    let row = 0;
    for (let py = gap / 2; py < 260; py += gap * .92, row++) {
      for (let px = gap / 2 + (row % 2) * gap / 2; px < 960; px += gap) {
        if (data[((py | 0) * 960 + (px | 0)) * 4 + 3] < 128) continue;
        const hue = RAINBOW[Math.floor(clamp((px - 480 + w / 2) / safeW, 0, .999) * RAINBOW.length)];
        spark(hue, {
          a: -rr(0, .2), l: life, go: .85, hold: life - 1.3, sx: center.x, sy: center.y, x: center.x, y: center.y, z: center.z,
          tx: center.x + (px - 480) * unit, ty: center.y + (138 - py) * unit,
          vx: rr(-.2, .2), vy: rr(-.1, .25), g: .5, d: .8, s: clamp(gap * unit * 1.8, .08, .24), tk: .22, tf: 13, tw: rand() * TAU, fade: 1.2, al: .95,
        });
      }
    }
    for (let i = 0; i < 26; i++) spark("#fff4d2", { a: -rr(.3, 2.4), l: rr(.5, .9), x: center.x + rr(-.55, .55) * width, y: center.y + rr(-.8, .8), z: center.z + .1, s: rr(.22, .46), k: 2, fade: .3 });
    World.flash(.05);
    if (!o.quiet) { Sound.boom(); Sound.crackle(); }
  }

  function confetti(at, n = 60, power = 4) {
    for (let i = 0; i < n; i++) {
      bit(any(RAINBOW), { l: rr(1.6, 2.8), x: at.x + rr(-.2, .2), y: at.y + rr(-.1, .2), z: at.z + rr(-.2, .2), vx: rr(-1, 1) * power * .75, vy: rr(.35, 1.2) * power, vz: rr(-.4, .9) * power * .4, g: 4.4, d: 1.8, s: rr(.16, .26), rot: rr(.1, TAU), spin: rr(-9, 9), fl: rr(.3, 1), fade: .55 });
    }
  }
  function hearts(at, n = 9) {
    for (let i = 0; i < n; i++) {
      bit(any(["#ff6f9c", "#ff9fc0", "#ff5d7e"]), { a: -i * .045, l: rr(1.1, 1.7), x: at.x + rr(-.6, .6), y: at.y + rr(-.3, .3), z: at.z + .8, vx: rr(-.8, .8), vy: rr(.7, 2), g: -.25, d: 1.1, s: rr(.28, .46), k: 1, fl: .4 });
    }
  }
  function sparkle(at, n = 14) {
    for (let i = 0; i < n; i++) {
      const v = around();
      spark(any(["#fff4d2", "#ffe066", "#ffffff"]), { l: rr(.5, 1), x: at.x, y: at.y, z: at.z + .5, vx: v[0] * 2.4, vy: v[1] * 2.4, vz: v[2], d: 3, s: rr(.22, .42), k: 2 });
    }
  }
  function sparkler(at) {
    for (let i = 0; i < 2; i++) {
      const v = around(), k = rr(.5, 1.5);
      spark(any(["#ffe9a8", "#ffc46b", "#ffffff"]), { l: rr(.18, .42), x: at.x, y: at.y, z: at.z, vx: v[0] * k, vy: v[1] * k + .3, vz: v[2] * k, g: 2.4, d: 3, s: rr(.06, .15), k: rand() < .3 ? 2 : 0, fade: .2 });
    }
  }

  function update(dt, time) {
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.t += dt;
      const k = easeOut(r.t / r.dur), x = lerp(r.from.x, r.to.x, k) + Math.sin(r.t * 30) * .03, y = lerp(r.from.y, r.to.y, k);
      for (let j = 0; j < 2; j++) spark("#ffe2a0", { l: rr(.22, .48), x: x + rr(-.04, .04), y: y - rr(0, .22), z: r.to.z, vx: rr(-.3, .3), vy: rr(-.8, -.2), g: 1, d: 1, s: rr(.1, .22), fade: .3 });
      if (r.t >= r.dur) {
        rockets.splice(i, 1);
        if (r.o.then) r.o.then(); else burst(r.to, r.o);
      }
    }
    uPx.value = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
    sparks.step(dt, time);
    bits.step(dt, time);
  }
  function clear() {
    rockets.length = 0;
    sparks.clear();
    bits.clear();
  }
  /* fireworks caught in the middle of bursting, for a still picture */
  function still(list) {
    clear();
    list.forEach(([at, o]) => burst(at, Object.assign({ quiet: true, core: false }, o)));
    for (let i = 0; i < 15; i++) update(1 / 30, i / 30);
  }

  return { burst, rocket, word, confetti, hearts, sparkle, sparkler, update, clear, still };
})();
