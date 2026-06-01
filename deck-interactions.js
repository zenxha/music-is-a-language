/* ===== Music as a Language — interactive diagrams ===== */
(function () {
  "use strict";

  /* ---------- helpers ---------- */
  function smoothPath(pts) {
    if (pts.length < 2) return "";
    let d = "M " + pts[0][0] + " " + pts[0][1];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
      const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += " C " + c1x + " " + c1y + " " + c2x + " " + c2y + " " + p2[0] + " " + p2[1];
    }
    return d;
  }

  // Show exactly one child whose [attr] equals value; the rest hide via the
  // [data-on] CSS rule. Labels/captions live in the DOM so they stay editable —
  // we only toggle visibility here, never overwrite their text.
  function showOne(nodes, attr, value) {
    nodes.forEach((n) => {
      if (n.getAttribute(attr) === value) n.setAttribute("data-on", "");
      else n.removeAttribute("data-on");
    });
  }

  /* =====================================================
     HARMONY EXPLORER
     ===================================================== */
  function initHarmony() {
    const root = document.getElementById("harmony");
    if (!root) return;
    const arcPath = document.getElementById("arcPath");
    const arcDot = document.getElementById("arcDot");
    const swapBtn = document.getElementById("swapBtn");
    const chords = [...root.querySelectorAll("#chords .chord")];
    const caplines = [...root.querySelectorAll("#harmCap .capline")];
    const chord3 = chords[3];
    const chord3States = chord3 ? [...chord3.querySelectorAll(".lbl[data-state]")] : [];
    const xs = [125, 375, 625, 875];
    const yNorm = [185, 140, 70, 190];
    const yDecep = [185, 140, 70, 108];
    let deceptive = false, step = 0;

    function ys() { return deceptive ? yDecep : yNorm; }
    function draw() {
      const pts = xs.map((x, i) => [x, ys()[i]]);
      arcPath.setAttribute("d", smoothPath(pts));
      arcDot.setAttribute("cx", xs[step]);
      arcDot.setAttribute("cy", ys()[step]);
    }
    function setStep(i) {
      step = i;
      chords.forEach((c, j) => c.classList.toggle("active", j === i));
      showOne(caplines, "data-cap", (deceptive && i === 3) ? "decep" : String(i));
      draw();
    }
    function reflectEnding() {
      // Swap reveals the "surprise / deceptive" labels on the final chord.
      showOne(chord3States, "data-state", deceptive ? "swap" : "normal");
    }
    chords.forEach((c) => c.addEventListener("click", () => setStep(+c.dataset.i)));
    swapBtn.addEventListener("click", () => {
      deceptive = !deceptive;
      swapBtn.classList.toggle("on", deceptive);
      swapBtn.textContent = deceptive ? "Restore the ending" : "Swap the ending";
      reflectEnding();
      setStep(step);
    });
    reflectEnding();
    setStep(0);
  }

  /* =====================================================
     DYNAMICS VISUALIZER
     ===================================================== */
  function initDynamics() {
    const root = document.getElementById("dyn");
    if (!root) return;
    const wave = document.getElementById("wave");
    const wlines = [...root.querySelectorAll("#wlab .wline")];
    const btns = [...root.querySelectorAll("#dynModes button")];
    const N = 160, W = 1000, mid = 200;
    function gen(mode) {
      const pts = [];
      for (let k = 0; k <= N; k++) {
        const t = k / N, x = t * W;
        let y;
        if (mode === "soft")        y = mid - Math.sin(t * Math.PI * 6) * 44 * (0.6 + 0.4 * Math.sin(t * Math.PI));
        else if (mode === "loud")   y = mid - Math.sin(t * Math.PI * 6) * 150 * (0.7 + 0.3 * Math.sin(t * Math.PI));
        else if (mode === "smooth") y = mid - Math.sin(t * Math.PI * 3) * 96;
        else { // sharp
          const ph = (t * 7) % 1;
          const env = ph < 0.10 ? ph / 0.10 : Math.max(0, 1 - (ph - 0.10) / 0.90);
          const sign = Math.floor(t * 7) % 2 ? 1 : -1;
          y = mid - sign * env * 128;
        }
        pts.push([x, y]);
      }
      return pts;
    }
    let current = gen("soft");
    function setPoly(pts) { wave.setAttribute("points", pts.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ")); }
    setPoly(current);
    let raf = null;
    function morph(target) {
      if (raf) cancelAnimationFrame(raf);
      const start = current.map((p) => [p[0], p[1]]);
      const t0 = performance.now(), dur = 420;
      function frame(now) {
        const k = Math.min(1, (now - t0) / dur);
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        const cur = target.map((p, i) => [p[0], start[i][1] + (p[1] - start[i][1]) * e]);
        setPoly(cur); current = cur;
        if (k < 1) raf = requestAnimationFrame(frame);
      }
      raf = requestAnimationFrame(frame);
    }
    btns.forEach((b) => b.addEventListener("click", () => {
      btns.forEach((x) => x.classList.toggle("active", x === b));
      const m = b.dataset.m;
      showOne(wlines, "data-m", m);
      morph(gen(m));
    }));
  }

  /* =====================================================
     HEATMAP — audience tap button + live counter
     ===================================================== */
  let audTimer = null, ripTimer = null;
  function startAudience() {
    const btn = document.getElementById("tapBtn");
    const ring = document.getElementById("tapRing");
    const count = document.getElementById("liveCount");
    if (!btn || audTimer) return;
    function pulse() { if (!ring) return; ring.style.animation = "none"; void ring.offsetWidth; ring.style.animation = "ripple .7s ease-out"; }
    btn.onclick = pulse;
    let n = 6;
    audTimer = setInterval(() => {
      n = Math.max(2, Math.min(34, n + Math.round((Math.random() - 0.45) * 8)));
      if (count) count.textContent = n;
    }, 900);
    ripTimer = setInterval(pulse, 1500);
  }
  function stopAudience() {
    if (audTimer) { clearInterval(audTimer); audTimer = null; }
    if (ripTimer) { clearInterval(ripTimer); ripTimer = null; }
  }

  /* =====================================================
     HEATMAP — debrief timeline diagram
     ===================================================== */
  function buildTimeline() {
    const svg = document.getElementById("tlSvg");
    if (!svg) return;
    const W = 1000, H = 410, mid = 175, x0 = 24, x1 = 976;
    let s = 7;
    const rand = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    let html = "";

    // performance waveform — faint mirrored bars
    const bars = 96;
    for (let i = 0; i < bars; i++) {
      const x = x0 + (i / (bars - 1)) * (x1 - x0);
      const env = 0.35 + 0.65 * Math.abs(Math.sin(i / bars * Math.PI * 3.2));
      const a = env * (40 + rand() * 55);
      html += '<line x1="' + x.toFixed(1) + '" y1="' + (mid - a).toFixed(1) + '" x2="' + x.toFixed(1) + '" y2="' + (mid + a).toFixed(1) + '" stroke="var(--line-2)" stroke-width="3" stroke-linecap="round" opacity="0.55"/>';
    }
    html += '<line x1="' + x0 + '" y1="' + mid + '" x2="' + x1 + '" y2="' + mid + '" stroke="var(--line)" stroke-width="1"/>';

    // tap-density curve (sum of gaussians)
    const peaks = [
      { c: 0.21, w: 0.05, h: 1.0, label: "key change" },
      { c: 0.50, w: 0.045, h: 0.86, label: "resolution" },
      { c: 0.74, w: 0.055, h: 0.7, label: "the bridge" },
      { c: 0.36, w: 0.07, h: 0.34 },
      { c: 0.88, w: 0.04, h: 0.42 }
    ];
    const base = 350, top = 70;
    const dpts = [];
    for (let k = 0; k <= 200; k++) {
      const t = k / 200, x = x0 + t * (x1 - x0);
      let v = 0;
      peaks.forEach((p) => { v += p.h * Math.exp(-Math.pow((t - p.c) / p.w, 2)); });
      v = Math.min(1, v);
      dpts.push([x, base - v * (base - top)]);
    }
    const top_d = smoothPath(dpts);
    const area_d = top_d + " L " + x1 + " " + base + " L " + x0 + " " + base + " Z";
    html += '<path d="' + area_d + '" fill="var(--tick)" opacity="0.13" id="tlArea"/>';
    html += '<path d="' + top_d + '" fill="none" stroke="var(--tick)" stroke-width="3.5" id="tlCurve"/>';

    // markers
    peaks.filter((p) => p.label).forEach((p) => {
      const x = x0 + p.c * (x1 - x0);
      html += '<line x1="' + x.toFixed(1) + '" y1="34" x2="' + x.toFixed(1) + '" y2="' + base + '" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="4 6" opacity="0.55"/>';
      html += '<text x="' + (x + 8).toFixed(1) + '" y="28" class="mk-lab">' + p.label + '</text>';
    });

    // time axis
    ["0:00", "0:40", "1:20", "2:00"].forEach((lab, i, arr) => {
      const x = x0 + (i / (arr.length - 1)) * (x1 - x0);
      const anchor = i === 0 ? "start" : (i === arr.length - 1 ? "end" : "middle");
      html += '<text x="' + x.toFixed(1) + '" y="392" class="mk-lab" text-anchor="' + anchor + '">' + lab + "</text>";
    });

    svg.innerHTML = html;

    // animate the density curve drawing in
    const curve = document.getElementById("tlCurve");
    const area = document.getElementById("tlArea");
    if (curve) {
      const len = curve.getTotalLength();
      curve.style.strokeDasharray = len;
      curve.style.strokeDashoffset = len;
      if (area) area.style.opacity = "0";
      requestAnimationFrame(() => {
        curve.style.transition = "stroke-dashoffset 1.3s ease-out";
        curve.style.strokeDashoffset = "0";
        if (area) { area.style.transition = "opacity 1.1s ease-out .3s"; area.style.opacity = "0.13"; }
      });
    }
  }

  /* =====================================================
     BOOT + per-slide lifecycle
     ===================================================== */
  function boot() {
    initHarmony();
    initDynamics();
    const stage = document.querySelector("deck-stage");
    if (!stage) return;
    stage.addEventListener("slidechange", (e) => {
      const slide = e.detail && e.detail.slide;
      if (!slide) return;
      if (slide.querySelector && slide.querySelector("#tapBtn")) startAudience(); else stopAudience();
      if (slide.querySelector && slide.querySelector("#timeline")) buildTimeline();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
