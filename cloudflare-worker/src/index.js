
const TMDB_API = "https://api.themoviedb.org";

function allowedOrigin(origin) {
  if (!origin) return true;

  return origin === "https://mv.pikid71.me" ||
    /^https:\/\/([a-z0-9-]+\.)*pikid71\.me$/i.test(origin);
}

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Accept",
    "Vary": "Origin"
  };
}

function json(data, status, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...headers
    }
  });
}

function validPath(path) {
  return (
    /^\/3\/movie\/(?:popular|now_playing|upcoming|top_rated)$/.test(path) ||
    /^\/3\/tv\/(?:popular|airing_today|on_the_air|top_rated)$/.test(path) ||
    /^\/3\/(?:movie|tv)\/[1-9]\d*$/.test(path) ||
    /^\/3\/search\/(?:movie|tv)$/.test(path) ||
    /^\/3\/tv\/[1-9]\d*\/season\/[1-9]\d*$/.test(path)
  );
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");

    if (!allowedOrigin(origin)) {
      return json({ error: "Origin not allowed" }, 403);
    }

    const cors = corsHeaders(origin);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    if (request.method !== "GET") {
      return json({ error: "Method not allowed" }, 405, cors);
    }

    const incoming = new URL(request.url);

    if (incoming.pathname === "/health") {
      return json({ ok: true, service: "moovie-tmdb-proxy" }, 200, cors);
    }

    if (!validPath(incoming.pathname)) {
      return json({ error: "Endpoint not allowed" }, 404, cors);
    }

    if (!env.TMDB_API_KEY) {
      return json({ error: "TMDB key not configured" }, 500, cors);
    }

    const upstream = new URL(TMDB_API + incoming.pathname);

    for (const key of ["page", "query", "include_adult"]) {
      const value = incoming.searchParams.get(key);

      if (value !== null) {
        upstream.searchParams.set(key, value);
      }
    }

    const page = upstream.searchParams.get("page");
    if (page && (!/^\d+$/.test(page) ||
        Number(page) < 1 || Number(page) > 500)) {
      return json({ error: "Invalid page" }, 400, cors);
    }

    const query = upstream.searchParams.get("query");
    if (query !== null && (!query.trim() || query.length > 200)) {
      return json({ error: "Invalid query" }, 400, cors);
    }

    upstream.searchParams.set("api_key", env.TMDB_API_KEY);

    try {
      const response = await fetch(upstream, {
        headers: { Accept: "application/json" }
      });

      return new Response(await response.text(), {
        status: response.status,
        headers: {
          ...cors,
          "Content-Type": "application/json",
          "Cache-Control": "no-store"
        }
      });
    } catch {
      return json({ error: "Could not reach TMDB" }, 502, cors);
    }
  }
};
