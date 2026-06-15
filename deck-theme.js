/* ===== Music as a Language — standalone theme switcher =====
 *
 * A tiny, dependency-free replacement for the design-tool "Tweaks" panel,
 * shared by the deck and the toolkit. Each page's theme is described by a list
 * of axes; an axis writes either an attribute on <html> (e.g. data-paper) or a
 * CSS custom property (e.g. --accent). Choices persist to localStorage (keyed
 * per deck so the two pages don't clobber each other) and dispatch a
 * `tweakchange` event so <deck-stage> restyles its thumbnail rail to match.
 *
 * A page can define window.DECK_THEME (an array of axes) before this loads to
 * override the defaults below. Axis shape:
 *   { key, label, attr|cssVar, def, options: [[value, label], …] }
 *
 * The control is presentation chrome, not a slide — marked data-omelette-chrome
 * and hidden when printing/exporting to PDF.
 */
(function () {
  "use strict";

  var DEFAULT_AXES = [
    { key: "type", label: "Typeface", attr: "data-type", def: "spectral",
      options: [["spectral", "Spectral"], ["newsreader", "Newsreader"], ["source", "Source Serif"]] },
    { key: "paper", label: "Paper", attr: "data-paper", def: "warm",
      options: [["warm", "Warm"], ["neutral", "Neutral"], ["cool", "Cool"]] },
    { key: "dividers", label: "Dividers", attr: "data-dividers", def: "dark",
      options: [["dark", "Ink"], ["light", "Paper"]] },
  ];

  var AXES = (window.DECK_THEME && window.DECK_THEME.length) ? window.DECK_THEME : DEFAULT_AXES;
  // Per-deck key so the deck (dividers) and toolkit (accent) keep separate prefs.
  var STORE_KEY = "music-deck.theme" + (window.DECK_ID ? "." + window.DECK_ID : "");
  var root = document.documentElement;

  function axisFor(key) {
    for (var i = 0; i < AXES.length; i++) if (AXES[i].key === key) return AXES[i];
    return null;
  }
  function applyAxis(ax, value) {
    if (ax.attr) root.setAttribute(ax.attr, value);
    else if (ax.cssVar) root.style.setProperty(ax.cssVar, value);
  }
  function currentValue(ax) {
    if (ax.attr) return root.getAttribute(ax.attr);
    if (ax.cssVar) { var v = root.style.getPropertyValue(ax.cssVar); return v ? v.trim() : ""; }
    return "";
  }
  function isColor(v) { return /^(oklch|rgb|hsl|#)/i.test(String(v)); }

  /* ---- persistence ---- */
  function load() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (e) { return {}; }
  }
  function save(state) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  // Seed from storage → whatever the page authored → axis default. Apply now.
  var state = {};
  var stored = load();
  AXES.forEach(function (ax) {
    state[ax.key] = stored[ax.key] || currentValue(ax) || ax.def;
    applyAxis(ax, state[ax.key]);
  });

  function set(key, v) {
    var ax = axisFor(key);
    if (!ax) return;
    state[key] = v;
    applyAxis(ax, v);
    save(state);
    window.dispatchEvent(new CustomEvent("tweakchange", { detail: { key: key, value: v } }));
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
      cursor: pointer; line-height: 1.2; overflow-wrap: anywhere; display: flex; align-items: center;
      justify-content: center; gap: 5px; }
    .deck-theme__seg button[data-on] { background: rgba(255,255,255,.92); color: #29261b;
      box-shadow: 0 1px 2px rgba(0,0,0,.12); }
    .deck-theme__sw { width: 11px; height: 11px; border-radius: 50%; flex: 0 0 auto;
      box-shadow: 0 0 0 .5px rgba(0,0,0,.2) inset; }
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
    AXES.forEach(function (ax) {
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
        // Colour axes get a swatch dot before the label.
        if (ax.cssVar && isColor(opt[0])) {
          var sw = document.createElement("span");
          sw.className = "deck-theme__sw";
          sw.style.background = opt[0];
          b.appendChild(sw);
        }
        b.appendChild(document.createTextNode(opt[1]));
        if (state[ax.key] === opt[0]) { b.setAttribute("data-on", ""); b.setAttribute("aria-checked", "true"); }
        else { b.setAttribute("aria-checked", "false"); }
        b.addEventListener("click", function () { set(ax.key, opt[0]); });
        seg.appendChild(b);
      });
      panel.appendChild(sect);
      panel.appendChild(seg);
    });
  }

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
