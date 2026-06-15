/* =====================================================================
   Music as a Language — Live Theory Toolkit
   Plain JS. Data model + interactive keyboard + resource wiring.
   Reference key: C MAJOR (all diatonic triads are white keys).
   ===================================================================== */
(function () {
  "use strict";

  /* ---------------- pitch helpers ---------------- */
  // pitch classes: C=0 C#=1 D=2 D#=3 E=4 F=5 F#=6 G=7 G#=8 A=9 A#=10 B=11
  const WHITE = [0, 2, 4, 5, 7, 9, 11];           // C D E F G A B
  const BLACK_AFTER = new Set([0, 2, 5, 7, 9]);   // a black key follows C,D,F,G,A

  /* ---------------- the diatonic set of C major ---------------- */
  const DIATONIC = [
    { rn: "I",    name: "C",   quality: "major", fn: "T",  root: 0,  pcs: [0, 4, 7],   notes: ["C", "E", "G"],   feel: "Home. Complete rest — nothing needs to happen." },
    { rn: "ii",   name: "Dm",  quality: "minor", fn: "PD", root: 2,  pcs: [2, 5, 9],   notes: ["D", "F", "A"],   feel: "Stepping out the front door. A gentle pull forward." },
    { rn: "iii",  name: "Em",  quality: "minor", fn: "T",  root: 4,  pcs: [4, 7, 11],  notes: ["E", "G", "B"],   feel: "Pensive. Half-home, half-away — the in-between chord." },
    { rn: "IV",   name: "F",   quality: "major", fn: "PD", root: 5,  pcs: [5, 9, 0],   notes: ["F", "A", "C"],   feel: "A lift. Opens the door and lets light in." },
    { rn: "V",    name: "G",   quality: "major", fn: "D",  root: 7,  pcs: [7, 11, 2],  notes: ["G", "B", "D"],   feel: "Tension. Wants to go home, and badly." },
    { rn: "vi",   name: "Am",  quality: "minor", fn: "T",  root: 9,  pcs: [9, 0, 4],   notes: ["A", "C", "E"],   feel: "The relative minor — home's sadder sibling." },
    { rn: "vii°", name: "B°",  quality: "dim",   fn: "D",  root: 11, pcs: [11, 2, 5],  notes: ["B", "D", "F"],   feel: "Unstable. It can't sit still — it has to resolve." }
  ];

  /* ---------------- secondary dominants (the black key appears) ---------------- */
  const SECONDARY = [
    { label: "V7/vi", name: "E7", root: 4,  pcs: [4, 8, 11, 2], notes: ["E", "G♯", "B", "D"], black: [8],    blackNote: "G♯",     target: "vi · A minor", headline: true,
      text: "The famous one. iii → III7: that G♮ becomes G♯ and E minor turns into E7 — the sound everyone notices but can't name." },
    { label: "V7/V",  name: "D7", root: 2,  pcs: [2, 6, 9, 0],  notes: ["D", "F♯", "A", "C"], black: [6],    blackNote: "F♯",     target: "V · G major",
      text: "ii → II7. Raise F to F♯ and Dm becomes D7, leaning hard into G. The most common one in pop music." },
    { label: "V7/ii", name: "A7", root: 9,  pcs: [9, 1, 4, 7],  notes: ["A", "C♯", "E", "G"], black: [1],    blackNote: "C♯",     target: "ii · D minor",
      text: "vi → VI7. A7 borrows G's job for a moment to point straight at D minor." },
    { label: "V7/iii",name: "B7", root: 11, pcs: [11, 3, 6, 9], notes: ["B", "D♯", "F♯", "A"],black: [3, 6], blackNote: "D♯ & F♯", target: "iii · E minor",
      text: "Two new black keys at once — a strong, dramatic pull toward E minor." },
    { label: "V7/IV", name: "C7", root: 0,  pcs: [0, 4, 7, 10], notes: ["C", "E", "G", "B♭"], black: [10],   blackNote: "B♭",     target: "IV · F major",
      text: "Even home can lean. Add a B♭ to C and suddenly it points at F." }
  ];

  /* ---------------- borrowed chords / modal mixture ---------------- */
  const BORROWED = [
    { label: "iv",   name: "Fm", root: 5,  pcs: [5, 8, 0],   notes: ["F", "A♭", "C"],  black: [8],     blackNote: "A♭",
      text: "The heartbreak chord. Minor iv where you expect major IV — A♮ slides down to A♭. Instantly bittersweet." },
    { label: "v",    name: "Gm", root: 7,  pcs: [7, 10, 2],  notes: ["G", "B♭", "D"],  black: [10],    blackNote: "B♭",
      text: "Minor v — the dominant with its teeth filed down. Instead of yanking you home it just sighs toward it. All over pop and folk." },
    { label: "♭VII", name: "B♭", root: 10, pcs: [10, 2, 5],  notes: ["B♭", "D", "F"],  black: [10],    blackNote: "B♭",
      text: "Borrowed from rock and modal writing. A B♭ chord inside a C song — earthy, anthemic." },
    { label: "♭VI",  name: "A♭", root: 8,  pcs: [8, 0, 3],   notes: ["A♭", "C", "E♭"], black: [8, 3],  blackNote: "A♭ & E♭",
      text: "Big and cinematic. A lift from below — think the swell before a final chorus." },
    { label: "♭III", name: "E♭", root: 3,  pcs: [3, 7, 10],  notes: ["E♭", "G", "B♭"], black: [3, 10], blackNote: "E♭ & B♭",
      text: "Bluesy brightness from an unexpected place. A favourite of soul and gospel." },
    { label: "♭II",  name: "D♭", root: 1,  pcs: [1, 5, 8],   notes: ["D♭", "F", "A♭"], black: [1, 8],  blackNote: "D♭ & A♭",
      text: "The Neapolitan — operatic, dramatic substitute for ii. Pure tension." }
  ];

  /* ===================================================================
     KEYBOARD
     =================================================================== */
  const WK = 64, BK = 40, NW = 15; // white-key width, black-key width, # white keys (2 octaves + C)

  function buildKeyboard(container) {
    container.style.width = (WK * NW) + "px";
    let html = "";
    for (let i = 0; i < NW; i++) {
      const oct = Math.floor(i / 7), pc = WHITE[i % 7], abs = oct * 12 + pc;
      html += '<div class="key wk" data-pc="' + pc + '" data-abs="' + abs + '" style="left:' + (i * WK) + 'px"><span class="lbl"></span></div>';
    }
    for (let i = 0; i < NW - 1; i++) {
      const oct = Math.floor(i / 7), pc = WHITE[i % 7];
      if (BLACK_AFTER.has(pc)) {
        const bpc = (pc + 1) % 12, abs = oct * 12 + pc + 1;
        html += '<div class="key bk" data-pc="' + bpc + '" data-abs="' + abs + '" style="left:' + (i * WK + WK - BK / 2) + 'px"><span class="lbl"></span></div>';
      }
    }
    container.innerHTML = html;
  }

  // Build one clean ascending voicing from the root (octave 0), so the chord
  // reads as a single shape rather than smeared across the whole keyboard.
  function primaryVoicing(chord) {
    const set = new Set();
    let prev = -1;
    chord.pcs.forEach(function (pc, idx) {
      let abs = pc;
      if (idx > 0) { while (abs <= prev) abs += 12; }
      set.add(abs); prev = abs;
    });
    return set;
  }

  function clearKeyboard(container) {
    container.querySelectorAll(".key").forEach(function (k) {
      k.classList.remove("tone", "root", "on", "ghost");
      k.querySelector(".lbl").textContent = "";
    });
  }

  // chord: { pcs:[], notes:[], root }
  function highlight(container, chord, animate) {
    clearKeyboard(container);
    if (!chord) return;
    const map = {};
    chord.pcs.forEach(function (pc, i) { map[pc] = chord.notes[i]; });
    const prim = primaryVoicing(chord);   // abs values of the focus octave
    const keys = container.querySelectorAll(".key");
    keys.forEach(function (k) {
      const pc = +k.dataset.pc, abs = +k.dataset.abs;
      if (prim.has(abs)) {
        k.classList.add("tone", "on");
        if (abs === chord.root) k.classList.add("root");
        k.querySelector(".lbl").textContent = map[pc];
      } else if (pc in map) {
        k.classList.add("tone", "ghost");   // same note in other octaves — faded
      }
    });
    if (animate) {
      // brief flash on the focus-octave black key(s)
      container.querySelectorAll(".bk.tone:not(.ghost)").forEach(function (k) {
        k.classList.remove("flash"); void k.offsetWidth; k.classList.add("flash");
      });
    }
  }

  /* ===================================================================
     READOUT renderers
     =================================================================== */
  const QWORD = { major: "major triad", minor: "minor triad", dim: "diminished triad" };
  const FN = { T: { name: "Tonic", mark: "●" }, PD: { name: "Pre-dominant", mark: "▽" }, D: { name: "Dominant", mark: "◆" } };

  function diaOut(d) {
    return '' +
      '<div class="ro-head"><span class="ro-rn">' + d.rn + '</span><span class="ro-name">' + d.name + '</span>' +
      '<span class="ro-q">' + QWORD[d.quality] + '</span></div>' +
      '<div class="ro-fn"><i>' + FN[d.fn].mark + '</i> ' + FN[d.fn].name + '</div>' +
      '<div class="ro-notes">' + d.notes.join("  ·  ") + '</div>' +
      '<p class="ro-feel">' + d.feel + '</p>';
  }

  function chromaOut(d, kind) {
    const tline = d.target
      ? '<div class="ro-target">resolves to <b>' + d.target + '</b></div>'
      : '<div class="ro-target">substitutes for the diatonic chord</div>';
    return '' +
      '<div class="ro-head"><span class="ro-rn">' + d.label + '</span><span class="ro-name">' + d.name + '</span></div>' +
      tline +
      '<div class="ro-black">new ' + (d.black.length > 1 ? "black keys" : "black key") + ': <span class="hot">' + d.blackNote + '</span></div>' +
      '<p class="ro-feel">' + d.text + '</p>';
  }

  /* ===================================================================
     SLIDE 5 — THE DIATONIC SET (hero)
     =================================================================== */
  function initDiatonic() {
    const row = document.getElementById("diaRow");
    const kbd = document.getElementById("diaKbd");
    const out = document.getElementById("diaOut");
    if (!row || !kbd) return;

    row.innerHTML = DIATONIC.map(function (d, i) {
      return '<button class="chord-card' + (i === 0 ? " active" : "") + '" data-i="' + i + '">' +
        '<span class="cc-rn">' + d.rn + '</span>' +
        '<span class="cc-name">' + d.name + '</span>' +
        '<span class="cc-q">' + (d.quality === "dim" ? "dim" : d.quality) + '</span>' +
        '<span class="cc-fn">' + FN[d.fn].mark + '</span>' +
        '</button>';
    }).join("");

    function pick(i) {
      [].forEach.call(row.children, function (b, j) { b.classList.toggle("active", j === i); });
      highlight(kbd, DIATONIC[i]);
      out.innerHTML = diaOut(DIATONIC[i]);
    }
    row.querySelectorAll(".chord-card").forEach(function (b) { b.onclick = function () { pick(+b.dataset.i); }; });
    pick(0);
  }

  /* ===================================================================
     OPTION BOARDS — Secondary dominants & Borrowed chords
     =================================================================== */
  function initOptionBoard(prefix, data, kind) {
    const opts = document.getElementById(prefix + "Opts");
    const kbd = document.getElementById(prefix + "Kbd");
    const out = document.getElementById(prefix + "Out");
    if (!opts || !kbd) return;

    opts.innerHTML = data.map(function (d, i) {
      return '<button class="opt' + (i === 0 ? " active" : "") + '" data-i="' + i + '">' +
        '<span class="opt-l">' + d.label + '</span>' +
        '<span class="opt-n">' + d.name + '</span>' +
        '</button>';
    }).join("");

    function pick(i) {
      [].forEach.call(opts.children, function (b, j) { b.classList.toggle("active", j === i); });
      highlight(kbd, data[i], true);
      out.innerHTML = chromaOut(data[i], kind);
    }
    opts.querySelectorAll(".opt").forEach(function (b) { b.onclick = function () { pick(+b.dataset.i); }; });
    pick(0);
  }

  /* ===================================================================
     SLIDE 9 — LIVE ANALYSIS SCRATCHPAD
     =================================================================== */
  function initScratch() {
    const pal = document.getElementById("scrPal");
    const strip = document.getElementById("scrStrip");
    const kbd = document.getElementById("scrKbd");
    const note = document.getElementById("scrNote");
    if (!pal || !strip || !kbd) return;

    const PALETTE = []
      .concat(DIATONIC.map(function (d) { return { name: d.name, rn: d.rn, pcs: d.pcs, notes: d.notes, root: d.root, chromatic: false }; }))
      .concat(SECONDARY.map(function (d) { return { name: d.name, rn: d.label, pcs: d.pcs, notes: d.notes, root: d.root, chromatic: true, blackNote: d.blackNote }; }))
      .concat(BORROWED.map(function (d) { return { name: d.name, rn: d.label, pcs: d.pcs, notes: d.notes, root: d.root, chromatic: true, blackNote: d.blackNote }; }));

    function palBtn(p, i) {
      return '<button class="pal-btn' + (p.chromatic ? " chro" : "") + '" data-i="' + i + '">' +
        '<span class="pb-name">' + p.name + '</span><span class="pb-rn">' + p.rn + '</span></button>';
    }
    pal.innerHTML =
      '<div class="pal-group"><span class="pal-h">In the key</span><div class="pal-wrap">' +
        PALETTE.slice(0, 7).map(palBtn).join("") + '</div></div>' +
      '<div class="pal-group"><span class="pal-h">Secondary dominants</span><div class="pal-wrap">' +
        PALETTE.slice(7, 12).map(function (p, i) { return palBtn(p, i + 7); }).join("") + '</div></div>' +
      '<div class="pal-group"><span class="pal-h">Borrowed</span><div class="pal-wrap">' +
        PALETTE.slice(12).map(function (p, i) { return palBtn(p, i + 12); }).join("") + '</div></div>';

    const prog = [];
    function renderStrip() {
      if (!prog.length) {
        strip.innerHTML = '<div class="strip-empty">Click chords as you work the song out — the analysis builds itself.</div>';
        return;
      }
      strip.innerHTML = prog.map(function (c, idx) {
        return '<div class="chip' + (c.chromatic ? " chro" : "") + '">' +
          '<span class="chip-name">' + c.name + '</span>' +
          '<span class="chip-rn">' + c.rn + '</span>' +
          (c.chromatic ? '<span class="chip-flag">↑ ' + c.blackNote + '</span>' : '') +
          '</div>' + (idx < prog.length - 1 ? '<span class="chip-arr">→</span>' : '');
      }).join("");
    }
    function show(p) {
      highlight(kbd, p, p.chromatic);
      note.innerHTML = p.chromatic
        ? '<b>' + p.name + '</b> — outside the key. New: <span class="hot">' + p.blackNote + '</span> &nbsp;·&nbsp; ' + p.notes.join("  ·  ")
        : '<b>' + p.name + '</b> &nbsp;<span class="rn">' + p.rn + '</span>&nbsp;·&nbsp; ' + p.notes.join("  ·  ");
    }

    pal.querySelectorAll(".pal-btn").forEach(function (b) {
      b.onclick = function () {
        const p = PALETTE[+b.dataset.i];
        prog.push(p); renderStrip(); show(p);
      };
    });
    document.getElementById("scrUndo").onclick = function () { prog.pop(); renderStrip(); };
    document.getElementById("scrClear").onclick = function () { prog.length = 0; renderStrip(); clearKeyboard(kbd); note.textContent = ""; };
    renderStrip();
  }

  /* ===================================================================
     BOOT
     =================================================================== */
  function boot() {
    document.querySelectorAll(".kbd").forEach(buildKeyboard);
    initDiatonic();
    initOptionBoard("sec", SECONDARY, "secondary");
    initOptionBoard("bor", BORROWED, "borrowed");
    initScratch();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
