/* ===== Music as a Language — content store (cloud + local fallback) =====
 *
 * Async, last-write-wins persistence for slide-content edits. The deck stores
 * a flat patch map  { editId: innerHTML, … }  for one deck, keyed by deck id
 * (override with ?deck=<id> in the URL for a second deck).
 *
 * Strategy:
 *   • load()  — try the cloud API (GET /api/deck?id=…). If it answers, that's
 *               the shared truth; mirror it into localStorage as a cache.
 *               If the API is missing/unconfigured (e.g. running on a plain
 *               static server, or before KV is set up on Vercel), fall back to
 *               the localStorage cache so editing still works offline.
 *   • save()  — debounced. Writes the localStorage cache immediately (instant,
 *               never lost) and pushes to the cloud in the background.
 *
 * No realtime/multiplayer; collaborators converge on refresh/refocus.
 */
window.DeckStore = (function () {
  "use strict";

  var params = new URLSearchParams(location.search);
  // ?deck= wins; otherwise a page can set window.DECK_ID (the toolkit does);
  // otherwise the main deck's default.
  var DECK_ID = params.get("deck") || window.DECK_ID || "music-as-a-language";
  var API = "/api/deck?id=" + encodeURIComponent(DECK_ID);
  var LS_KEY = "music-deck.content." + DECK_ID;

  var subs = [];
  function emit(status) { subs.forEach(function (fn) { try { fn(status); } catch (e) {} }); }
  function subscribe(fn) { subs.push(fn); return function () { subs = subs.filter(function (f) { return f !== fn; }); }; }

  function readLocal() {
    try { return JSON.parse(localStorage.getItem(LS_KEY)) || {}; } catch (e) { return {}; }
  }
  function writeLocal(edits) {
    try { localStorage.setItem(LS_KEY, JSON.stringify(edits)); } catch (e) {}
  }

  // True once a cloud round-trip succeeds; null = unknown, false = unavailable.
  var cloudOK = null;

  async function load() {
    try {
      var r = await fetch(API, { cache: "no-store" });
      if (r.ok) {
        cloudOK = true;
        var data = await r.json();
        var edits = (data && data.edits) || {};
        writeLocal(edits); // cache the shared truth
        return { edits: edits, source: "cloud" };
      }
      // 501 = store not configured; any non-OK → use local cache.
      cloudOK = false;
    } catch (e) {
      cloudOK = false;
    }
    // No status emitted on load — the bar reports cloud-vs-local on first save,
    // where "Saved on this device" is accurate rather than misleading.
    return { edits: readLocal(), source: "local" };
  }

  var timer = null, pending = null, inFlight = false;

  function save(edits) {
    pending = edits;
    writeLocal(edits);          // local cache is always current, instantly
    emit("saving");
    clearTimeout(timer);
    timer = setTimeout(flush, 700);
  }

  async function flush() {
    if (pending == null || inFlight) return;
    var edits = pending; pending = null; inFlight = true;
    try {
      var r = await fetch(API, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ edits: edits }),
      });
      cloudOK = r.ok;
      emit(r.ok ? "cloud" : "local");
    } catch (e) {
      cloudOK = false;
      emit("local"); // local cache already written; not lost
    } finally {
      inFlight = false;
      if (pending != null) flush(); // a save landed mid-flight
    }
  }

  // Version history (cloud only). Returns null when unavailable so the UI can
  // explain that history needs the deployed cloud store.
  async function historyList() {
    try {
      var r = await fetch(API + "&history=list", { cache: "no-store" });
      if (r.ok) { var d = await r.json(); return d.history || []; }
    } catch (e) {}
    return null;
  }
  async function historyGet(index) {
    try {
      var r = await fetch(API + "&history=" + encodeURIComponent(index), { cache: "no-store" });
      if (r.ok) return await r.json();
    } catch (e) {}
    return null;
  }

  return {
    DECK_ID: DECK_ID,
    load: load,
    save: save,
    flush: flush,
    subscribe: subscribe,
    historyList: historyList,
    historyGet: historyGet,
    cloudAvailable: function () { return cloudOK === true; },
    hasPending: function () { return pending != null || inFlight; },
  };
})();
