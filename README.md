# Supply Chain Web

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

### What you can do

- **Products**: the twenty products, with upstream counts and example queries.
- **Good pages**: what a good is made by (with alternative recipes), what it is
  used in, its co-products, a local graph and an unfoldable supply tree.
- **Full web**: the whole graph. Hide utility hubs, filter by domain, or focus on
  one good to see only its chain, laid out from raw materials (top) to the product (bottom).
- **Flow**: a Sankey-style diagram per product, from raw materials (left) to the
  product (right). There are no quantities, so band widths count links, not tonnage.
  "Stop at elements" ends each branch at a pure element (Cu, Si, Cl …), shown as `[Cu]`;
  turn it off to follow elements back to their ores.
- **Search**: goods, "what uses X" (inputs), "what produces X" (outputs) and processes.
- **Query**: shortest path from A to B, shared inputs of several products, raw
  materials of X, and everything upstream or downstream of X.
- **Hubs**: the goods that most products depend on.
- **Data quality**: levels from each product down to raw materials or elements,
  unexpanded goods, low-confidence recipes, weak source matches and loops.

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
site/                 the static website (vanilla JS + Cytoscape.js)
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

Cytoscape.js is vendored under `site/vendor/` (MIT licence).
