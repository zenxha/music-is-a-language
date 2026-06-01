/* ===== Music as a Language — standalone theme switcher =====
 *
 * A tiny, dependency-free replacement for the design-tool "Tweaks" panel.
 * Switches the three theme axes the deck supports and writes them as
 * attributes on <html>, which deck.css keys off of:
 *
 *   data-type     spectral | newsreader | source   (typeface)
 *   data-paper    warm | neutral | cool             (paper tint)
 *   data-dividers dark | light                       (section divider style)
 *
 * Choices persist to localStorage. After each change we dispatch a
 * `tweakchange` CustomEvent on window so <deck-stage> re-styles its
 * thumbnail rail to match (it listens for exactly that event).
 *
 * The control is presentation chrome, not a slide — it is marked
 * data-omelette-chrome and hidden when printing/exporting to PDF.
 */
(function () {
  "use strict";

  var AXES = {
    type:     { attr: "data-type",     label: "Typeface", def: "spectral",
                options: [["spectral", "Spectral"], ["newsreader", "Newsreader"], ["source", "Source Serif"]] },
    paper:    { attr: "data-paper",    label: "Paper",    def: "warm",
                options: [["warm", "Warm"], ["neutral", "Neutral"], ["cool", "Cool"]] },
    dividers: { attr: "data-dividers", label: "Dividers", def: "dark",
                options: [["dark", "Ink"], ["light", "Paper"]] },
  };
  var STORE_KEY = "music-deck.theme";
  var root = document.documentElement;

  /* ---- persistence ---- */
  function load() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; }
    catch (e) { return {}; }
  }
  function save(state) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  // Seed from storage, falling back to whatever the <html> tag authored, then
  // the axis default. Apply immediately so the first paint matches.
  var state = {};
  var stored = load();
  Object.keys(AXES).forEach(function (k) {
    var ax = AXES[k];
    state[k] = stored[k] || root.getAttribute(ax.attr) || ax.def;
    root.setAttribute(ax.attr, state[k]);
  });

  function set(k, v) {
    state[k] = v;
    root.setAttribute(AXES[k].attr, v);
    save(state);
    // Let <deck-stage> mirror the change onto its rail thumbnails.
    window.dispatchEvent(new CustomEvent("tweakchange", { detail: { key: k, value: v } }));
    render();
  }

  /* ---- styles ---- */
  var STYLE = `
    .deck-theme { position: fixed; right: 18px; bottom: 18px; z-index: 2147483646;
      font: 12px/1.4 ui-sans-serif, system-ui, -apple-system, sans-serif;
      color: #29261b; user-select: none; }
    .deck-theme__toggle { width: 40px; height: 40px; border-radius: 11px; border: .5px solid rgba(0,0,0,.12);
      background: rgba(250,249,247,.82); -webkit-backdrop-filter: blur(20px) saturate(160%);
      backdrop-filter: blur(20px) saturate(160%); box-shadow: 0 8px 28px rgba(0,0,0,.16);
      cursor: pointer; font-family: Georgia, "Spectral", serif; font-size: 18px; font-style: italic;
      color: #29261b; display: flex; align-items: center; justify-content: center; }
    .deck-theme__toggle:hover { background: rgba(250,249,247,.95); }
    .deck-theme__panel { position: absolute; right: 0; bottom: 50px; width: 232px; padding: 6px 14px 14px;
      background: rgba(250,249,247,.86); -webkit-backdrop-filter: blur(24px) saturate(160%);
      backdrop-filter: blur(24px) saturate(160%); border: .5px solid rgba(255,255,255,.6);
      border-radius: 14px; box-shadow: 0 1px 0 rgba(255,255,255,.5) inset, 0 12px 40px rgba(0,0,0,.2);
      display: none; }
    .deck-theme[data-open] .deck-theme__panel { display: block; }
    .deck-theme__sect { font-size: 10px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase;
      color: rgba(41,38,27,.5); padding: 12px 0 7px; }
    .deck-theme__seg { display: flex; gap: 2px; padding: 2px; border-radius: 8px; background: rgba(0,0,0,.06); }
    .deck-theme__seg button { flex: 1; min-width: 0; appearance: none; border: 0; background: transparent;
      color: rgba(41,38,27,.78); font: inherit; font-weight: 500; padding: 5px 4px; border-radius: 6px;
      cursor: pointer; line-height: 1.2; overflow-wrap: anywhere; }
    .deck-theme__seg button[data-on] { background: rgba(255,255,255,.92); color: #29261b;
      box-shadow: 0 1px 2px rgba(0,0,0,.12); }
    @media print { .deck-theme { display: none !important; } }
    @media (max-width: 640px) { .deck-theme { display: none; } }
  `;

  /* ---- build ---- */
  var wrap = document.createElement("div");
  wrap.className = "deck-theme";
  wrap.setAttribute("data-omelette-chrome", "");

  var toggle = document.createElement("button");
  toggle.className = "deck-theme__toggle";
  toggle.type = "button";
  toggle.title = "Theme";
  toggle.setAttribute("aria-label", "Theme options");
  toggle.textContent = "Aa";
  toggle.addEventListener("click", function () {
    if (wrap.hasAttribute("data-open")) wrap.removeAttribute("data-open");
    else wrap.setAttribute("data-open", "");
  });

  var panel = document.createElement("div");
  panel.className = "deck-theme__panel";

  function render() {
    panel.innerHTML = "";
    Object.keys(AXES).forEach(function (k) {
      var ax = AXES[k];
      var sect = document.createElement("div");
      sect.className = "deck-theme__sect";
      sect.textContent = ax.label;
      var seg = document.createElement("div");
      seg.className = "deck-theme__seg";
      seg.setAttribute("role", "radiogroup");
      ax.options.forEach(function (opt) {
        var b = document.createElement("button");
        b.type = "button";
        b.setAttribute("role", "radio");
        b.textContent = opt[1];
        if (state[k] === opt[0]) { b.setAttribute("data-on", ""); b.setAttribute("aria-checked", "true"); }
        else { b.setAttribute("aria-checked", "false"); }
        b.addEventListener("click", function () { set(k, opt[0]); });
        seg.appendChild(b);
      });
      panel.appendChild(sect);
      panel.appendChild(seg);
    });
  }

  // Close when clicking outside the control.
  document.addEventListener("click", function (e) {
    if (!wrap.contains(e.target)) wrap.removeAttribute("data-open");
  });

  function mount() {
    var style = document.createElement("style");
    style.textContent = STYLE;
    document.head.appendChild(style);
    wrap.appendChild(panel);
    wrap.appendChild(toggle);
    document.body.appendChild(wrap);
    render();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
