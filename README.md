# Music as a Language — Deck

An HTML slide deck that **runs like PowerPoint** (16:9, arrow-key navigation,
thumbnail rail, print-to-PDF) but carries **live interactive diagrams** a `.pptx`
can't — a Harmony Explorer, a Dynamics Visualizer, and an audience-reaction
heatmap mock-up.

It's the projector aid for a ~90-minute music presentation: cover → opening
show-of-hands → five sections (each with a dark divider) → wrap-up. The slides
*support* the live performers; they don't reproduce the script.

## Two pages

There are two decks, both built on the same engine with the **same functionality**
(inline editing, click-to-reveal builds, cloud sync, version history, theming):

| Page | URL | What it is |
|---|---|---|
| **The deck** | `/` (`index.html`) | The main "Music as a Language" presentation. |
| **Live Theory Toolkit** | `/toolkit.html` | "The Grammar of a Song" — an interactive C-major toolkit (diatonic set on a keyboard, functions, secondary dominants, borrowed chords, and a live song-analysis scratchpad) pulled up in any order during the talk. |

Each page has its **own** cloud content store, so editing one never touches the
other (the toolkit uses deck id `music-theory-toolkit`; the deck uses
`music-as-a-language`). The toolkit's theme switcher swaps an **accent colour**
(the chord-tone highlight) where the deck swaps divider style.

Both decks open with three **presenter intro slides** ("who's playing tonight")
right after the cover — name, where-from, a short music story, and bullets, each
with a replaceable photo. The text is click-to-edit; photos are swapped in the
source (see `photos/README.md`).

## Run it

It's a static site — no build step, no dependencies to install. Open `index.html`
directly, or serve the folder so web fonts and modules load cleanly:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

> Fonts (Spectral / Newsreader / Source Serif / IBM Plex Mono) load from Google
> Fonts, so the deck looks best online. Everything else works fully offline.

## Present

| Action | Keys / gesture |
|---|---|
| Next / previous | `→` `←`, `PgDn` `PgUp`, or `Space` |
| First / last | `Home` / `End` |
| Jump to slide | number keys, or click a thumbnail in the left rail |
| Reset to slide 1 | `R` |
| Touch screens | tap the left / right half of the slide |

Move the mouse to reveal the slide counter; it fades when idle.

## Edit it — like a traditional PPTX

There are two ways to edit, for two audiences.

### 1. In the browser — click & type (everyday editing)

Click **✎ Edit** (top-right) or press **E**, then click any headline or
paragraph and type, just like PowerPoint. Click **✓ Done** (or press `Esc`) when
finished. Changes **autosave** — the status pill shows whether they synced to the
shared cloud deck or were saved locally (see *Deploy & collaborate* below).

- Edits apply to slide **text** — headings, body copy, cues, section labels.
- The interactive diagrams (slides 7, 10, 12, 13) are also text-editable: chord
  names, captions, the *tension* label, the Soft/Loud/Smooth/Sharp names and
  their descriptions, the phone/legend copy. Their *behaviour* (the arc,
  waveform morph, live counter) stays in code and can't be broken by typing.
  - **Multi-state labels:** some diagram text changes as you click (e.g. each
    chord shows its own caption; *Swap the ending* flips chord 4 to
    "Surprise / deceptive"). To edit one of those, first click the chord/button
    that reveals it, then edit the visible text.
- Edits persist as a small patch over the original slides, so you can always
  return to the source text by clearing them.

### 2. In the source — structure & new slides

Each slide is a plain `<section class="slide">…</section>` block in `index.html`.
No framework, no content array — edit the HTML directly, save, refresh.

- **Add a slide** — copy any `<section class="slide">…</section>`, paste it where
  you want it, and change its `data-label` and contents. The rail, counter, and
  PDF export pick it up automatically.
- **Reorder** — drag thumbnails in the left rail, or cut/paste a whole
  `<section>` block to a new position in the file.
- **Skip or delete** — right-click a thumbnail (Skip / Move / Delete), or just
  delete the `<section>` block. Skipped slides are dimmed in the rail, omitted
  from navigation, and hidden from the printed PDF.
- **Emphasis** — wrap a word in `<em>…</em>` for the italic accent the type
  treatment uses throughout.

The rail width is draggable (its right edge) and persists per browser.

> **Note:** in-browser edits and source edits are complementary. Browser edits
> override the matching text from the source; reordering/adding/removing slides
> is a source (or rail) action.

### Export to PDF

Browser **Print → Save as PDF**. The deck lays out one slide per page at full
1920×1080, no margins, no chrome — a clean handout or backup.

### Theme

Use the **`Aa`** switcher (bottom-right) to change typeface, paper tint, and
divider style live. To set the defaults the deck opens with, edit the `<html>`
tag in `index.html`:

