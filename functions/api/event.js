const ALLOWED = new Set([
  "card_created",
  "envelope_opened",
  "wa_share",
  "link_copy",
  "native_share",
  "poster_saved",
]);

export async function onRequestPost({ request, env }) {
  try {
    if (!env.DB) return new Response(null, { status: 204 });

    // Light same-origin check to block casual external spam (still allows sendBeacon/fetch)
    const origin = request.headers.get("Origin");
    const host = new URL(request.url).host;
    if (origin) {
      let originHost = "";
      try { originHost = new URL(origin).host; } catch { return new Response(null, { status: 403 }); }
      if (originHost !== host && !originHost.endsWith(".tinywishplanet.pages.dev")) {
        return new Response(null, { status: 403 });
      }
    }

    const body = await request.json().catch(() => null);
    const event = typeof body?.e === "string" ? body.e : "";
    if (!ALLOWED.has(event)) {
      return new Response(null, { status: 400 });
    }

    const day = new Date().toISOString().slice(0, 10);
    await env.DB.prepare(
      `INSERT INTO daily_stats (day, event, count) VALUES (?, ?, 1)
       ON CONFLICT(day, event) DO UPDATE SET count = count + 1`
    )
      .bind(day, event)
      .run();

    return new Response(null, {
      status: 204,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    // Never surface tracking errors to visitors
    return new Response(null, { status: 204 });
  }
}
