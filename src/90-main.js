/* ---------- start ---------- */
if (!World || !UI) {
  $("fallbackText").textContent = typeof THREE === "undefined"
    ? "The 3D library didn\u2019t load. Check your internet connection and reload."
    : "This browser can\u2019t show 3D, so the planet can\u2019t appear here. Try Chrome or Safari.";
  $("fallback").hidden = false;
  $("mute").hidden = true;
  return;
}
UI.init();
UI.boot();

/* pictures with words on them are painted again once the cute letters have arrived */
const repaint = () => { World.redraw(); UI.layout(); };
if (document.fonts && document.fonts.load) {
  Promise.all(['800 40px "Baloo 2"', '700 40px "Gaegu"'].map(f => document.fonts.load(f))).then(repaint, () => {});
  /* names in other scripts fetch their letters later, when first shown */
  document.fonts.addEventListener("loadingdone", repaint);
}
window.addEventListener("load", repaint);

let last = performance.now(), frames = 0, spent = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) { last = now; return; }
  const gap = now - last, dt = clamp(gap / 1000, 0, .066);
  last = now;
  if (gap < 200) {
    spent += gap;
    if (++frames === 90) { if (spent / frames > 27) World.lighten(); frames = spent = 0; }
  }
  Show.update(dt);
  World.render();
  UI.tick();
}
requestAnimationFrame(frame);

