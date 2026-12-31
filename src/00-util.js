/* ---------- small helpers ---------- */
const TAU = Math.PI * 2;
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const span = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const easeOut = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeBack = t => { t = clamp(t, 0, 1); const c = 2.1; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = makeRng((Date.now() % 100000) + 2027);
const rr = (a, b) => a + rand() * (b - a);
const any = list => list[Math.floor(rand() * list.length)];

function canvas2d(w, h) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}

const store = {
  get(k, d) { try { const v = localStorage.getItem("wish-planet." + k); return v === null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem("wish-planet." + k, v); } catch (e) { /* storage can be unavailable */ } },
};

const calm = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

/* the New Year the card is about: from October on it is the coming one */
function yearNow(now = new Date()) { return now.getMonth() < 9 ? now.getFullYear() : now.getFullYear() + 1; }

const segmenter = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
function graphemes(s) {
  if (!s) return [];
  if (segmenter) return Array.from(segmenter.segment(s), x => x.segment);
  return s.match(/.\ufe0f?|\s/gu) || Array.from(s);
}
/* encode characters that chat apps (WhatsApp, Telegram, SMS) otherwise strip or split */
const enc = s => encodeURIComponent(s).replace(/[.!'()*]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase());

/* names and wishes come from a link, so they are trimmed and cut to size (by whole letters) */
function clean(text, max) {
  /* phones type curly apostrophes, which the crayon letters draw with a big gap, so they are made straight */
  const s = String(text || "").replace(/[\u0000-\u001f\u007f\u200b\u202a-\u202e\u2066-\u2069]/g, "").replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ").trim();
  return graphemes(s).slice(0, max).join("").trim();
}
/* letters can only be coloured one by one where they don't join up */
const separable = s => /^[\u0020-\u024f\u2019\u2764\ufe0f]*$/.test(s);

let toastTimer = 0;
function toast(msg, ms = 2400) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("on"), ms);
}

const FONT_ROUND = '"Baloo 2", "Noto Sans", system-ui, sans-serif';
const FONT_CUTE = '"Gaegu", "Comic Sans MS", "Comic Neue", cursive';
const RAINBOW = ["#ff7fa6", "#ffb457", "#ffe066", "#8ee59b", "#7fd3ff", "#b9a2ff", "#ff9fd4"];
