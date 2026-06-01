/* Vercel serverless function — shared deck content store.
 *
 *   GET  /api/deck?id=<deckId>   → { edits: { editId: html, … } }
 *   PUT  /api/deck?id=<deckId>   ← { edits: { … } }   (last write wins)
 *
 * Backed by a Redis/KV store over its REST API. Provision one on Vercel
 * (Storage → Upstash Redis / KV); the integration injects KV_REST_API_URL and
 * KV_REST_API_TOKEN automatically. With no store configured the function
 * returns 501 so the client transparently falls back to localStorage.
 *
 * Zero npm dependencies — uses the global fetch on Vercel's Node runtime.
 */
const REST_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const REST_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

// Version history: keep the last N snapshots of the prior state, but throttle
// so a burst of autosaves doesn't flood the list — at most one snapshot per
// HIST_MIN_MS. Tune HIST_MAX up for longer retention.
const HIST_MAX = 50;
const HIST_MIN_MS = 90 * 1000;

async function redis(command) {
  const r = await fetch(REST_URL, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + REST_TOKEN,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
  });
  if (!r.ok) throw new Error("kv " + r.status + " " + (await r.text()));
  return r.json(); // { result: <value> }
}

function deckKey(id) {
  // Constrain id to a safe, bounded key.
  const safe = String(id || "music-as-a-language").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
  return "deck:" + (safe || "music-as-a-language");
}

module.exports = async (req, res) => {
  const id = (req.query && req.query.id) || "music-as-a-language";
  const key = deckKey(id);
  const histKey = key + ":history";

  res.setHeader("Cache-Control", "no-store");

  if (!REST_URL || !REST_TOKEN) {
    // No store wired up — tell the client to use its local fallback.
    res.status(501).json({ error: "store-not-configured" });
    return;
  }

  try {
    if (req.method === "GET") {
      const hist = req.query && req.query.history;

      // ?history=list → lightweight metadata for each snapshot (newest first).
      if (hist === "list") {
        const { result } = await redis(["LRANGE", histKey, "0", "-1"]);
        const list = (result || []).map((s, i) => {
          try {
            const v = JSON.parse(s);
            return { index: i, updatedAt: v.updatedAt || null, count: v.edits ? Object.keys(v.edits).length : 0 };
          } catch (e) { return { index: i, updatedAt: null, count: 0 }; }
        });
        res.status(200).json({ history: list });
        return;
      }

      // ?history=<n> → the full snapshot at that index.
      if (hist !== undefined && hist !== "") {
        const idx = parseInt(hist, 10);
        if (Number.isNaN(idx)) { res.status(400).json({ error: "bad-index" }); return; }
        const { result } = await redis(["LINDEX", histKey, String(idx)]);
        const data = result ? JSON.parse(result) : null;
        if (!data) { res.status(404).json({ error: "no-such-version" }); return; }
        res.status(200).json(data);
        return;
      }

      const { result } = await redis(["GET", key]);
      const data = result ? JSON.parse(result) : { edits: {} };
      res.status(200).json(data);
      return;
    }

    if (req.method === "PUT" || req.method === "POST") {
      let body = req.body;
      if (typeof body === "string") { try { body = JSON.parse(body || "{}"); } catch (e) { body = {}; } }
      const edits = (body && body.edits) || {};

      // Snapshot the prior version before overwriting (best-effort, throttled).
      try {
        const prev = (await redis(["GET", key])).result;
        if (prev) {
          let snap = true;
          const topRaw = (await redis(["LINDEX", histKey, "0"])).result;
          if (topRaw) {
            try { snap = (Date.now() - (JSON.parse(topRaw).updatedAt || 0)) > HIST_MIN_MS; } catch (e) {}
          }
          if (snap) {
            await redis(["LPUSH", histKey, prev]);
            await redis(["LTRIM", histKey, "0", String(HIST_MAX - 1)]);
          }
        }
      } catch (e) { /* history is best-effort; never block a save */ }

      await redis(["SET", key, JSON.stringify({ edits, updatedAt: Date.now() })]);
      res.status(200).json({ ok: true });
      return;
    }

    res.setHeader("Allow", "GET, PUT");
    res.status(405).json({ error: "method-not-allowed" });
  } catch (e) {
    res.status(500).json({ error: String((e && e.message) || e) });
  }
};
