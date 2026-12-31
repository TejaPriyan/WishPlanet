/* ---------- what happens, and when ---------- */
const Show = (() => {
  if (!World || !FX) return null;
  let mode = "maker", t = 0, clock = 0, cues = [], nextBurst = 1.2, nextName = 0, tell = () => {}, turn = 0, wishes = [];
  let card = { to: "", from: "", pet: "bunny", wish: "", year: yearNow() };
  const opened = new Set();
  const timers = new Set();
  let surprised = false;
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };
  const clearTimers = () => { timers.forEach(clearTimeout); timers.clear(); };

  const POOL =["Lots of hugs, even on Mondays.", "A new happy memory every single month.", "May you laugh until your tummy hurts.", "Great marks and even greater snacks.",
    "May your phone battery never die.", "Sunny days, warm chai and zero stress.", "May your biggest wish come true.", "Good food, good sleep, good friends."];
  const PARTS = ["house", "tree", "sign", "cake", "gift0", "gift1", "gift2", "buddy"];
  const ARRIVE = [["house", .95], ["tree", 1.2], ["sign", 1.45], ["cake", 1.7], ["gift0", 1.95], ["gift1", 2.08], ["gift2", 2.2]];

  const defaultWish = year => `May ${year} be full of cake and cuddles.`;

  function set(c) {
    card = c;
    World.setCard(c.to, c.year);
    World.setBuddy(c.pet);
    const copy = POOL.slice();
    for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; }
    wishes = copy.slice(0, 3);
    opened.clear();
    surprised = false;
  }
  /* after all three presents: one more */
  function surprise() {
    if (mode !== "party") return;
    World.hop();
    World.wave(3);
    FX.rocket(spot(.5, .3), { shape: "heart", radius: 1.9 });
    later(() => { if (mode !== "party") return; FX.hearts(World.anchor("buddy"), 14); FX.confetti(World.anchor("buddy"), 90, 5); Sound.giggle(); }, 600);
    tell("bubble", { text: card.from ? `Big hug from ${card.from}!` : "Big hug for you!", ms: 3800 });
  }
  function setAll(v) {
    ["planet", "moon", "stars", "balloons"].concat(PARTS).forEach(k => World.appear(k, v));
    World.intro(0);
  }
  function maker() {
    clearTimers();
    mode = "maker";
    cues = [];
    setAll(1);
    World.duck(0);
    FX.clear();
    nextBurst = clock + 1;
  }
  function seal() {
    clearTimers();
    mode = "sealed";
    cues = [];
    setAll(0);
    World.duck(0);
    World.appear("moon", 1);
    World.appear("stars", 1);
    FX.clear();
  }

  /* a spot in the free sky, given as parts of the way across and down it */
  function spot(fx, fy) {
    const v = World.view, free = v.w - v.s, top = World.project(V(0, World.R + 2.6, 0))[1];
    return World.skyPoint(free * fx, v.t + clamp(top - v.t, 90, v.h * .4) * fy, -5);
  }
  function nameSpot() {
    const v = World.view, free = v.w - v.s, top = World.project(V(0, World.R + 2.8, 0))[1];
    const y = clamp(v.t + Math.max(Math.min(66, v.h * .085), (top - v.t) * .5), v.t + 40, v.h * .62);
    const left = World.skyPoint(free * .09, y, -5), right = World.skyPoint(free * .91, y, -5);
    const width = Math.min(8.5, left.distanceTo(right));
    return { center: left.add(right).multiplyScalar(.5), width };
  }
  /* a long name is called by its first part in the sky and by the buddy, so both stay easy to read */
  const short = name => { const first = name.split(" ")[0]; return graphemes(name).length > 9 && graphemes(first).length > 1 ? first : name; };
  function writeName(text) {
    const s = nameSpot(), said = short(text);
    World.duck(5.4);
    FX.rocket(s.center, { then: () => FX.word(said, s.center, s.width) });
  }

  function open(opts = {}) {
    clearTimers();
    mode = "party";
    t = 0;
    turn = 0;
    nextName = 0;
    nextBurst = 0;
    cues = [];
    const at = (when, fn) => cues.push({ when, fn });
    at(0, () => { Sound.chime(); Sound.startMusic(); });
    [1, 1.25, 1.5, 1.75, 2].forEach((when, i) => at(when, () => Sound.pop(i)));
    at(2.8, () => { World.hop(); Sound.boing(); });
    at(3.25, () => { FX.confetti(World.anchor("buddy"), 80, 4.6); Sound.giggle(); });
    at(3.4, () => { Sound.yawn(); World.wakeMoon(3.6); });
    at(3.6, () => FX.rocket(spot(.22, .45), { shape: "heart", radius: 1.3 }));
    at(4.15, () => FX.rocket(spot(.8, .2), { shape: "ball" }));
    at(4.5, () => tell("title"));
    at(5.1, () => writeName(card.to));
    at(5.75, () => tell("name"));
    /* on a short screen the buddy waits for the name in lights to fade before speaking */
    at(World.view.h < 720 ? 10.3 : 6.5, () => { World.wave(2.6); tell("bubble", { text: card.to ? `Yay, you came, ${short(card.to)}!` : "Yay, you came!", ms: 3200 }); });
    at(7.6, () => tell("wish"));
    at(opts.quick ? 1.4 : 8.5, () => tell("buttons"));
    cues.sort((a, b) => a.when - b.when);
  }
  function skipToParty() {
    clearTimers();
    mode = "party";
    t = 9.6;
    turn = 0;
    nextName = clock + 14;
    nextBurst = clock + 1.2;
    cues = [];
    setAll(1);
    World.duck(0);
    FX.clear();
    Sound.chime();
    Sound.startMusic();
    World.hop();
    tell("title");
    tell("name");
    tell("wish");
    tell("buttons");
    FX.rocket(spot(.22, .45), { shape: "heart", radius: 1.3 });
    FX.rocket(spot(.8, .22), { shape: "ball" });
  }

  const lines = () => ["Hehe!", "You found me!", card.from ? `${card.from} says hi!` : "Hi hi!", "Cake time?", `Yay, ${card.year}!`, "Open the gifts!", "Tap the sky!"];

  function tap(hit, x, y) {
    if (mode === "sealed" || (mode === "party" && t < 3)) return;
    Sound.unlock();
    if (!hit) {
      FX.rocket(World.skyPoint(x, y, -4), { shape: any(["ball", "heart", "star", "ring", "smile"]), radius: 1.25 });
      return;
    }
    const tag = hit.tag;
    if (tag === "buddy") {
      World.hop();
      Sound.giggle();
      FX.hearts(World.anchor("buddy"), 9);
      const l = lines();
      tell("bubble", { text: l[turn++ % l.length] });
    } else if (tag === "moon") {
      World.wakeMoon(5);
      Sound.ding();
      FX.sparkle(World.anchor("moon"), 10);
      tell("bubble", { text: `Happy ${card.year}... *yawn*`, at: "moon" });
    } else if (tag.startsWith("gift")) {
      const i = +tag.slice(4);
      if (!World.openGift(i)) return;
      Sound.chime();
      const wasMode = mode;
      later(() => {
        if (mode !== wasMode) return;
        FX.confetti(World.anchor(tag), 34, 3.2);
        tell("bubble", { text: wishes[i] || defaultWish(card.year), at: tag, ms: 3600 });
      }, 340);
      opened.add(i);
      if (mode === "party" && opened.size === 3 && !surprised) { surprised = true; later(surprise, 3800); }
    } else if (tag === "house") {
      World.poke("house");
      World.flicker();
      Sound.bloom();
      FX.hearts(World.anchor("chimney"), 6);
    } else if (tag === "tree") {
      World.poke("tree");
      World.twinkle();
      Sound.chime();
    } else if (tag === "cake") {
      World.poke("cake");
      Sound.pop(3);
      FX.confetti(World.anchor("cake"), 30, 2.8);
      tell("bubble", { text: "Make a wish!", at: "cake" });
    } else if (tag === "sign") {
      World.poke("sign");
      Sound.pop(1);
    } else if (tag.startsWith("balloon")) {
      if (World.popBalloon(+tag.slice(7))) { Sound.pop(6); FX.confetti(hit.point, 44, 3.4); }
    } else if (tag.startsWith("star")) {
      World.spinStar(+tag.slice(4));
      Sound.ding();
      FX.sparkle(hit.point, 14);
    } else {
      World.plant(hit.point);
      Sound.bloom();
    }
  }

  /* the clock strikes twelve while the page is open */
  function finale() {
    if (mode === "sealed") return;
    ["heart", "ball", "star", "smile", "ball", "heart"].forEach((shape, i) => later(() => { if (mode !== "sealed") FX.rocket(spot(.18 + (i % 3) * .32, .2 + (i % 2) * .3), { shape, radius: 1.6 }); }, i * 520));
    later(() => { if (mode !== "sealed") writeName(String(card.year)); }, 3300);
    World.wave(4);
    tell("bubble", { text: "Happy New Year!!", ms: 4000 });
  }

  function update(dt) {
    clock += dt;
    if (mode === "party") {
      t += dt;
      while (cues.length && cues[0].when <= t) cues.shift().fn();
      if (t < 5) {
        World.appear("planet", span(t, .2, 1.1));
        World.intro((1 - easeOut(span(t, .2, 2.2))) * -3.4);
        ARRIVE.forEach(([k, a]) => World.appear(k, span(t, a, a + .5)));
        World.appear("balloons", span(t, 2.3, 2.9));
        World.appear("buddy", span(t, 2.78, 3.0));
      }
      if (t > 9.5 && clock > nextBurst) {
        FX.rocket(spot(rr(.1, .9), rr(0, .7)), { shape: any(["ball", "ball", "heart", "star", "ring", "smile"]), radius: rr(.9, 1.35) });
        nextBurst = clock + rr(1.7, 3.4) * (calm ? 2.6 : 1);
      }
      if (t > 23 && clock > nextName && card.to) { writeName(card.to); nextName = clock + 19; nextBurst = clock + 4; }
    } else if (mode === "maker" && clock > nextBurst) {
      FX.rocket(spot(rr(.08, .92), rr(0, .5)), { shape: any(["ball", "heart", "star", "ring"]), radius: rr(.8, 1.1), quiet: true });
      nextBurst = clock + rr(2.6, 4.6) * (calm ? 2.6 : 1);
    }
    World.update(clock, dt);
    if (mode === "maker" || (mode === "party" && t > 3)) FX.sparkler(World.anchor("sparkler"));
    FX.update(dt, clock);
  }

  /* the planet with fireworks, for the picture to keep */
  function picture() {
    const p = World.snapshot(1080, 1920, { top: 640, bottom: 440, cw: 6.4, moonY: 570 }, () => {
      const at = (x, y) => World.skyPoint(x, y, -5);
      World.appear("planet", 1);
      FX.still([[at(390, 700), { shape: "heart", radius: 1.05 }], [at(900, 660), { shape: "ball", radius: 1.15 }], [at(650, 610), { shape: "star", radius: .7 }],
        [at(120, 250), { shape: "ball", radius: .8 }], [at(980, 300), { shape: "ring", radius: .8 }]]);
    });
    FX.clear();
    return p;
  }

  return { set, maker, seal, open, skipToParty, tap, update, finale, picture, listen(fn) { tell = fn; }, get mode() { return mode; }, get time() { return t; } };
})();
