/* ===== Music as a Language — click-to-reveal builds (presentation aid) =====
 *
 * Progressive disclosure for live presenting: mark any element on a slide with
 * class "fragment" and it starts hidden, then reveals one step at a time as the
 * presenter advances (Space / → / PageDown, or a presentation remote). Only
 * once every fragment on the slide is shown does the next advance move to the
 * next slide. Going back (← / PageUp) un-reveals the last fragment, then moves
 * to the previous slide.
 *
 * It hooks the keyboard in the CAPTURE phase so it runs *before* <deck-stage>'s
 * own nav handler, and stops that handler only while there are fragments left
 * to reveal — so normal slide navigation is untouched on slides without builds.
 *
 * Always-visible cases: editing mode (so you can see/edit hidden text) and
 * print/PDF export (so handouts show everything).
 *
 * Note: builds are driven by keyboard / remote. The little on-screen ‹ › arrows
 * in the deck-stage overlay and touch taps jump straight between slides.
 */
(function () {
  "use strict";

  var ADV = { ArrowRight: 1, PageDown: 1, " ": 1, Spacebar: 1 };
  var BACK = { ArrowLeft: 1, PageUp: 1 };
  var stage;

  function activeSlide() { return stage && stage.querySelector("section[data-deck-active]"); }
  function frags(slide) { return slide ? [].slice.call(slide.querySelectorAll(".fragment")) : []; }
  function isEditing() { return stage && stage.classList.contains("deck-editing"); }

  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (isEditing()) return; // all fragments shown while editing
    var t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;

    var slide = activeSlide();
    if (!slide) return;
    var fs = frags(slide);
    if (!fs.length) return; // no builds on this slide — let deck-stage navigate

    if (ADV[e.key]) {
      var next = null;
      for (var i = 0; i < fs.length; i++) {
        if (!fs[i].classList.contains("revealed")) { next = fs[i]; break; }
      }
      if (next) {
        next.classList.add("revealed");
        e.preventDefault();
        e.stopImmediatePropagation(); // block deck-stage from changing slide
      }
      // else: everything shown → fall through so deck-stage advances
    } else if (BACK[e.key]) {
      var last = null;
      for (var j = fs.length - 1; j >= 0; j--) {
        if (fs[j].classList.contains("revealed")) { last = fs[j]; break; }
      }
      if (last) {
        last.classList.remove("revealed");
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }
  }

  function resetSlide(slide, revealAll) {
    frags(slide).forEach(function (f) {
      if (revealAll) f.classList.add("revealed");
      else f.classList.remove("revealed");
    });
  }

  function init() {
    stage = document.querySelector("deck-stage");
    if (!stage) return;

    var style = document.createElement("style");
    style.textContent =
      ".fragment{opacity:0;transform:translateY(8px);" +
      "transition:opacity .45s ease,transform .45s cubic-bezier(.2,.8,.2,1)}" +
      ".fragment.revealed{opacity:1;transform:none}" +
      "deck-stage.deck-editing .fragment{opacity:1!important;transform:none!important}" +
      "@media print{.fragment{opacity:1!important;transform:none!important}}";
    document.head.appendChild(style);

    // Capture phase → runs before deck-stage's bubble-phase keydown handler.
    window.addEventListener("keydown", onKey, true);

    // On entering a slide: forward/jump starts with builds hidden; stepping
    // backward into a slide shows it fully (so the prior slide reads complete).
    stage.addEventListener("slidechange", function (e) {
      var d = e.detail || {};
      if (!d.slide) return;
      var backward = d.previousIndex >= 0 && d.index < d.previousIndex;
      resetSlide(d.slide, backward);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
