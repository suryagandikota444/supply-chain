# AGENTS.md — handoff notes for any coding agent

This file is for an AI coding agent (Claude Code, Gemini CLI, Codex, Jules,
Cursor, etc.) or a new human contributor picking this repo up cold. Read it
first. It says **what the project is, what the owner wants, what has been
built, why it was built this way, and how to work on it safely.**

`CLAUDE.md` and `GEMINI.md` just point here. Keep this file the single source
of truth: when you change something important, update the relevant section.

---

## 1. The idea

The owner was reading *The Origins of Efficiency* (Brian Potter) and wanted a
website that shows **the inputs and outputs of every good**, connected into one
web of all goods — in the spirit of "I, Pencil": nobody knows how to make a
pencil alone. The goal is **awareness**: let an ordinary person click on a
thing they use (a T-shirt, a smartphone, a loaf of bread) and see everything
that goes into it, all the way down to things dug out of the ground or pure
elements.

Audience: regular, curious people — not supply-chain analysts. The site must
be simple and friendly first; research-style detail is secondary.

## 2. What the owner has asked for (and decided)

These were explicit decisions. Do not reverse them without asking.

| Topic | Decision |
|---|---|
| Processes | **Black boxes.** A recipe lists inputs and outputs, not the steps inside. |
| Graph shape | A **web**, not a tree. Cycles are allowed (e.g. steel scrap → steel). |
| Side outputs | Include co-products, byproducts and waste. |
| Data sources | Public sources first (Wikipedia, USGS Mineral Commodity Summaries), then general knowledge. Every recipe cites sources. |
| Quantities | **No quantities.** Only labels of inputs/outputs. |
| Regions | **Not now.** No countries/geography. Maybe later. |
| Products | Started with 10 (3 food, 3 tech, 4 everyday), then 10 more in the same split → 20 final products. |
| Depth | Decompose every good until it reaches a **raw material from nature** (mined, grown, pumped) **or a pure element**, whichever comes first. |
| Views | Sankey-style flow view: **yes**. Side-by-side compare view: **no**. |
| UI | Simple and user-friendly. Three key things: (1) a web of all products, (2) inputs and outputs per product, (3) an **input → process → output** page when you click a good. Old research views kept under "Advanced". |
| 3D | Simple 3D model of each product with an **Explode** button that shows the materials inside. Built. |
| Phone | Must be viewable on a phone → single-file HTML bundle (and GitHub Pages). |
| Hosting | Originally "open locally, nothing that ties me to Claude (no Claude artifacts)". Later: **public GitHub Pages is fine.** Still: no vendor-locked hosting. |
| LLM pipeline | For scaling the data: **structure + documentation only**, not a full implementation yet. |
| Scale | The data model must scale to thousands of goods. |

Working rules for agents:

- Do not put the owner's personal details (name, email) into repo files.
- Do not add tooling that ties the project to one AI vendor.
- Keep the site static (no server, no build step needed to *view* it).
- Ask before big direction changes (new views, quantities, regions, frameworks).

## 3. What exists now (state at time of writing)

- **566 goods, 428 recipes, 642 sources, 20 final products, 4 cycles**, 0 build
  errors/warnings. 33 goods are tagged as pure elements.
- Product "bedrock depth" (steps to nature/elements) ranges 5–21.
- Source verification: 1757 of 2447 input/output links are literally mentioned
  in a cited source (`data/evidence.json`). The rest rely on general knowledge.
- Simple site (home / web / item / 3D) + advanced research views.
- 3D hand-built models for all 20 products; any other good gets an auto model.
- Single-file bundle `dist/what-things-are-made-of.html` (~1.7 MB) for phones.
- GitHub Pages workflow exists but **Pages is not enabled yet** (see §8).

Git history (oldest → newest): MVP with 10 products → source checker → 10 more
products + Sankey + pipeline scaffold → decompose to raw/elements → re-verify →
simple UI → single-file bundle → 3D exploded view + Pages workflow.

## 4. Architecture

```
data/                 SOURCE OF TRUTH (hand-edited YAML)
  goods/*.yaml        goods (id, name, category, aliases, element?, final?)
  recipes/*.yaml      recipes: inputs (with role) → outputs (with role), sources
  sources.yaml        citations (wp:Title for Wikipedia, usgs:... etc.)
  evidence.json       output of verify_sources.py
scripts/
  build.py            validate YAML → site/data/graph.json + graph.js
  verify_sources.py   fetch cited sources, check each link is mentioned
  bundle.py           inline everything into one HTML file in dist/
site/                 STATIC WEBSITE (open index.html directly or serve it)
  index.html          simple site shell
  app.js              simple UI: routing, search, item page, web view, 3D page
  style.css
  models.js           window.MODELS: hand-built 3D models for the 20 products
  view3d.js           View3D.mount(): three.js renderer, explode, labels, auto models
  data/graph.js       window.GRAPH (generated — do not edit by hand)
  data/graph.json     same data as JSON (generated)
  vendor/             cytoscape 3.35.1, three.js r147 (non-module), OrbitControls
  advanced/           older research views (graph, Sankey flow, tables, cycles)
tests/smoke.js        Playwright: loads every page via file://, fails on console errors
pipeline/             LLM drafting pipeline: scaffold + prompts + schema, not implemented
docs/                 DATA_MODEL.md, ADDING_A_PRODUCT.md, PIPELINE.md
dist/                 built single-file bundle
.github/workflows/pages.yml   publish site/ to GitHub Pages
```

### Data model (details in `docs/DATA_MODEL.md`)

Bipartite graph: **good → recipe → good**.

