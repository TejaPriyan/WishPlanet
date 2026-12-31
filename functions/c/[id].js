function safeJsonForHtml(obj) {
  return JSON.stringify(obj)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export async function onRequestHead(ctx) {
  const res = await onRequestGet(ctx);
  return new Response(null, { status: res.status, headers: res.headers });
}

export async function onRequestGet({ request, env, params }) {
  const reqUrl = new URL(request.url);
  const id = String(params?.id || "");
  if (!/^[A-Za-z0-9]{4,12}$/.test(id) || !env.DB) {
    return Response.redirect(`${reqUrl.origin}/`, 302);
  }

  let row;
  try {
    row = await env.DB.prepare(
      `SELECT to_name, from_name, pet, wish, year FROM cards WHERE id = ?`
    )
      .bind(id)
      .first();
  } catch {
    return Response.redirect(`${reqUrl.origin}/`, 302);
  }

  if (!row) {
    return Response.redirect(`${reqUrl.origin}/`, 302);
  }

  const assetRes = await env.ASSETS.fetch(new URL("/", request.url));
  if (!assetRes.ok) {
    return Response.redirect(`${reqUrl.origin}/`, 302);
  }

  const card = {
    to: row.to_name,
    from: row.from_name || "",
    pet: row.pet || "bunny",
    wish: row.wish || "",
    year: Number(row.year) || new Date().getUTCFullYear(),
  };

  const pageTitle = card.from
    ? `${card.from} made ${card.to} a tiny planet \u2728`
    : `Someone made ${card.to} a tiny planet \u2728`;
  const pageUrl = `${reqUrl.origin}/c/${id}`;
  const cardScript = `<script id="wp-card" type="application/json">${safeJsonForHtml(card)}</script>`;

  const rewritten = new HTMLRewriter()
    .on("title", {
      element(el) {
        el.setInnerContent(pageTitle);
      },
    })
    .on('meta[property="og:title"]', {
      element(el) {
        el.setAttribute("content", pageTitle);
      },
    })
    .on('meta[property="og:url"]', {
      element(el) {
        el.setAttribute("content", pageUrl);
      },
    })
    .on('meta[name="robots"]', {
      element(el) {
        el.setAttribute("content", "noindex, nofollow");
      },
    })
    .on('link[rel="canonical"]', {
      element(el) {
        el.setAttribute("href", pageUrl);
      },
    })
    .on('meta[name="twitter:title"]', {
      element(el) {
        el.setAttribute("content", pageTitle);
      },
    })
    .on('script[src="three.min.js"]', {
      element(el) {
        el.setAttribute("src", "/three.min.js");
      },
    })
    .on("head", {
      element(el) {
        el.append(cardScript, { html: true });
      },
    })
    .transform(assetRes);

  const headers = new Headers(rewritten.headers);
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set("Cache-Control", "public, max-age=3600");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "no-referrer");

  return new Response(rewritten.body, {
    status: 200,
    headers,
  });
}
