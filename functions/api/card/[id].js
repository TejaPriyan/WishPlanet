export async function onRequestGet({ env, params }) {
  const id = String(params?.id || "");
  if (!/^[A-Za-z0-9]{4,12}$/.test(id)) {
    return Response.json({ error: "invalid_id" }, { status: 400 });
  }
  if (!env.DB) {
    return Response.json({ error: "db_unavailable" }, { status: 503 });
  }

  try {
    const row = await env.DB.prepare(
      `SELECT to_name, from_name, pet, wish, year FROM cards WHERE id = ?`
    )
      .bind(id)
      .first();

    if (!row) {
      return Response.json(
        { error: "not_found" },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    return Response.json(
      {
        to: row.to_name,
        from: row.from_name || "",
        pet: row.pet || "bunny",
        wish: row.wish || "",
        year: Number(row.year) || new Date().getUTCFullYear(),
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, max-age=3600",
          "X-Content-Type-Options": "nosniff",
        },
      }
    );
  } catch {
    return Response.json({ error: "load_failed" }, { status: 500 });
  }
}
