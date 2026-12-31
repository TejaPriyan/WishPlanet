/* ---------- a music box and small happy noises, all made on the spot ---------- */
const Sound = (() => {
  let ctx = null, master = null, sfx = null, music = null, noise = null, timer = 0, nextAt = 0, bar = 0, playing = false;
  let muted = store.get("muted", "0") === "1";
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  function unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try { ctx = new AC(); } catch (e) { return false; }
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = .004; comp.release.value = .25;
      master = ctx.createGain();
      master.gain.value = muted ? 0 : .8;
      comp.connect(master);
      master.connect(ctx.destination);
      sfx = ctx.createGain();
      sfx.connect(comp);
      music = ctx.createGain();
      music.connect(comp);
      /* a little echo, so that the music box sounds like it is in a room */
      const delay = ctx.createDelay(1), back = ctx.createGain(), soft = ctx.createBiquadFilter(), wet = ctx.createGain();
      delay.delayTime.value = .24;
      back.gain.value = .28;
      soft.type = "lowpass";
      soft.frequency.value = 2600;
      wet.gain.value = .32;
      music.connect(delay);
      delay.connect(soft);
      soft.connect(back);
      back.connect(delay);
      soft.connect(wet);
      wet.connect(comp);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state !== "running") ctx.resume().catch(() => {});
    return true;
  }

  function env(out, at, vol, attack, dur) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + attack);
    g.gain.exponentialRampToValueAtTime(.0001, at + dur);
    g.connect(out);
    return g;
  }
  function tone(out, at, f, dur, vol, type = "sine", to, attack = .006) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
    o.connect(env(out, at, vol, attack, dur));
    o.start(at);
    o.stop(at + dur + .05);
  }
  function hiss(out, at, dur, vol, type, from, to, q = 1, attack = .008) {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, at);
    if (to) f.frequency.exponentialRampToValueAtTime(to, at + dur);
    s.connect(f);
    f.connect(env(out, at, vol, attack, dur));
    s.start(at, Math.random() * .5);
    s.stop(at + dur + .05);
  }

  /* Auld Lang Syne, a very old Scottish tune, as [note, beats] in each bar */
  const TUNE = [
    [[65, 1.5], [64, .5], [65, 1], [69, 1]], [[67, 1.5], [65, .5], [67, 1], [69, 1]], [[65, 1.5], [65, .5], [69, 1], [72, 1]], [[74, 3], [74, 1]],
    [[72, 1.5], [69, .5], [69, 1], [65, 1]], [[67, 1.5], [65, .5], [67, 1], [69, 1]], [[65, 1.5], [62, .5], [62, 1], [60, 1]], [[65, 3], [74, 1]],
    [[72, 1.5], [69, .5], [69, 1], [65, 1]], [[67, 1.5], [65, .5], [67, 1], [74, 1]], [[72, 1.5], [69, .5], [69, 1], [72, 1]], [[74, 3], [74, 1]],
    [[72, 1.5], [69, .5], [69, 1], [65, 1]], [[67, 1.5], [65, .5], [67, 1], [69, 1]], [[65, 1.5], [62, .5], [62, 1], [60, 1]], [[65, 3], [60, 1]],
  ];
  const CHORD = { F: [53, 57, 60, 57], C: [48, 55, 58, 55], B: [46, 53, 58, 53] };
  const UNDER = "FCFB" + "FCBF" + "FCFB" + "FCBF";
  const BEAT = .64;
  const box = (at, m, vol, dur) => {
    tone(music, at, hz(m), dur, vol, "sine", null, .004);
    tone(music, at, hz(m) * 2, dur * .42, vol * .2);
    tone(music, at, hz(m) * 4.1, .11, vol * .1);
  };
  function playBar(at, n) {
    let t = at;
    TUNE[n].forEach(([m, b]) => { box(t, m + 12, .15, Math.max(.8, b * BEAT * 1.7)); t += b * BEAT; });
    CHORD[UNDER[n]].forEach((m, i) => box(at + i * BEAT, m + 12, .045, 1.2));
  }
  function pump() {
    if (!playing || muted || ctx.state !== "running") return;
    if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + .05;
    while (nextAt < ctx.currentTime + .7) { playBar(nextAt, bar % TUNE.length); nextAt += 4 * BEAT; bar++; }
  }

  const ready = () => !!ctx && !muted;
  const now = () => ctx.currentTime;
  const glock = (at, m, v) => { tone(sfx, at, hz(m), 1.2, v); tone(sfx, at, hz(m) * 2.76, .35, v * .22); };

  return {
    unlock,
    startMusic() {
      if (!unlock() || playing) return;
      playing = true;
      bar = 0;
      const t = now() + .3;
      box(t, 72, .15, 1);
      nextAt = t + BEAT;
      clearInterval(timer);
      timer = setInterval(pump, 150);
    },
    stopMusic() { playing = false; clearInterval(timer); },
    chime() { if (ready()) [0, 4, 7, 12, 16].forEach((s, i) => glock(now() + i * .07, 77 + s, .07)); },
    pop(i = 0) { if (ready()) { tone(sfx, now(), 320 + i * 45, .14, .2, "sine", 900 + i * 105); hiss(sfx, now(), .03, .05, "highpass", 3000); } },
    boing() { if (ready()) tone(sfx, now(), 220, .32, .16, "triangle", 700); },
    giggle() { if (ready()) [0, 1, 2, 3].forEach(i => tone(sfx, now() + i * .1, 880 + i * 60 + (i % 2) * 130, .09, .11, "sine", 1280 + i * 90)); },
    whistle() { if (ready()) tone(sfx, now(), 520, .6, .03, "sine", 1500, .2); },
    boom() { if (ready()) { hiss(sfx, now(), .6, .14, "lowpass", 1400, 90, .7); tone(sfx, now(), 110, .35, .14, "sine", 42); } },
    crackle() { if (ready()) for (let i = 0; i < 16; i++) hiss(sfx, now() + .15 + Math.random() * .9, .025, .02 + .05 * Math.random(), "highpass", 4500); },
    yawn() { if (ready()) { tone(sfx, now(), 420, .25, .07, "triangle", 560, .08); tone(sfx, now() + .22, 560, .6, .08, "triangle", 300, .05); } },
    ding() { if (ready()) { glock(now(), 93, .08); glock(now() + .08, 100, .055); } },
    bloom() { if (ready()) glock(now(), 84 + [0, 2, 4, 7, 9][Math.floor(Math.random() * 5)], .075); },
    pause(away) { if (ctx) (away ? ctx.suspend() : ctx.resume()).catch(() => {}); },
    get muted() { return muted; },
    setMuted(m) {
      muted = m;
      store.set("muted", m ? "1" : "0");
      if (!m) unlock();
      if (master) master.gain.value = m ? 0 : .8;
      if (!m && playing && ctx) { nextAt = Math.max(nextAt, ctx.currentTime + .05); pump(); }
    },
  };
})();
