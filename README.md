# Supply Chain Web

> Working on this repo with an AI agent (or picking it up fresh)? Start with [AGENTS.md](AGENTS.md).

A connected web of how things are made. Every good is broken down into the goods
it is made from, and every process lists **all** of its outputs — including
co-products, byproducts and waste. It currently traces twenty products:

| Food | Technology | Everyday goods |
|---|---|---|
| Loaf of bread | Drip coffee maker | Wooden pencil |
| Can of beer | LED light bulb | Bicycle |
| Milk chocolate bar | 18650 lithium-ion cell | Cotton T-shirt |
| Bag of roasted coffee | Solar panel | Bar of soap |
| Block of cheddar cheese | USB-C phone charger | Running shoe |
| Bottle of cola | Electric bicycle | Tube of toothpaste |
| | | Ceramic mug |
| | | Disposable diaper |

They share hubs such as steel, aluminium, sulfuric acid, ammonia, paper and
polyethylene, so they form one web instead of twenty separate trees.

## Open the site

No server or install needed: open `site/index.html` in a browser.

```bash
open site/index.html        # macOS
xdg-open site/index.html    # Linux
```

If your browser blocks local files, serve the folder instead:

```bash
python3 -m http.server -d site 8000
```

Then go to http://localhost:8000.

### On a phone

`dist/what-things-are-made-of.html` is the whole simple site in one file, with
the code, styles and data inside. Save it to your phone and open it in a browser.
Rebuild it after changing the data:

```bash
python3 scripts/build.py && python3 scripts/bundle.py
```

### What you can do

The main site has three screens:

- **Products**: the twenty products as cards, plus a search box that finds any
  product or material.
- **Web**: one map of every product and what goes into it. Big dots are
  products. Click a dot to see what it is made from and what it is used for.
  Choose how much detail to show; everyday basics like power and water are
  hidden by default.
- **Item page**: click anything to see how it is made, laid out as
  **Inputs → Process → Output** (with co-products, leftovers and waste). Where
  there are several ways to make it, you can switch between them. Below that:
  what it is used for, and a left-to-right picture of its supply chain.

- **3D**: every product as a simple 3D model. Press **Explode** and it comes
  apart into its parts or ingredients, each labelled. Click a part to see what
  it is made from, then explode that part too. Any other good gets an automatic
  model: a block of its ingredients that splits apart. Models are hand-built
  from basic shapes in `site/models.js` (three.js, vendored).

### Advanced tools

`site/advanced/index.html` (linked in the footer) keeps the research views:

- Sankey-style **flow** diagrams. "Stop at elements" ends each branch at a pure
  element; turn it off to follow elements back to their ores.
- **Queries**: path from A to B, shared inputs, raw materials of X.
- Search by inputs or outputs, hubs, and a **data quality** page that lists each
  product's levels down to raw materials or elements, low-confidence recipes,
  weak source matches and loops.

## Repository layout

```
data/
  goods/*.yaml        goods, grouped by domain (one file can hold many)
  recipes/*.yaml      recipes (black-box processes), grouped by domain
  sources.yaml        named sources (Wikipedia and USGS are written inline)
  evidence.json       output of the source checker (generated)
scripts/
  build.py            validate data and write site/data/graph.json + graph.js
  verify_sources.py   fetch cited sources and check which links they mention
site/                 the static website (vanilla JS + Cytoscape.js); site/advanced/ holds the research views
pipeline/             scaffold for LLM-assisted data drafting with human review
tests/smoke.js        Playwright smoke test of every page
docs/                 data model, how to add a product, the pipeline design
```

## Workflow

```bash
pip install pyyaml
```

```bash
python3 scripts/build.py              # validate + compile (run after every data edit)
```

```bash
python3 scripts/verify_sources.py     # optional: re-check sources (needs internet)
```

```bash
python3 scripts/build.py && node tests/smoke.js /tmp/shots   # smoke test (needs playwright)
```

See [docs/DATA_MODEL.md](docs/DATA_MODEL.md), [docs/ADDING_A_PRODUCT.md](docs/ADDING_A_PRODUCT.md)
and [docs/PIPELINE.md](docs/PIPELINE.md) (LLM-assisted drafting, scaffold only).

## How trustworthy is the data?

The graph was written from general knowledge and checked against public sources.
Every recipe cites sources, mostly Wikipedia articles and the USGS *Mineral
Commodity Summaries 2025*, and has an author confidence of high, medium or low.
`scripts/verify_sources.py` fetches each cited source and records which inputs and
outputs its text mentions. The site marks those links with "✓ in source". A
mention is evidence, not proof. The Data quality page lists what to check first.

Cytoscape.js and three.js (r147) are vendored under `site/vendor/` (MIT licence).
