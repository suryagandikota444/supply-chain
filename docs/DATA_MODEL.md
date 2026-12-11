# Data model

The web is a **bipartite graph**: goods connect only through recipes.

```
good ──input──▶ recipe ──output──▶ good
```

A recipe is a black-box process. It has a list of inputs and a list of outputs,
with no quantities. This structure handles the four hard cases:

- **Alternative routes**: several recipes can have the same primary output
  (cane vs beet sugar, blast furnace vs electric arc steel, aluminium vs steel bike frame).
- **Co-products**: one recipe can have several outputs (a refinery makes gasoline
  *and* diesel *and* naphtha; cocoa pressing makes butter *and* powder).
- **Loops**: cycles are allowed (seed wheat → wheat, kraft pulping ↔ chemical recovery,
  aluminium cans → scrap → cans). The build reports them; it does not reject them.
- **Waste**: waste is a first-class output (red mud, phosphogypsum, mine tailings).

## Goods (`data/goods/*.yaml`)

```yaml
- id: aluminium              # required. Stable slug: lowercase, digits, hyphens. Never rename.
  name: Aluminium            # required. Display name.
  aliases: [aluminum, Al]    # optional. Used by search and the source checker.
  category: commodity        # required. raw | commodity | intermediate | component | product
  domains: [metals]          # optional. Defaults to the file name (metals.yaml → [metals]).
  final: true                # optional. Marks one of the headline products.
  description: ...           # required. One or two sentences.
  wikipedia: Aluminium       # optional. Article title.
```

| Category | Meaning |
|---|---|
| `raw` | Taken directly from nature (ores, crude oil, water, air, sunlight, standing timber). Has no recipe. |
| `commodity` | Standardised and widely traded (steel, sulfuric acid, wheat, polyethylene). |
| `intermediate` | A processing stage, usually not traded on its own (wort, pig iron, black liquor). |
| `component` | A manufactured part (PCB, tyre, aluminium can). |
| `product` | A finished consumer product. |

`expansion` is **computed** by the build. It is never written by hand:

- `terminal`: the good is raw.
- `expanded`: at least one recipe outputs it.
- `unexpanded`: no recipe outputs it yet. It shows up on the Data quality page.

## Recipes (`data/recipes/*.yaml`)

```yaml
- id: hall-heroult                # required, unique slug
  name: Hall–Héroult aluminium smelting
  inputs:                         # grouped by role …
    material: [alumina, aluminium-fluoride]
    energy: [electricity]
    consumable: [carbon-anode]
  outputs:
    primary: [aluminium]          # at least one primary output is required
    byproduct: [carbon-dioxide]
    waste: [perfluorocarbons]
  confidence: high                # required: high | medium | low (author's confidence)
  sources: [wp:Hall–Héroult_process, usgs:Aluminum]
  notes: Free text shown on the site.
```

Inputs and outputs can also be written as lists, either `[a, b]` (default role)
or `[{good: a, role: energy, note: "..."}]`.

| Input role | Meaning |
|---|---|
| `material` | Becomes part of the output, or reacts to make it |
| `energy` | Fuel, heat or electricity |
| `consumable` | Used up but not part of the output (catalyst, solvent, electrode) |
| `packaging` | Wraps the output |

| Output role | Meaning |
|---|---|
| `primary` | The reason the process runs |
| `co-product` | Another output with real market value |
| `byproduct` | A minor output, sometimes sold |
| `waste` | Disposed of or treated |

## Sources

- `wp:<Article_Title>`: a Wikipedia article (expanded automatically).
- `usgs:<Commodity>`: a chapter of USGS Mineral Commodity Summaries 2025.
- Any other id must be defined in `data/sources.yaml`
  (`id`, `title`, `publisher`, `type`, `url`).

## Stopping rule

Product-specific parts are traced down to **commodities**. Commodities are then
traced one or two steps further, to **raw** materials, so the web connects to
nature. Anything not yet traced is simply a good with no recipe, which the site
shows as `unexpanded`.

## Compiled output (`site/data/graph.json`)

This is the only file the frontend reads. Any future frontend or API should
read the same file.

```json
{
  "meta":    { "built_at", "schema_version", "counts", "categories", "input_roles", "output_roles", "confidence" },
  "goods":   [ { "id", "name", "aliases", "category", "domains", "description", "final?", "wikipedia?", "expansion", "file" } ],
  "recipes": [ { "id", "name", "inputs": [{"good","role"}], "outputs": [{"good","role"}],
                 "confidence", "sources", "notes?", "file", "evidence": { "<good id>": ["<source id>", ...] } } ],
  "sources": [ { "id", "title", "publisher", "type", "url" } ],
  "cycles":  [ ["<good id>", ...] ],
  "evidence_meta": { "checked_at", "method", "edges_total", "edges_mentioned", "sources": {"<id>": "fetched|empty|not-fetched"} }
}
```

`graph.js` holds the same data as `window.GRAPH = …`, so the site works when it
is opened straight from disk.

## Validation (`scripts/build.py`)

The build fails on any of these:

- a missing or invalid id, or a duplicate id
- a missing name, category or description
- an unknown category, role or confidence value
- a reference to an undefined good or source
- a recipe with no primary output
- the same input listed twice in one recipe
- a final product that cannot reach any raw material

It also warns about goods connected to nothing, raw goods that have a recipe,
duplicate names or aliases, and recipes with no sources.

## Ideas for later

Each of these can be added as an optional field without breaking the format:

- quantities per input and output
- region or country of each recipe
- year
- market share of alternative recipes
- emissions