```html
<html data-type="spectral" data-paper="warm" data-dividers="dark">
```

| Attribute | Options |
|---|---|
| `data-type` | `spectral` · `newsreader` · `source` |
| `data-paper` | `warm` · `neutral` · `cool` |
| `data-dividers` | `dark` (ink) · `light` (paper) |

## Deploy & collaborate (Vercel)

The deck is a static site plus one tiny serverless function (`api/deck.js`) that
stores text edits in a shared cloud database. Collaborators open the deployed
link, hit **✎ Edit**, and their changes save to the same shared deck
(async, last-write-wins — converging when you reload or refocus the tab).

**Until you deploy, editing still works** — edits save to your browser's
`localStorage` and the status pill reads *"Saved on this device."* Deploying is
what makes edits shared.

Steps (all free-tier):

1. **Push to GitHub.** From this folder:
   ```bash
   git init && git add -A && git commit -m "Music as a Language deck"
   gh repo create music-as-a-language --public --source=. --push
   ```
2. **Import to Vercel.** At [vercel.com/new](https://vercel.com/new), import the
   repo. No build settings needed — it deploys the static files and the
   `api/` function automatically.
3. **Add the cloud store.** In the Vercel project → **Storage** → create an
   **Upstash Redis** (or **KV**) store and connect it to the project. That
   injects `KV_REST_API_URL` and `KV_REST_API_TOKEN` as environment variables.
4. **Redeploy** (Deployments → ⋯ → Redeploy) so the function picks up the env
   vars. Done — share the URL; everyone can edit.

> `api/deck.js` reads `KV_REST_API_URL` / `KV_REST_API_TOKEN` (it also accepts
> the `UPSTASH_REDIS_REST_*` names). With no store configured it returns `501`
> and the client falls back to local edits — so a deploy without a store is
> harmless, just not yet shared.

**Test the cloud locally** with `npx vercel dev` (runs the function + static site
together). Plain `python3 -m http.server` won't run the function, so local
editing there uses the `localStorage` fallback — which is fine for authoring.

## The interactive diagrams

These are why the deck is HTML and not a `.pptx`. They're presenter-driven —
no audience devices required for the first two.

- **Harmony Explorer** (§2) — click the four chords to watch the tension arc
  rise and resolve; *Swap the ending* shows how one substitution re-meanings the
  whole "sentence."
- **Dynamics Visualizer** (§3) — Soft / Loud / Smooth / Sharp morph a waveform so
  a non-musician can *see* how touch changes a line.
- **Audience Heatmap** (§4) — a phone mock-up with a live tap counter, plus a
  debrief timeline showing tap density over the performance waveform with dropped
  markers. The numbers here are an illustrative simulation; see *Wiring up the
  real heatmap* below for the production tool.

All three live in `deck-interactions.js`. Their copy and labels can be edited
there (e.g. the chord captions, the waveform descriptions, the marker names).

## Files

| File | What it is |
|---|---|
| `index.html` | The deck — all 16 slides as editable HTML. Start here. |
| `toolkit.html` | The v2 Live Theory Toolkit page (same engine + functionality). |
| `toolkit.css` / `toolkit.js` | Styling and the interactive keyboard/chord widgets for the toolkit. |
| `presenters.css` | Shared styling for the presenter intro slides (used by both pages). |
| `photos/` | Drop presenter headshots here — see `photos/README.md` for how to swap them in. |
| `deck.css` | All visual styling and the three theme variants. |
| `deck-stage.js` | The "PowerPoint engine": `<deck-stage>` web component — scaling, navigation, thumbnail rail, reorder/skip/delete, print layout. Self-contained library; no need to edit. |
| `deck-interactions.js` | The three live diagrams (Harmony, Dynamics, Heatmap). |
| `deck-edit.js` | In-browser inline text editing (the **✎ Edit** mode). |
| `deck-store.js` | Persistence layer — cloud API with a `localStorage` fallback. |
| `deck-theme.js` | The standalone `Aa` theme switcher. |
| `api/deck.js` | Vercel serverless function — the shared cloud content store. |
| `package.json` | Scripts (`npm run dev`, `npm run dev:cloud`) and Node engine. |
| `docs/master-presentation.md` | The source-of-truth content brief the deck was built from. |

## Wiring up the real heatmap (optional, future)

The §4 heatmap on these slides is a **visual mock-up**. The content brief
(`docs/master-presentation.md`, *Tool Spec C*) describes the production tool:
real-time audience taps over Ably (WebSocket), a phone audience view via QR code,
and a presenter view with mic-driven waveform capture and live markers. That's a
separate app, not part of this deck — the deck just shows what it looks like so
the audience knows what to expect.

---

*Built from a Claude Design handoff bundle. Slides are intentionally static HTML
so they stay as editable as a slide in PowerPoint.*
