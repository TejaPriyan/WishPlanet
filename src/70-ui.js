/* ---------- the screens: make a card, open a card, send it on ---------- */
const MY = clean(window.MY_INSTA, 40);
const UI = (() => {
  if (!World || !FX) return null;
  const hosted = !!(window.claude && window.claude.use);   /* the preview inside claude.ai */
  const online = !hosted && /^https?:$/.test(location.protocol);
  const trackable = online && !/^(localhost|127\.0\.0\.1|\[\:\:1\])$/.test(location.hostname);
  /* anonymous aggregate counters only (no names or wishes); never blocks or breaks a card */
  function track(ev) {
    if (!trackable) return;
    try {
      const body = JSON.stringify({ e: ev });
      if (navigator.sendBeacon) {
        const ok = navigator.sendBeacon("/api/event", new Blob([body], { type: "application/json" }));
        if (ok) return;
      }
      fetch("/api/event", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
    } catch (e) { /* ignore tracking errors */ }
  }
  let role = "maker";   /* maker, preview (the sender checking), got (the friend) */
  let card = { to: "", from: "", pet: "bunny", wish: "", year: yearNow() };
  let bubbleAt = "bubble", bubbleTill = 0, posterBlob = null, opening = [], wasBefore = null, petsReady = false;
  let armedChip = null, armTimer = 0, prevWish = "";
  let shortUrl = "", shortKey = "", shortPromise = null;
  const cardKey = c => JSON.stringify([c.to, c.from, c.pet, c.wish, c.year]);
  const clearArm = () => {
    clearTimeout(armTimer);
    if (armedChip) { armedChip.classList.remove("armed"); armedChip = null; }
  };
  const syncChips = () => {
    const val = $("fWish").value.trim(), y = yearNow();
    $("chips").querySelectorAll("button").forEach((b, i) => {
      b.setAttribute("aria-pressed", String(val === CHIPS[i][1](y)));
    });
  };

  const CHIPS = [["Cake and cuddles", y => `May ${y} be full of cake and cuddles.`], ["Big dreams", () => "May all your big dreams come true."],
    ["Happy days", () => "May every single day make you smile."], ["Friends forever", () => "I hope we stay friends forever."]];

  /* ---- the link carries the whole card compactly (and still reads old #to=... links) ---- */
  const te = new TextEncoder(), td = new TextDecoder();
  const toB64u = bytes => {
    let s = "";
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  const fromB64u = str => {
    let s = str.replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    const bin = atob(s), out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  };
  function packCard(c) {
    const y = c.year || yearNow();
    const petIdx = Math.max(0, BUDDIES.findIndex(b => b.id === c.pet));
    let wishMode = 4, wishB = new Uint8Array(0);
    if (c.wish) {
      const exact = CHIPS.findIndex(([, fn]) => fn(y) === c.wish);
      if (exact >= 0) wishMode = exact;
      else {
        const pref = CHIPS.findIndex(([, fn]) => c.wish.startsWith(fn(y)));
        if (pref >= 0 && c.wish.length > CHIPS[pref][1](y).length) {
          wishMode = 6;
          const tail = te.encode(c.wish.slice(CHIPS[pref][1](y).length));
          wishB = new Uint8Array(1 + tail.length);
          wishB[0] = pref;
          wishB.set(tail, 1);
        } else {
          wishMode = 5;
          wishB = te.encode(c.wish);
        }
      }
    }
    const toB = te.encode(c.to), fromB = te.encode(c.from || "");
    const parts = [new Uint8Array([petIdx | (wishMode << 3)]), toB];
    if (fromB.length || wishB.length) parts.push(new Uint8Array([0]), fromB);
    if (wishB.length) parts.push(new Uint8Array([0]), wishB);
    const total = parts.reduce((n, a) => n + a.length, 0), buf = new Uint8Array(total);
    let off = 0;
    parts.forEach(a => { buf.set(a, off); off += a.length; });
    return "p" + toB64u(buf);
  }
  function unpackCard(raw) {
    try {
      const bytes = fromB64u(raw);
      if (bytes.length < 2) return null;
      const header = bytes[0];
      if ((header & 0xc0) !== 0) return null;
      const petIdx = header & 7, wishMode = (header >> 3) & 7;
      const i1 = bytes.indexOf(0, 1);
      const toB = i1 === -1 ? bytes.slice(1) : bytes.slice(1, i1);
      let fromB = new Uint8Array(0), wishB = new Uint8Array(0);
      if (i1 !== -1) {
        const i2 = bytes.indexOf(0, i1 + 1);
        fromB = i2 === -1 ? bytes.slice(i1 + 1) : bytes.slice(i1 + 1, i2);
        if (i2 !== -1) wishB = bytes.slice(i2 + 1);
      }
      const y = yearNow(), to = clean(td.decode(toB), 18);
      if (!to) return null;
      let wish = "";
      if (wishMode >= 0 && wishMode < CHIPS.length) wish = CHIPS[wishMode][1](y);
      else if (wishMode === 5) wish = clean(td.decode(wishB), 90);
      else if (wishMode === 6 && wishB.length >= 1 && wishB[0] < CHIPS.length) wish = clean(CHIPS[wishB[0]][1](y) + td.decode(wishB.slice(1)), 90);
      return { to, from: clean(td.decode(fromB), 18), pet: (BUDDIES[petIdx] || BUDDIES[0]).id, wish, year: y };
    } catch (e) { return null; }
  }
  function shortCardId() {
    const m = location.hash.match(/^#c\/([A-Za-z0-9]{4,12})$/);
    return m ? m[1] : "";
  }
  function parseCardObj(d) {
    if (!d || typeof d !== "object") return null;
    const to = clean(d.to, 18);
    if (!to) return null;
    return { to, from: clean(d.from, 18), pet: BUDDIES.some(b => b.id === d.pet) ? d.pet : "bunny", wish: clean(d.wish, 90), year: Number(d.year) || yearNow() };
  }
  function readLink() {
    const hash = location.hash.replace(/^#/, "");
    if (hash) {
      if (/^c\/[A-Za-z0-9]{4,12}$/.test(hash)) return null;
      if (hash[0] === "p" && !hash.includes("=")) return unpackCard(hash.slice(1));
      let p;
      try { p = new URLSearchParams(hash); } catch (e) { return null; }
      const to = clean(p.get("to"), 18);
      if (!to) return null;
      return { to, from: clean(p.get("from"), 18), pet: BUDDIES.some(b => b.id === p.get("pet")) ? p.get("pet") : "bunny", wish: clean(p.get("wish"), 90), year: yearNow() };
    }
    const inline = $("wp-card");
    if (inline && inline.textContent) {
      try { return parseCardObj(JSON.parse(inline.textContent)); }
      catch (e) { /* ignore malformed inline card */ }
    }
    return null;
  }
  const linkFor = c => (shortUrl && shortKey === cardKey(c)) ? shortUrl : (location.origin + "/#" + packCard(c));
  const message = () => `${card.to}, I made you a tiny planet \u2728\nOpen it:`;
  const DEFAULT_TITLE = "Tiny Wish Planet — Free 3D New Year 2027 Greeting Card Maker";
  function forgetLink() {
    const inline = $("wp-card");
    if (inline) inline.remove();
    document.title = DEFAULT_TITLE;
    try { history.replaceState(null, "", "/"); } catch (e) { /* the preview frame may not allow it */ }
  }
  async function readyLink(ms = 850) {
    if (shortPromise) await Promise.race([shortPromise, new Promise(r => setTimeout(r, ms))]);
    return linkFor(card);
  }
  function refreshShareLinks() {
    if (role !== "preview" || !online) return;
    const url = linkFor(card);
    $("wa").href = "https://wa.me/?text=" + encodeURIComponent(message() + " " + url);
    if (!$("linkBox").hidden) $("linkBox").value = url;
  }
  function createShortLink(c) {
    const key = cardKey(c);
    if (shortUrl && shortKey === key) return Promise.resolve(shortUrl);
    if (!trackable) { shortUrl = ""; shortKey = ""; shortPromise = null; return Promise.resolve(""); }
    shortUrl = "";
    shortKey = key;
    const p = fetch("/api/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to: c.to, from: c.from, pet: c.pet, wish: c.wish, year: c.year }),
    })
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (d && typeof d.url === "string" && shortKey === key) {
          shortUrl = d.url;
          refreshShareLinks();
          return shortUrl;
        }
        return "";
      })
      .catch(() => "")
      .finally(() => { if (shortPromise === p) shortPromise = null; });
    shortPromise = p;
    return p;
  }

  function cancelOpening() { opening.forEach(clearTimeout); opening = []; }
  function screen(name) {
    $("maker").hidden = name !== "maker";
    $("envelope").hidden = name !== "envelope";
    $("party").hidden = name !== "party";
    $("bubble").hidden = true;
  }

  function ensurePets() {
    if (petsReady) return;
    petsReady = true;
    BUDDIES.forEach(b => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pet";
      btn.dataset.id = b.id;
      btn.setAttribute("aria-label", b.name);
      btn.setAttribute("aria-pressed", String(b.id === card.pet));
      btn.appendChild(World.icon(b.id));
      btn.onclick = () => pickPet(b.id, true);
      $("pets").appendChild(btn);
    });
  }
  function setFootCollapsed(on) {
    $("foot").classList.toggle("collapsed", on);
    $("party").classList.toggle("collapsed", on);
    $("footToggle").setAttribute("aria-expanded", String(!on));
    $("footToggle").setAttribute("aria-label", on ? "Show wish and buttons" : "Hide wish to see the planet");
    layout();
  }
  function setMakerCollapsed(on) {
    $("maker").classList.toggle("collapsed", on);
    $("makerToggle").setAttribute("aria-expanded", String(!on));
    $("makerToggle").setAttribute("aria-label", on ? "Show form" : "Hide form to see the planet");
    layout();
  }
  function toMaker() {
    cancelOpening();
    role = "maker";
    ensurePets();
    screen("maker");
    setMakerCollapsed(false);
    clearArm();
    syncChips();
    Sound.stopMusic();
    Show.maker();
    World.setCard(clean($("fTo").value, 18), yearNow());
    World.setBuddy(card.pet);
    layout();
  }

  function toEnvelope() {
    cancelOpening();
    Sound.stopMusic();
    Show.set(card);
    Show.seal();
    const env = $("envelope");
    env.classList.remove("open", "gone");
    screen("envelope");
    const n = graphemes(card.to).length, name = $("envName");
    name.textContent = card.to;
    name.setAttribute("font-size", n > 13 ? 24 : n > 9 ? 31 : 40);
    $("envFront").textContent = "for " + card.to;
    $("envLine").textContent = role === "preview" ? `This is what ${card.to} will see.` : card.from ? `${card.from} made you a tiny planet.` : "Someone made you a tiny planet.";
    $("envLinks").hidden = role !== "preview";
    layout();
  }

  function openEnvelope() {
    const env = $("envelope");
    if (env.classList.contains("open")) return;
    Sound.unlock();
    Sound.pop(2);
    env.classList.add("open");
    if (role === "got") track("envelope_opened");
    opening.push(setTimeout(() => {
      env.classList.add("gone");
      dressParty();
      $("party").hidden = false;
      layout();
      World.jump();
      Show.open({ quick: role === "preview" });
    }, 800));
    opening.push(setTimeout(() => { env.hidden = true; }, 1300));
  }
  function skipEnvelope() {
    cancelOpening();
    Sound.unlock();
    $("envelope").hidden = true;
    dressParty();
    $("party").hidden = false;
    layout();
    World.jump();
    Show.skipToParty();
  }

  /* each letter of a line hops in on its own, where the script allows it */
  function letters(el, text, colours) {
    el.textContent = "";
    const parts = separable(text) ? graphemes(text) : [text];
    parts.forEach((ch, i) => {
      const s = document.createElement("span");
      s.className = "ch";
      s.textContent = ch;
      s.style.setProperty("--i", i);
      if (colours) s.style.color = separable(text) ? RAINBOW[i % RAINBOW.length] : "#ffd45c";
      el.appendChild(s);
    });
  }
  const wait = id => $(id).classList.add("wait");
  const unwait = id => $(id).classList.remove("wait");

  function setNote(text, by) {
    $("noteText").textContent = text;
    $("noteBy").textContent = by;
    const note = $("note");
    note.classList.remove("bump");
    void note.offsetWidth;
    note.classList.add("bump");
  }

  function sizeWho() {
    if (!card.to) return;
    const n = Math.max(5, graphemes(card.to).length + 1);
    const wide = document.body.classList.contains("wide");
    const openRight = wide && !$("foot").classList.contains("collapsed");
    const avail = openRight ? Math.max(260, innerWidth - 420) : Math.min(innerWidth, 560);
    $("who").style.fontSize = Math.min(64, (avail - 36) / (n * .6)) + "px";
  }

  function dressParty() {
    letters($("hny"), "Happy New Year,", false);
    letters($("who"), card.to + "!", true);
    setFootCollapsed(false);
    sizeWho();
    setNote(card.wish || CHIPS[0][1](card.year), card.from ? `a wish from ${card.from}` : "a wish for you");
    ["hny", "who", "footToggle", "note", "bars", "hint"].forEach(wait);
    const got = role === "got";
    $("barGot").hidden = !got;
    $("barSend").hidden = got || !online;
    $("barSendNote").hidden = got || online;
    $("barKeep").hidden = false;
    $("btnEdit").hidden = got;
    $("btnNew").hidden = !got;
    $("btnBack").textContent = `Send one back to ${card.from || "them"}`;
    $("btnBack").hidden = !(got && card.from);
    $("linkBox").hidden = true;
    if (role === "preview" && online) {
      refreshShareLinks();
      $("btnShareLink").hidden = !navigator.share;
    }
    $("credit").textContent = MY ? `made with \u2665 by ${MY}` : "made with \u2665";
  }

  /* what the show asks the page to do */
  function onShow(what, o = {}) {
    if (what === "title") unwait("hny");
    else if (what === "name") unwait("who");
    else if (what === "wish") { unwait("footToggle"); unwait("note"); }
    else if (what === "buttons") { unwait("bars"); unwait("hint"); layout(); }
    else if (what === "bubble") say(o.text, o.at, o.ms);
  }

  function say(text, at = "bubble", ms = 2400) {
    const el = $("bubble");
    el.textContent = text;
    el.hidden = false;
    el.style.animation = "none";
    void el.offsetWidth;
    el.style.animation = "";
    bubbleAt = at;
    bubbleTill = performance.now() + ms;
  }

  function tick() {
    const el = $("bubble");
    if (el.hidden) return;
    if (performance.now() > bubbleTill) { el.hidden = true; return; }
    const [x, y] = World.project(World.anchor(bubbleAt)), v = World.view, w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = clamp(x, w / 2 + 8, v.w - w / 2 - 8) + "px";
    el.style.top = clamp(y, h + 56, v.h - 16) + "px";
  }

  /* tell the camera how much of the screen the words take up */
  function layout() {
    const w = window.innerWidth, h = window.innerHeight, wide = w > h * 1.1 && w > 700 && h > 500;
    document.body.classList.toggle("wide", wide);
    if (!$("party").hidden) sizeWho();
    if (!$("maker").hidden) {
      if ($("maker").classList.contains("collapsed")) World.insets(60, 56, 0, 6.2);
      else {
        const r = $("form").getBoundingClientRect();
        if (wide) World.insets(60, 16, w - r.left + 8, 6.6);
        else World.insets(44, h - r.top + 38, 0, 6.2);
      }
    } else if (!$("party").hidden) {
      const head = $("head").getBoundingClientRect();
      if ($("foot").classList.contains("collapsed")) World.insets(head.bottom + 2, 56, 0, 6.2);
      else {
        const foot = $("foot").getBoundingClientRect();
        if (wide) World.insets(head.bottom + 2, 20, w - foot.left + 8, 7);
        else World.insets(head.bottom + 2, h - foot.top + 2, 0, 6.5);
      }
    } else World.insets(80, 80, 0, 6.6);
  }

  /* ---- the clock ---- */
  function countdown() {
    const now = new Date(), year = yearNow(now), ms = new Date(year, 0, 1) - now;
    let text = "";
    if (ms > 0) {
      if (ms < 3600e3) { const s = Math.ceil(ms / 1000); text = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} to ${year}`; }
      else if (ms < 86400e3) { const m = Math.ceil(ms / 60000), hr = Math.floor(m / 60), mn = m % 60; text = mn ? `${hr} h ${mn} min to ${year}` : `${hr} h to ${year}`; }
      else if (ms < 45 * 86400e3) text = `${Math.ceil(ms / 86400e3)} days to ${year}`;
    } else if (-ms < 31 * 86400e3) text = `Hello, ${year}!`;
    const el = $("count");
    if (el.textContent !== text) el.textContent = text;
    el.hidden = !text;
    if (wasBefore && ms <= 0) Show.finale();
    wasBefore = ms > 0;
  }

  /* ---- a picture to keep or post ---- */
  function lines(g, text, max) {
    const out = [];
    let line = "";
    const pushWord = word => {
      const next = line ? line + " " + word : word;
      if (g.measureText(next).width <= max) { line = next; return; }
      if (line) { out.push(line); line = ""; }
      if (g.measureText(word).width <= max) { line = word; return; }
      /* break oversized space-less strings / CJK text cleanly by grapheme */
      for (const ch of graphemes(word)) {
        if (line && g.measureText(line + ch).width > max) { out.push(line); line = ch; }
        else line += ch;
      }
    };
    text.split(" ").forEach(pushWord);
    if (line) out.push(line);
    return out;
  }
  function outlined(g, text, x, y, fill, width) {
    g.lineJoin = "round";
    g.strokeStyle = INK;
    g.lineWidth = width;
    g.strokeText(text, x, y + width * .3);
    g.strokeText(text, x, y);
    g.fillStyle = fill;
    g.fillText(text, x, y);
  }
  function makePicture() {
    const c = canvas2d(1080, 1920), g = c.getContext("2d");
    g.drawImage(Show.picture(), 0, 0);
    g.textBaseline = "middle";
    g.textAlign = "center";
    g.font = `700 112px ${FONT_CUTE}`;
    outlined(g, "Happy New Year,", 540, 232, "#fff8ee", 20);
    const name = card.to + "!";
    let size = 186;
    g.font = `800 ${size}px ${FONT_ROUND}`;
    let w = g.measureText(name).width;
    if (w > 960) { size *= 960 / w; g.font = `800 ${size}px ${FONT_ROUND}`; w = g.measureText(name).width; }
    g.textAlign = "left";
    const x0 = 540 - w / 2;
    if (separable(name)) {
      /* one colour per letter; each sits where it would in the whole word, outlines first */
      const chars = graphemes(name), xs = chars.map((_, i) => x0 + g.measureText(chars.slice(0, i).join("")).width);
      chars.forEach((ch, i) => outlined(g, ch, xs[i], 410, INK, 26));
      chars.forEach((ch, i) => { g.fillStyle = RAINBOW[i % RAINBOW.length]; g.fillText(ch, xs[i], 410); });
    } else outlined(g, name, x0, 410, "#ffd45c", 26);
    /* the wish, on a little paper note */
    g.textAlign = "center";
    const wishText = card.wish || CHIPS[0][1](card.year);
    let wishSize = 62, lineH = 68;
    g.font = `700 ${wishSize}px ${FONT_CUTE}`;
    let words = lines(g, wishText, 820);
    if (words.length > 3) { wishSize = 50; lineH = 56; g.font = `700 ${wishSize}px ${FONT_CUTE}`; words = lines(g, wishText, 820).slice(0, 4); }
    const boxH = 128 + words.length * lineH, top = 1790 - boxH;
    g.save();
    g.translate(540, top + boxH / 2);
    g.rotate(-.018);
    const box = (dy, fill) => {
      g.beginPath();
      const x = -460, y = -boxH / 2 + dy, W = 920, r = 44;
      g.moveTo(x + r, y); g.arcTo(x + W, y, x + W, y + boxH, r); g.arcTo(x + W, y + boxH, x, y + boxH, r); g.arcTo(x, y + boxH, x, y, r); g.arcTo(x, y, x + W, y, r);
      g.closePath();
      g.fillStyle = fill;
      g.fill();
    };
    box(14, INK);
    box(0, "#fff8ee");
    g.lineWidth = 7;
    g.strokeStyle = INK;
    g.stroke();
    g.fillStyle = INK;
    words.forEach((l, i) => g.fillText(l, 0, -boxH / 2 + 58 + i * lineH));
    g.font = `600 36px ${FONT_ROUND}`;
    g.fillStyle = "#806c9c";
    g.fillText(card.from ? `a wish from ${card.from}` : "a wish for you", 0, boxH / 2 - 42);
    g.restore();
    g.font = `700 46px ${FONT_CUTE}`;
    outlined(g, MY ? `Tiny Wish Planet \u00b7 ${MY}` : "Tiny Wish Planet \u2665", 540, 1858, "#ffffff", 10);
    return c;
  }
  const fileName = () => "tiny-planet-" + (card.to.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "for-you") + ".jpg";
  function canShareFile() {
    if (hosted || !navigator.canShare) return false;
    try { return navigator.canShare({ files: [new File([posterBlob], fileName(), { type: "image/jpeg" })] }); } catch (e) { return false; }
  }
  function showPicture() {
    Sound.pop(4);
    const url = makePicture().toDataURL("image/jpeg", .92), raw = atob(url.split(",")[1]), bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    posterBlob = new Blob([bytes], { type: "image/jpeg" });
    $("posterImg").src = url;
    $("posterShare").hidden = !canShareFile();
    $("poster").hidden = false;
  }
  async function savePicture() {
    if (!posterBlob) return;
    if (hosted) {
      const downloads = await window.claude.use("downloads");
      if (!downloads) { toast("Press and hold the picture to save it"); return; }
      try { await downloads.save({ filename: fileName(), data: posterBlob }); toast("Saved"); }
      catch (e) { if (!e || e.code !== "declined") toast("Press and hold the picture to save it"); }
      return;
    }
    const a = document.createElement("a"), href = URL.createObjectURL(posterBlob);
    a.href = href;
    a.download = fileName();
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast("Saved! If it didn\u2019t download, press & hold the picture.", 3200);
    track("poster_saved");
    setTimeout(() => URL.revokeObjectURL(href), 4000);
  }

  /* ---- sending the link ---- */
  function showLinkBox() {
    const box = $("linkBox");
    box.value = linkFor(card);
    box.hidden = false;
    box.focus();
    box.select();
    toast("Press and hold to copy the link");
    layout();
  }
  async function copyLink() {
    track("link_copy");
    const url = await readyLink(900);
    if (!navigator.clipboard) { showLinkBox(); return; }
    navigator.clipboard.writeText(url).then(() => toast("Link copied"), showLinkBox);
  }

  /* ---- wiring ---- */
  const SPEAKER = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z"/>';
  function muteIcon() { $("mute").innerHTML = SPEAKER + (Sound.muted ? '<path d="M17 9.500l4.500 5M21.500 9.500l-4.500 5"/>' : '<path d="M16.500 8.500a5 5 0 0 1 0 7M19.300 6a9 9 0 0 1 0 12"/>') + "</svg>"; }

  function pickPet(id, loud) {
    card.pet = id;
    if (loud) store.set("pet", id);
    $("pets").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.id === id)));
    if (World.setBuddy(id) && loud) {
      Sound.unlock();
      World.hop();
      Sound.giggle();
      FX.confetti(World.anchor("buddy"), 24, 3);
    }
  }

  function touch() {
    const canvas = $("gl");
    let down = null, stamp = 0;
    canvas.addEventListener("pointerdown", e => {
      down = { x: e.clientX, y: e.clientY, last: e.clientX, moved: false };
      stamp = performance.now();
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* not every pointer can be held */ }
      World.hold(true);
    });
    canvas.addEventListener("pointermove", e => {
      if (!down) return;
      const now = performance.now(), dx = e.clientX - down.last;
      down.last = e.clientX;
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) down.moved = true;
      if (down.moved) World.drag(dx, (now - stamp) / 1000);
      stamp = now;
    });
    const up = tapped => e => {
      World.hold(false);
      if (tapped && down && !down.moved) Show.tap(World.pick(e.clientX, e.clientY), e.clientX, e.clientY);
      down = null;
    };
    canvas.addEventListener("pointerup", up(true));
    canvas.addEventListener("pointercancel", up(false));
  }

  function init() {
    Show.listen(onShow);
    muteIcon();
    $("mute").onclick = () => { Sound.setMuted(!Sound.muted); muteIcon(); };
    const unlockOnce = () => {
      Sound.unlock();
      ["pointerdown", "touchend", "click"].forEach(ev => document.removeEventListener(ev, unlockOnce));
    };
    ["pointerdown", "touchend", "click"].forEach(ev => document.addEventListener(ev, unlockOnce, { passive: true }));
    document.addEventListener("visibilitychange", () => Sound.pause(document.hidden));

    CHIPS.forEach(([label, text]) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip";
      btn.setAttribute("aria-pressed", "false");
      btn.textContent = label;
      btn.onclick = () => {
        Sound.unlock();
        const preset = text(yearNow()), cur = $("fWish").value.trim();
        const isPreset = CHIPS.some(([, fn]) => fn(yearNow()) === cur);
        if (cur === preset) { clearArm(); Sound.pop(1); return; }
        if (!cur || isPreset || armedChip === btn) {
          if (cur && !isPreset) { prevWish = $("fWish").value; $("wishUndo").hidden = false; toast("Wish swapped — tap Undo anytime", 2200); }
          else { prevWish = ""; $("wishUndo").hidden = true; }
          clearArm();
          $("fWish").value = preset;
          syncChips();
          Sound.pop(1);
          return;
        }
        clearArm();
        armedChip = btn;
        btn.classList.add("armed");
        const input = $("fWish");
        input.classList.remove("wish-guard");
        void input.offsetWidth;
        input.classList.add("wish-guard");
        toast("Replaces your wish — tap again to swap", 3200);
        armTimer = setTimeout(clearArm, 4000);
      };
      $("chips").appendChild(btn);
    });
    $("fWish").addEventListener("input", () => {
      clearArm();
      prevWish = "";
      $("wishUndo").hidden = true;
      syncChips();
    });
    $("wishUndo").onclick = e => {
      e.preventDefault();
      if (!prevWish) return;
      $("fWish").value = prevWish;
      prevWish = "";
      $("wishUndo").hidden = true;
      clearArm();
      syncChips();
      Sound.pop(1);
      toast("Your wish is back");
    };
    $("fWish").placeholder = CHIPS[0][1](yearNow());
    $("fFrom").value = store.get("from", "");
    let typing = 0;
    $("fTo").addEventListener("input", () => {
      World.setCard(clean($("fTo").value, 18), yearNow());
      clearTimeout(typing);
      typing = setTimeout(() => World.poke("sign"), 260);
    });
    $("form").addEventListener("submit", e => {
      e.preventDefault();
      const to = clean($("fTo").value, 18);
      if (!to) { toast("Type your friend's name first"); $("fTo").focus(); return; }
      card = { to, from: clean($("fFrom").value, 18), pet: card.pet, wish: clean($("fWish").value, 90), year: yearNow() };
      store.set("from", card.from);
      if (document.activeElement) document.activeElement.blur();
      role = "preview";
      track("card_created");
      createShortLink(card);
      toEnvelope();
    });

    $("envArt").onclick = openEnvelope;
    $("btnOpen").onclick = openEnvelope;
    $("envSkip").onclick = skipEnvelope;
    $("envBack").onclick = toMaker;
    $("wa").addEventListener("click", async e => {
      track("wa_share");
      if (!shortPromise) return;
      e.preventDefault();
      const url = await readyLink(800);
      const href = "https://wa.me/?text=" + encodeURIComponent(message() + " " + url);
      $("wa").href = href;
      const win = window.open(href, "_blank", "noopener");
      if (!win) location.href = href;
    });
    $("btnCopy").onclick = copyLink;
    $("btnShareLink").onclick = async () => {
      track("native_share");
      const url = await readyLink(650);
      navigator.share({ text: message(), url }).catch(err => {
        if (err && err.name !== "AbortError") copyLink();
      });
    };
    $("btnPicture").onclick = showPicture;
    $("btnEdit").onclick = toMaker;
    $("btnNew").onclick = () => { forgetLink(); $("fTo").value = ""; $("fWish").value = ""; prevWish = ""; $("wishUndo").hidden = true; $("fFrom").value = store.get("from", ""); pickPet(card.pet, false); toMaker(); };
    $("btnBack").onclick = () => { forgetLink(); $("fTo").value = card.from; $("fFrom").value = card.to; $("fWish").value = ""; prevWish = ""; $("wishUndo").hidden = true; toMaker(); };
    $("posterSave").onclick = savePicture;
    $("posterShare").onclick = () => {
      track("poster_saved");
      navigator.share({ files: [new File([posterBlob], fileName(), { type: "image/jpeg" })] }).catch(() => {});
    };
    $("posterClose").onclick = () => { $("poster").hidden = true; };
    $("poster").addEventListener("click", e => { if (e.target === $("poster")) $("poster").hidden = true; });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("poster").hidden) $("poster").hidden = true; });

    const bindDrawer = (id, getCollapsed, setCollapsed) => {
      const el = $(id);
      let startY = null, swiped = false;
      el.addEventListener("pointerdown", e => { startY = e.clientY; swiped = false; });
      el.addEventListener("pointermove", e => {
        if (startY === null || swiped) return;
        const dy = e.clientY - startY;
        if (Math.abs(dy) > 22) { swiped = true; setCollapsed(dy > 0); Sound.unlock(); Sound.pop(dy > 0 ? 0 : 2); }
      });
      el.addEventListener("pointerup", () => { startY = null; });
      el.addEventListener("pointercancel", () => { startY = null; });
      el.addEventListener("click", () => {
        if (swiped) { swiped = false; return; }
        Sound.unlock();
        const next = !getCollapsed();
        setCollapsed(next);
        Sound.pop(next ? 0 : 2);
      });
    };
    bindDrawer("footToggle", () => $("foot").classList.contains("collapsed"), setFootCollapsed);
    bindDrawer("makerToggle", () => $("maker").classList.contains("collapsed"), setMakerCollapsed);

    touch();
    window.addEventListener("resize", layout);
    window.addEventListener("hashchange", () => {
      if (shortCardId() || readLink()) location.reload();
      else if (role !== "maker") toMaker();
    });
    countdown();
    setInterval(countdown, 500);
  }

  function boot() {
    const cid = shortCardId();
    if (cid) {
      screen("");
      Show.seal();
      World.jump();
      fetch("/api/card/" + encodeURIComponent(cid))
        .then(r => (r.ok ? r.json() : null))
        .then(parseCardObj)
        .then(got => {
          if (got) {
            pickPet(got.pet, false);
            card = got;
            role = "got";
            toEnvelope();
          } else {
            forgetLink();
            pickPet(store.get("pet", any(BUDDIES).id), false);
            toMaker();
          }
          World.jump();
        })
        .catch(() => {
          forgetLink();
          pickPet(store.get("pet", any(BUDDIES).id), false);
          toMaker();
          World.jump();
        });
      return;
    }
    const got = readLink();
    pickPet(got ? got.pet : store.get("pet", any(BUDDIES).id), false);
    if (got) { card = got; role = "got"; toEnvelope(); }
    else toMaker();
    World.jump();
  }

  return { init, boot, layout, tick, get card() { return card; }, get role() { return role; } };
})();
