const LABELS = [
  ["card_created", "Cards created"],
  ["envelope_opened", "Envelopes opened"],
  ["wa_share", "WhatsApp shares"],
  ["link_copy", "Links copied"],
  ["native_share", "Native shares"],
  ["poster_saved", "Story posters saved"],
];

function emptyMap() {
  return Object.fromEntries(LABELS.map(([k]) => [k, 0]));
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const wantJson =
    url.searchParams.get("format") === "json" ||
    (request.headers.get("Accept") || "").includes("application/json");

  if (!env.DB) {
    return Response.json({ error: "DB binding missing" }, { status: 500 });
  }

  const todayKey = new Date().toISOString().slice(0, 10);
  let totalRows, dailyRows;
  try {
    [{ results: totalRows }, { results: dailyRows }] = await Promise.all([
      env.DB.prepare(
        `SELECT event, SUM(count) AS total FROM daily_stats GROUP BY event`
      ).all(),
      env.DB.prepare(
        `SELECT day, event, count FROM daily_stats ORDER BY day DESC, event ASC LIMIT 120`
      ).all(),
    ]);
  } catch {
    return Response.json({ error: "stats_unavailable" }, { status: 503 });
  }

  const totals = emptyMap();
  for (const r of totalRows || []) {
    if (r.event in totals) totals[r.event] = Number(r.total) || 0;
  }

  const byDay = {};
  for (const r of dailyRows || []) {
    if (!byDay[r.day]) byDay[r.day] = emptyMap();
    if (r.event in byDay[r.day]) byDay[r.day][r.event] = Number(r.count) || 0;
  }
  const today = byDay[todayKey] || emptyMap();

  const totalShares = totals.wa_share + totals.link_copy + totals.native_share;
  const shareRate =
    totals.card_created > 0
      ? Math.round((totalShares / totals.card_created) * 100)
      : 0;

  const payload = {
    updatedAt: new Date().toISOString(),
    totals,
    today,
    totalShares,
    shareRatePercent: shareRate,
    days: byDay,
  };

  const headers = {
    "Cache-Control": "public, max-age=30",
    "X-Content-Type-Options": "nosniff",
  };

  if (wantJson) {
    return Response.json(payload, { headers });
  }

  const cardsHtml = LABELS.map(
    ([key, label]) =>
      `<div class="stat"><div class="num">${totals[key].toLocaleString("en-US")}</div><div class="lbl">${label}</div><div class="sub">Today: ${today[key].toLocaleString("en-US")}</div></div>`
  ).join("");

  const dayEntries = Object.entries(byDay).slice(0, 7);
  const rowsHtml = dayEntries.length
    ? dayEntries
        .map(
          ([day, d]) =>
            `<tr><td>${day}</td><td>${d.card_created}</td><td>${d.envelope_opened}</td><td>${d.wa_share}</td><td>${d.link_copy + d.native_share}</td><td>${d.poster_saved}</td></tr>`
        )
        .join("")
    : `<tr><td colspan="6" style="text-align:center;color:#7d6b99">No events recorded yet — create or share a card!</td></tr>`;

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Tiny Wish Planet · Live Stats</title>
<style>
  body{margin:0;min-height:100vh;padding:24px 16px;box-sizing:border-box;font-family:system-ui,-apple-system,sans-serif;background:linear-gradient(180deg,#1a1444,#2b2164 55%,#7c4789);color:#2c1a47}
  .wrap{max-width:760px;margin:0 auto}
  .card{background:#fff8ee;border:3px solid #2c1a47;border-radius:24px;box-shadow:0 6px 0 #2c1a47;padding:20px;margin-bottom:18px}
  h1{margin:0 0 4px;font-size:28px}
  .note{margin:0;color:#7d6b99;font-size:14px}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:12px;margin-top:16px}
  .stat{background:#e9deff;border:2.5px solid #2c1a47;border-radius:16px;padding:12px;text-align:center}
  .num{font-size:32px;font-weight:800;line-height:1.1}
  .lbl{font-size:14px;font-weight:700;margin-top:4px}
  .sub{font-size:12px;color:#5c4a7a;margin-top:2px}
  .pill{display:inline-block;margin-top:12px;background:#ffd45c;border:2px solid #2c1a47;border-radius:999px;padding:4px 12px;font-size:13px;font-weight:700}
  table{width:100%;border-collapse:collapse;margin-top:12px;font-size:14px}
  th,td{padding:8px 6px;border-bottom:1.5px solid #e2d6f4;text-align:right}
  th:first-child,td:first-child{text-align:left;font-weight:700}
  .scroll{overflow-x:auto}
  a{color:#d93973;font-weight:700;text-decoration:none}
</style>
</head>
<body>
<div class="wrap">
  <div class="card">
    <h1>Tiny Wish Planet · Stats</h1>
    <p class="note">Anonymous aggregate event totals — no visitor IPs, cookies, or tracking profiles. Refreshes every 30s.</p>
    <div class="pill">Total shares: ${totalShares.toLocaleString("en-US")} · Shares/card: ${shareRate}%</div>
    <div class="grid">${cardsHtml}</div>
  </div>
  <div class="card">
    <h2 style="margin:0;font-size:19px">Last 7 Days (UTC)</h2>
    <div class="scroll">
      <table>
        <thead><tr><th>Date</th><th>Created</th><th>Opened</th><th>WhatsApp</th><th>Copy/Share</th><th>Posters</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
    <p class="note" style="margin-top:14px">For visitor count, countries &amp; devices, check <a href="https://dash.cloudflare.com/" target="_blank" rel="noopener">Cloudflare Web Analytics</a>. · <a href="?format=json">JSON</a> · <a href="/">Back to Wish Planet</a></p>
  </div>
</div>
</body>
</html>`;

  return new Response(html, {
    headers: { ...headers, "Content-Type": "text/html; charset=utf-8" },
  });
}