- Good categories: `raw`, `commodity`, `intermediate`, `component`, `product`.
  Optional `element: Cu` marks a pure element.
- Input roles: `material`, `energy`, `consumable`, `packaging`.
- Output roles: `primary`, `co-product`, `byproduct`, `waste`.
- A good may have several recipes (alternative ways to make it).
- `build.py` computes `bedrock_depth` per good: min over its primary recipes of
  1 + max over material inputs, via DFS that skips inputs already on the
  current path (this is how cycles are handled). It warns if a good never
  reaches raw/element. Cycles are found with Tarjan SCC.

### Simple UI (`site/app.js`)

Hash routes: `#/` home (product cards), `#/web` (whole web, cytoscape cose
layout, seeded so it is stable; levels 1 / 2 / all; `?focus=` bumps the level
so the focused good is visible), `#/item/<id>` (In → Process → Out block,
alternative recipes, "used in", left-to-right supply-chain picture with 1/2/3/all
steps), `#/3d/<id>`.

## 5. Why it is built this way (decision log)

- **Black-box recipes, no quantities, no regions** — owner's choice; keeps data
  collection tractable and the message ("look how many things go into this")
  clear. Quantities/regions would multiply the research cost per recipe.
- **YAML + a build step** — easy for humans and LLMs to edit and diff; the build
  validates ids, roles, categories, element symbols, sources, and computes
  derived fields so the browser does nothing heavy.
- **`graph.js` (a `window.GRAPH = ...` script) as well as `graph.json`** — so
  the site works when opened straight from disk (`file://`), where `fetch()` of
  local JSON is blocked. Same reason for the vendored, **non-module three.js
  r147** + classic `OrbitControls.js`: ES modules do not load from `file://`
  and are hard to inline into one file.
- **Vanilla JS, no framework, vendored libraries** — no npm install, no build
  to view, works offline, nothing to rot.
- **Stop at raw-from-nature or pure element** — owner's rule; gives a natural,
  explainable "bottom" to every chain.
- **Simple UI + `advanced/` split** — the first UI looked "dated and research
  like"; the owner wanted it friendly. The research views were kept, not deleted.
- **Hide "basics" in the simple UI** (electricity, process heat, water, diesel,
  natural gas, sunlight, air, CO₂) — they feed almost everything and turn every
  picture into a hairball. They still exist in the data and in advanced views.
- **Supply-chain pictures follow primary recipes only** — following scrap /
  byproduct loops pulled unrelated goods (brass, powder coating) into the steel
  chain.
- **Single-file bundle** — the owner wanted to view on a phone with no hosting;
  one HTML file can be sent/AirDropped and opened anywhere.
- **GitHub Pages via Actions** — once public hosting was OK, this is the
  simplest vendor-neutral host.
- **3D models are hand-built primitives** (boxes, cylinders, lathes…) in
  `models.js`, not downloaded meshes — no licensing issues, tiny size, and each
  part maps to a good id so the explode view can show "what it's made of".
- **Wikipedia via `index.php?action=raw`** — `api.php` rate-limited (HTTP 429).

## 6. Commands

```bash
python3 scripts/build.py            # rebuild site/data from data/ (run after any YAML change)
python3 scripts/build.py --check    # validate only
python3 scripts/verify_sources.py   # re-check citations (network; slow) → data/evidence.json
python3 scripts/bundle.py           # → dist/what-things-are-made-of.html
node tests/smoke.js /tmp/shots      # smoke test all pages (Playwright + Chromium)
python3 -m http.server -d site 8000 # view at http://localhost:8000
```

Requirements: Python 3 with PyYAML; Node + Playwright only for the smoke test.

Before committing: run `build.py`, `bundle.py` (if site/ or data/ changed),
and the smoke test. Commit the regenerated `site/data/*` and `dist/` files.

## 7. How to do common tasks

- **Add a product or good** — follow `docs/ADDING_A_PRODUCT.md`. Trace every
  input down to raw/element, cite sources in `data/sources.yaml`, rebuild, fix
  warnings. Optionally add a 3D model in `site/models.js`.
- **Change the UI** — edit `site/app.js` / `style.css`; check it still works
  from `file://` and in the bundle; run the smoke test; look at screenshots at
  phone and desktop sizes.
- **Scale the data with an LLM** — see `docs/PIPELINE.md` and `pipeline/`. LLM
  drafts go to `pipeline/drafts/`, are reviewed by a human, then merged into
  `data/`.

## 8. Gotchas

- The git repo uses the **SHA-256 object format**; some tools assume SHA-1.
- The default branch is `claude/focused-faraday-ttrk87` (historical name).
- **YAML**: quote strings containing commas inside flow lists
  (`"1,2-Dichloroethane"`) and strings containing `: `.
- Aliases must be unique across all goods (the build fails on collisions).
- Wikipedia titles in `sources.yaml` must exist; `verify_sources.py` reports missing ones.
- Do not hand-edit `site/data/graph.*` or `dist/` — regenerate them.
- **GitHub Pages is not live yet.** The repo is private; the owner must make it
  public (or have a paid plan), then Settings → Pages → Source: *GitHub
  Actions*, then re-run the "Publish site" workflow. Expected URL:
  `https://suryagandikota444.github.io/supply-chain/`.

## 9. Ideas not yet done (backlog — confirm with owner before starting)

- Guided "stories" (e.g. "every step behind your phone") and surprising
  facts per product.
- A short "why this process is efficient" note per recipe (ties back to the book).
- Regions / countries (explicitly deferred).
- Implement the LLM pipeline (`pipeline/pipeline.py` is a scaffold).
- More products; more detailed 3D models.
- Raise source coverage above 1757/2447 verified links.
