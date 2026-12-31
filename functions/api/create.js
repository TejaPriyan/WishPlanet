const PETS = new Set(["bunny", "kitty", "panda", "puppy", "penguin"]);
const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

function clean(text, max) {
  const s = String(text || "")
    .replace(/[\u0000-\u001f\u007f\u200b\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
  const seg = typeof Intl !== "undefined" && Intl.Segmenter
    ? Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(s), x => x.segment)
    : Array.from(s);
  return seg.slice(0, max).join("").trim();
}

function makeId(len = 6) {
  let out = "";
  const limit = 256 - (256 % ALPHABET.length);
  while (out.length < len) {
    const buf = new Uint8Array(len * 2);
    crypto.getRandomValues(buf);
    for (const b of buf) {
      if (b < limit && out.length < len) out += ALPHABET[b % ALPHABET.length];
    }
  }
  return out;
}

export async function onRequestPost({ request, env }) {
  try {
    if (!env.DB) return Response.json({ error: "db_unavailable" }, { status: 503 });

    const origin = request.headers.get("Origin");
    const reqUrl = new URL(request.url);
    if (origin) {
      let originHost = "";
      try { originHost = new URL(origin).host; } catch { return Response.json({ error: "bad_origin" }, { status: 403 }); }
      if (originHost !== reqUrl.host && !originHost.endsWith(".tinywishplanet.pages.dev")) {
        return Response.json({ error: "forbidden" }, { status: 403 });
      }
    }

    const len = Number(request.headers.get("content-length") || 0);
    if (len > 2048) return Response.json({ error: "payload_too_large" }, { status: 413 });

    const raw = await request.text();
    if (raw.length > 2048) return Response.json({ error: "payload_too_large" }, { status: 413 });

    let body;
    try { body = JSON.parse(raw); } catch { return Response.json({ error: "invalid_json" }, { status: 400 }); }

    const to = clean(body?.to, 18);
    if (!to) return Response.json({ error: "missing_to" }, { status: 400 });

    const from = clean(body?.from, 18);
    const pet = PETS.has(body?.pet) ? body.pet : "bunny";
    const wish = clean(body?.wish, 90);
    const nowYear = new Date().getUTCFullYear();
    const y = Number(body?.year);
    const year = Number.isInteger(y) && y >= nowYear - 1 && y <= nowYear + 2 ? y : nowYear;
    const createdAt = new Date().toISOString();

    for (let attempt = 0; attempt < 4; attempt++) {
      const id = makeId(6);
      try {
        await env.DB.prepare(
          `INSERT INTO cards (id, to_name, from_name, pet, wish, year, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
          .bind(id, to, from, pet, wish, year, createdAt)
          .run();

        const shortUrl = `${reqUrl.origin}/#c/${id}`;
        return Response.json(
          { id, url: shortUrl },
          {
            status: 201,
            headers: {
              "Cache-Control": "no-store",
              "X-Content-Type-Options": "nosniff",
            },
          }
        );
      } catch (err) {
        const msg = String(err?.message || "");
        if (!msg.includes("UNIQUE") && !msg.includes("PRIMARY KEY")) throw err;
      }
    }

    return Response.json({ error: "collision_retry_exhausted" }, { status: 503 });
  } catch {
    return Response.json({ error: "create_failed" }, { status: 500 });
  }
}
