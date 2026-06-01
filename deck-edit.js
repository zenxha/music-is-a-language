/* ===== Music as a Language — inline slide editing =====
 *
 * PowerPoint-style "click the text and type" editing, layered on top of the
 * static slides without touching the live diagrams.
 *
 * How it works:
 *   1. Every editable text block gets a stable id (data-edit-id) derived from
 *      its position. Interactive widgets (Harmony, Dynamics, the heatmap phone,
 *      any <button>/<svg>) are excluded so editing can't desync their JS.
 *   2. Saved edits are a patch map { editId: innerHTML }. On load we fetch the
 *      map (DeckStore: cloud or local) and apply it over the static seed — so
 *      present mode and collaborators always see the latest text.
 *   3. In edit mode the editable blocks become contenteditable; typing is
 *      captured (debounced) and persisted via DeckStore.
 *
 * Structural edits (add / reorder / delete slides) are handled by the deck-stage
 * thumbnail rail and are out of scope for this content layer for now.
 */
(function () {
  "use strict";

  // Leaf text blocks worth editing.
  var EDITABLE_SEL = [
    "h1", "h2", "h3",
    ".eyebrow", ".credits", ".kicker", ".lead", ".sub", ".cue",
    ".dkicker", ".dtitle", ".dnote", ".big-num",
    ".col-h", ".row-l", ".row-r",
    ".state .n", ".state h3", ".state p",
    ".meta span:not(.dot)",
    ".handprompt .q span:last-child",
    ".ph .lab", ".ph .sub",
    // Interactive-diagram labels. Multi-state text (captions, the chord-swap
    // labels, per-mode descriptions) lives in the DOM and only toggles
    // visibility, so it's safe to edit — the JS never overwrites it.
    ".tlab",
    ".chord .step", ".chord .feel .lbl", ".chord .roman .lbl",
    ".capline",
    ".dynlbl", ".wline",
    ".ptop", ".taplabel", ".countlabel",
    ".legendlabel",
  ].join(",");

  // Leave alone: anything inside an <svg> (generated geometry) and the live
  // tap counter (a JS-written number).
  var EXCLUDE_SEL = "svg, #liveCount";

  var stage, slides = [], edits = {}, editing = false;
  var statusEl = null, toggleBtn = null;

  function $slides() {
    return [].filter.call(stage.children, function (el) { return el.tagName === "SECTION"; });
  }

  // Assign stable ids in document order, once.
  function tagEditables() {
    slides.forEach(function (slide, si) {
      var n = 0;
      slide.querySelectorAll(EDITABLE_SEL).forEach(function (el) {
        if (el.closest(EXCLUDE_SEL)) return;
        // Don't nest editables inside one another.
        if (el.parentElement && el.parentElement.closest("[data-edit-id]")) return;
        if (!el.hasAttribute("data-edit-id")) el.setAttribute("data-edit-id", "s" + si + "." + (n));
        n++;
      });
    });
  }

  function applyEdits(map) {
    Object.keys(map).forEach(function (id) {
      var el = stage.querySelector('[data-edit-id="' + id + '"]');
      if (el && el.innerHTML !== map[id]) el.innerHTML = map[id];
    });
  }

  function captureFrom(el) {
    var id = el.getAttribute("data-edit-id");
    if (!id) return;
    edits[id] = el.innerHTML;
    DeckStore.save(edits);
  }

  // ---- edit mode ----
  function setEditing(on) {
    editing = on;
    stage.classList.toggle("deck-editing", on);
    stage.querySelectorAll("[data-edit-id]").forEach(function (el) {
      if (on) {
        el.setAttribute("contenteditable", "true");
        el.setAttribute("spellcheck", "true");
      } else {
        el.removeAttribute("contenteditable");
        el.removeAttribute("spellcheck");
      }
    });
    if (toggleBtn) {
      toggleBtn.textContent = on ? "✓ Done" : "✎ Edit";
      if (on) toggleBtn.setAttribute("data-on", "");
      else toggleBtn.removeAttribute("data-on");
    }
    if (on) {
      // Land on the active slide's first editable for a clear starting point.
      var active = stage.querySelector("section[data-deck-active] [data-edit-id]");
      if (active) active.focus();
    } else {
      DeckStore.flush();
    }
  }

  // Pull in collaborators' changes when we regain focus, unless we're mid-edit.
  async function refresh() {
    if (editing || DeckStore.hasPending()) return;
    var res = await DeckStore.load();
    edits = res.edits || {};
    applyEdits(edits);
  }

  function setStatus(s) {
    if (!statusEl) return;
    var map = {
      saving: "Saving…",
      cloud: "✓ Saved · synced",
      local: "✓ Saved on this device",
    };
    statusEl.textContent = map[s] || "";
    statusEl.title = s === "local"
      ? "Cloud sync isn't set up yet — edits are saved in this browser. See README to deploy."
      : (s === "cloud" ? "Saved to the shared cloud deck — collaborators will see it." : "");
  }

  // ---- chrome ----
  var STYLE =
    "deck-stage.deck-editing [data-edit-id]{cursor:text;border-radius:3px;" +
    "outline:1px dashed transparent;outline-offset:3px;" +
    "transition:outline-color .15s,background .15s}" +
    "deck-stage.deck-editing [data-edit-id]:hover{outline-color:var(--line-2,rgba(0,0,0,.28))}" +
    "deck-stage.deck-editing [data-edit-id]:focus{outline:2px solid #D97757;" +
    "background:rgba(217,119,87,.07)}" +
    "[data-edit-id]:focus{outline:none}" +
    // Labels living inside interactive controls (chords, mode buttons) must
    // stay text-selectable so the caret lands when you click to edit.
    "deck-stage.deck-editing .chord,deck-stage.deck-editing .modes button," +
    "deck-stage.deck-editing [contenteditable]{-webkit-user-select:text;user-select:text}" +
    ".deck-edit{position:fixed;top:14px;right:16px;z-index:2147483646;display:flex;" +
    "align-items:center;gap:10px;font:12px/1.4 ui-sans-serif,system-ui,-apple-system,sans-serif}" +
    ".deck-edit__toggle{appearance:none;border:.5px solid rgba(0,0,0,.12);cursor:pointer;" +
    "background:rgba(250,249,247,.86);-webkit-backdrop-filter:blur(20px) saturate(160%);" +
    "backdrop-filter:blur(20px) saturate(160%);color:#29261b;font:inherit;font-weight:600;" +
    "padding:7px 13px;border-radius:9px;box-shadow:0 8px 28px rgba(0,0,0,.16)}" +
    ".deck-edit__toggle:hover{background:rgba(250,249,247,.98)}" +
    ".deck-edit__toggle[data-on]{background:#D97757;color:#fff;border-color:transparent}" +
    ".deck-edit__status{color:rgba(41,38,27,.62);background:rgba(250,249,247,.7);" +
    "-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);padding:5px 10px;" +
    "border-radius:8px;white-space:nowrap;min-height:1em}" +
    ".deck-edit__status:empty{display:none}" +
    "@media print{.deck-edit{display:none!important}}" +
    "@media (max-width:640px){.deck-edit{top:8px;right:8px}}";

  function buildBar() {
    var style = document.createElement("style");
    style.textContent = STYLE;
    document.head.appendChild(style);

    var bar = document.createElement("div");
    bar.className = "deck-edit";
    bar.setAttribute("data-omelette-chrome", "");

    statusEl = document.createElement("span");
    statusEl.className = "deck-edit__status";

    toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "deck-edit__toggle";
    toggleBtn.textContent = "✎ Edit";
    toggleBtn.title = "Edit slide text (E)";
    toggleBtn.addEventListener("click", function () { setEditing(!editing); });

    bar.appendChild(statusEl);
    bar.appendChild(toggleBtn);
    document.body.appendChild(bar);
  }

  async function init() {
    stage = document.querySelector("deck-stage");
    if (!stage) return;
    slides = $slides();
    tagEditables();

    buildBar();
    DeckStore.subscribe(setStatus);

    // Load saved content and apply over the seed (present mode included).
    var res = await DeckStore.load();
    edits = res.edits || {};
    applyEdits(edits);

    // Capture typing (debounced inside DeckStore).
    stage.addEventListener("input", function (e) {
      if (!editing) return;
      var el = e.target.closest && e.target.closest("[data-edit-id]");
      if (el) captureFrom(el);
    });

    // Keep pasted content plain so the stored markup stays clean.
    stage.addEventListener("paste", function (e) {
      if (!editing) return;
      if (!e.target.closest || !e.target.closest("[data-edit-id]")) return;
      e.preventDefault();
      var text = (e.clipboardData || window.clipboardData).getData("text/plain");
      document.execCommand("insertText", false, text);
    });

    // E toggles edit mode (ignored while typing in a field).
    window.addEventListener("keydown", function (e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      var t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.key === "e" || e.key === "E") { setEditing(!editing); e.preventDefault(); }
      else if (e.key === "Escape" && editing) { setEditing(false); }
    });

    // Converge with collaborators when returning to the tab.
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") refresh();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
