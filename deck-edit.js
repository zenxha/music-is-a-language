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
    // Toolkit (v2) prose: concept/heading text, toolbox cards, function
    // columns, the diatonic note, and the closing takeaways. (h2.stitle is
    // already covered by the "h2" selector above.)
    ".tbx .tt", ".tbx .td",
    ".fn-name", ".fn-sub", ".fn-desc", ".fn-cadence",
    ".dia-note", ".tk-lead", ".tk-body",
  ].join(",");

  // Leave alone: anything inside an <svg> (generated geometry), the live tap
  // counter, and the toolkit's JS-generated widgets (keyboards, chord cards,
  // option boards, readouts, the live-analysis palette/strip/note). Excluded by
  // id where a class would also catch deck content (e.g. .readout exists on
  // both the toolkit and the deck's harmony slide).
  var EXCLUDE_SEL = "svg, #liveCount, .kbd, .chord-row, .opt-row, " +
    "#diaOut, #secOut, #borOut, #scrPal, #scrStrip, #scrNote";

  var stage, slides = [], edits = {}, editing = false;
  var seed = {};                       // original innerHTML per editable id
  var seedImg = {};                    // original src per photo slot (data-edit-img)
  var statusEl = null, toggleBtn = null, backupsBtn = null, panel = null;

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

  // Remember each editable's original text (and each photo slot's default src)
  // so a restore/import can fully reset to a snapshot — including reverting
  // fields the snapshot doesn't mention.
  function captureSeed() {
    stage.querySelectorAll("[data-edit-id]").forEach(function (el) {
      seed[el.getAttribute("data-edit-id")] = el.innerHTML;
    });
    stage.querySelectorAll("[data-edit-img]").forEach(function (el) {
      var img = el.querySelector("img");
      seedImg[el.getAttribute("data-edit-img")] = img ? img.getAttribute("src") || "" : "";
    });
  }

  // Point a photo slot's <img> at a src (uploaded data-URL or the seed path),
  // creating the <img> if needed and clearing the "missing" state so onerror
  // can re-evaluate the new src.
  function setSlotImage(slot, src) {
    var img = slot.querySelector("img");
    if (!img) {
      img = document.createElement("img");
      img.setAttribute("onerror", "this.classList.add('missing')");
      slot.insertBefore(img, slot.firstChild);
    }
    img.classList.remove("missing");
    img.src = src || "";
  }

  // Authoritative render of a full edit map: text ids fall back to their seed
  // HTML; image ids fall back to their seed src (the photos/… default).
  function applyState(map) {
    stage.querySelectorAll("[data-edit-id]").forEach(function (el) {
      var id = el.getAttribute("data-edit-id");
      var html = (map && id in map) ? map[id] : seed[id];
      if (html != null && el.innerHTML !== html) el.innerHTML = html;
    });
    stage.querySelectorAll("[data-edit-img]").forEach(function (el) {
      var id = el.getAttribute("data-edit-img");
      setSlotImage(el, (map && map[id]) || seedImg[id]);
    });
  }

  // Replace the whole edit map (restore / import / revert) and persist — the
  // save snapshots the prior version first, so this is itself undoable.
  function applyFullState(map) {
    edits = Object.assign({}, map || {});
    applyState(edits);
    DeckStore.save(edits);
  }

  function captureFrom(el) {
    var id = el.getAttribute("data-edit-id");
    if (!id) return;
    edits[id] = el.innerHTML;
    DeckStore.save(edits);
  }

  // ---- photo upload ----
  // Downscale a picked image to a JPEG data-URL small enough to live in the
  // shared store (these go in the same edits map, so keep them light). Steps
  // quality down until under the byte budget.
  function downscale(file, maxDim, budget) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var im = new Image();
      im.onload = function () {
        var scale = Math.min(1, maxDim / Math.max(im.width, im.height));
        var cw = Math.max(1, Math.round(im.width * scale));
        var ch = Math.max(1, Math.round(im.height * scale));
        var c = document.createElement("canvas");
        c.width = cw; c.height = ch;
        c.getContext("2d").drawImage(im, 0, 0, cw, ch);
        URL.revokeObjectURL(url);
        var q = 0.85, out = c.toDataURL("image/jpeg", q);
        while (out.length > budget && q > 0.4) { q -= 0.1; out = c.toDataURL("image/jpeg", q); }
        resolve(out);
      };
      im.onerror = function () { URL.revokeObjectURL(url); reject(new Error("bad image")); };
      im.src = url;
    });
  }

  function pickImage(slot) {
    var id = slot.getAttribute("data-edit-img");
    if (!id) return;
    var inp = document.createElement("input");
    inp.type = "file";
    inp.accept = "image/*";
    inp.addEventListener("change", function () {
      var f = inp.files && inp.files[0];
      if (!f) return;
      // 800px, ≤~240k chars each → three photos + text stay under the store's
      // ~1MB value limit (they share one edits blob).
      downscale(f, 800, 240000).then(function (dataUrl) {
        setSlotImage(slot, dataUrl);
        edits[id] = dataUrl;
        DeckStore.save(edits);
      }).catch(function () { alert("Couldn't read that image — try a different file."); });
    });
    inp.click();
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
    applyState(edits);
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
    // Backups button reuses the toggle look but stays neutral (no accent).
    ".deck-edit__backups{appearance:none;border:.5px solid rgba(0,0,0,.12);cursor:pointer;" +
    "background:rgba(250,249,247,.86);-webkit-backdrop-filter:blur(20px) saturate(160%);" +
    "backdrop-filter:blur(20px) saturate(160%);color:#29261b;font:inherit;font-weight:600;" +
    "padding:7px 13px;border-radius:9px;box-shadow:0 8px 28px rgba(0,0,0,.16)}" +
    ".deck-edit__backups:hover{background:rgba(250,249,247,.98)}" +
    ".deck-edit__panel{position:fixed;top:58px;right:16px;z-index:2147483646;width:300px;" +
    "max-height:calc(100vh - 80px);overflow:auto;display:none;flex-direction:column;gap:2px;" +
    "padding:12px 14px 14px;background:rgba(250,249,247,.92);" +
    "-webkit-backdrop-filter:blur(24px) saturate(160%);backdrop-filter:blur(24px) saturate(160%);" +
    "border:.5px solid rgba(255,255,255,.6);border-radius:14px;" +
    "box-shadow:0 1px 0 rgba(255,255,255,.5) inset,0 12px 40px rgba(0,0,0,.2);" +
    "font:12px/1.45 ui-sans-serif,system-ui,-apple-system,sans-serif;color:#29261b}" +
    ".deck-edit__panel[data-open]{display:flex}" +
    ".deck-edit__sect{font-size:10px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;" +
    "color:rgba(41,38,27,.5);padding:10px 0 6px}.deck-edit__sect:first-child{padding-top:0}" +
    ".deck-edit__btn{appearance:none;border:.5px solid rgba(0,0,0,.12);cursor:pointer;" +
    "background:rgba(255,255,255,.7);color:#29261b;font:inherit;font-weight:500;text-align:left;" +
    "padding:7px 10px;border-radius:8px;width:100%;margin-bottom:6px}" +
    ".deck-edit__btn:hover{background:#fff}" +
    ".deck-edit__btn.danger{color:#a23;border-color:rgba(170,34,34,.25)}" +
    ".deck-edit__row{display:flex;align-items:center;gap:8px;justify-content:space-between;" +
    "padding:6px 0;border-top:.5px solid rgba(0,0,0,.07)}" +
    ".deck-edit__row b{font-weight:600}.deck-edit__row span{color:rgba(41,38,27,.55)}" +
    ".deck-edit__restore{appearance:none;border:.5px solid rgba(0,0,0,.15);cursor:pointer;" +
    "background:rgba(255,255,255,.8);font:inherit;font-weight:500;padding:4px 9px;border-radius:7px;flex:0 0 auto}" +
    ".deck-edit__restore:hover{background:#fff}" +
    ".deck-edit__note{color:rgba(41,38,27,.55);padding:4px 0}" +
    "@media print{.deck-edit,.deck-edit__panel{display:none!important}}" +
    "@media (max-width:640px){.deck-edit{top:8px;right:8px}.deck-edit__panel{top:52px;right:8px;width:auto;left:8px}}";

  function buildBar() {
    var style = document.createElement("style");
    style.textContent = STYLE;
    document.head.appendChild(style);

    var bar = document.createElement("div");
    bar.className = "deck-edit";
    bar.setAttribute("data-omelette-chrome", "");

    statusEl = document.createElement("span");
    statusEl.className = "deck-edit__status";

    backupsBtn = document.createElement("button");
    backupsBtn.type = "button";
    backupsBtn.className = "deck-edit__backups";
    backupsBtn.textContent = "₟ Backups";
    backupsBtn.title = "History, export & restore";
    backupsBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      if (panel.hasAttribute("data-open")) panel.removeAttribute("data-open");
      else openPanel();
    });

    toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "deck-edit__toggle";
    toggleBtn.textContent = "✎ Edit";
    toggleBtn.title = "Edit slide text (E)";
    toggleBtn.addEventListener("click", function () { setEditing(!editing); });

    bar.appendChild(statusEl);
    bar.appendChild(backupsBtn);
    bar.appendChild(toggleBtn);
    document.body.appendChild(bar);

    panel = document.createElement("div");
    panel.className = "deck-edit__panel";
    panel.setAttribute("data-omelette-chrome", "");
    panel.addEventListener("click", function (e) { e.stopPropagation(); });
    document.body.appendChild(panel);
    document.addEventListener("click", function () { panel.removeAttribute("data-open"); });
  }

  // ---- backups: export / import / history / restore / revert ----
  function timeAgo(ts) {
    if (!ts) return "—";
    var s = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (s < 60) return s + "s ago";
    if (s < 3600) return Math.round(s / 60) + "m ago";
    if (s < 86400) return Math.round(s / 3600) + "h ago";
    return Math.round(s / 86400) + "d ago";
  }

  function exportBackup() {
    var blob = new Blob([JSON.stringify({ deck: DeckStore.DECK_ID, exportedAt: Date.now(), edits: edits }, null, 2)],
      { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "deck-edits-" + DeckStore.DECK_ID + "-" + new Date().toISOString().slice(0, 10) + ".json";
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  function importBackup() {
    var inp = document.createElement("input");
    inp.type = "file";
    inp.accept = "application/json,.json";
    inp.addEventListener("change", function () {
      var f = inp.files && inp.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var data = JSON.parse(reader.result);
          var map = (data && data.edits && typeof data.edits === "object") ? data.edits
            : (data && typeof data === "object") ? data : null;
          if (!map) throw new Error("no edits");
          if (!confirm("Import this backup? It replaces the current text (you can undo via History).")) return;
          applyFullState(map);
          panel.removeAttribute("data-open");
        } catch (e) { alert("Couldn't read that file as a deck backup."); }
      };
      reader.readAsText(f);
    });
    inp.click();
  }

  function revertToOriginal() {
    if (!confirm("Clear ALL edits and return to the original slide text? (Undoable via History.)")) return;
    applyFullState({});
    panel.removeAttribute("data-open");
  }

  async function restoreVersion(index) {
    var snap = await DeckStore.historyGet(index);
    if (!snap) { alert("Couldn't load that version."); return; }
    if (!confirm("Restore this version? The current text is snapshotted first, so you can undo.")) return;
    applyFullState(snap.edits || {});
    panel.removeAttribute("data-open");
  }

  function sectionTitle(label) {
    var d = document.createElement("div");
    d.className = "deck-edit__sect";
    d.textContent = label;
    return d;
  }
  function panelButton(label, cls, fn) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "deck-edit__btn" + (cls ? " " + cls : "");
    b.textContent = label;
    b.addEventListener("click", fn);
    return b;
  }

  async function openPanel() {
    panel.innerHTML = "";
    panel.setAttribute("data-open", "");

    panel.appendChild(sectionTitle("Local backup"));
    panel.appendChild(panelButton("⭳  Save a copy to my computer", "", exportBackup));
    panel.appendChild(panelButton("⭱  Import a backup file…", "", importBackup));
    panel.appendChild(panelButton("↺  Revert to original text", "danger", revertToOriginal));

    panel.appendChild(sectionTitle("Version history"));
    var note = document.createElement("div");
    note.className = "deck-edit__note";
    note.textContent = "Loading…";
    panel.appendChild(note);

    var list = await DeckStore.historyList();
    note.remove();
    if (list == null) {
      var n = document.createElement("div");
      n.className = "deck-edit__note";
      n.textContent = "Automatic version history needs the deployed cloud store. Locally, use Save a copy above.";
      panel.appendChild(n);
      return;
    }
    if (!list.length) {
      var e0 = document.createElement("div");
      e0.className = "deck-edit__note";
      e0.textContent = "No earlier versions yet — they appear here as edits are saved.";
      panel.appendChild(e0);
      return;
    }
    list.forEach(function (v) {
      var row = document.createElement("div");
      row.className = "deck-edit__row";
      var meta = document.createElement("div");
      meta.innerHTML = "<b>" + timeAgo(v.updatedAt) + "</b> &nbsp;<span>" + v.count + " edit" + (v.count === 1 ? "" : "s") + "</span>";
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "deck-edit__restore";
      btn.textContent = "Restore";
      btn.addEventListener("click", function () { restoreVersion(v.index); });
      row.appendChild(meta);
      row.appendChild(btn);
      panel.appendChild(row);
    });
  }

  async function init() {
    stage = document.querySelector("deck-stage");
    if (!stage) return;
    slides = $slides();
    tagEditables();
    captureSeed();

    buildBar();
    DeckStore.subscribe(setStatus);

    // Load saved content and apply over the seed (present mode included).
    var res = await DeckStore.load();
    edits = res.edits || {};
    applyState(edits);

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

    // Click a photo slot in edit mode → upload/replace its image.
    stage.addEventListener("click", function (e) {
      if (!editing) return;
      var slot = e.target.closest && e.target.closest("[data-edit-img]");
      if (slot) { e.preventDefault(); pickImage(slot); }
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
