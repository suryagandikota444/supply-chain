# Data pipeline (LLM-assisted)

> **Status:** scaffold. The structure, schema, prompt, config and the `queue`
> command exist. The other stages are documented stubs in `pipeline/pipeline.py`.

## Why

Writing recipes by hand doesn't scale past a few hundred goods. The pipeline
splits the work into two parts:

- **The model drafts** recipes, grounded in fetched public sources.
- **A person approves** every change before it reaches `data/`.

The source checker (`scripts/verify_sources.py`) is reused, so drafts are judged
by the same evidence rule as the existing data.

## Stages

```
            ┌──────── pipeline/drafts/<good>.yaml ─────────┐
 queue ──▶ gather ──▶ draft ──▶ check ──▶ review ──▶ merge ──▶ data/*.yaml ──▶ build.py
 (what)    (sources)  (model)   (auto)    (human)    (write)
```

| Stage | Input | Output | Status after | Implemented |
|---|---|---|---|---|
| `queue` | `site/data/graph.json` | ranked list printed to the terminal | none | **yes** |
| `gather` | good id | source texts recorded in the draft's `meta` | `gathered` | stub |
| `draft` | gathered texts + prompt | model JSON stored under `draft:` | `drafted` | stub |
| `check` | draft | schema, id, duplicate and evidence results under `check:` | `checked` | stub |
| `review` | checked draft | decision under `review:` | `approved` or `rejected` | stub |
| `merge` | approved draft | appended YAML in `data/`, rebuilt graph | `merged` | stub |

### 1. Queue: choose what to work on

```bash
python3 pipeline/pipeline.py queue --limit 20
```

The queue lists:

- goods with no recipe (*unexpanded*)
- recipes with `low` confidence
- recipes where fewer than about a third of the links appear in their sources

It ranks them by **how many final products depend on the good**, so hubs are
fixed first. To add a brand-new product, run its target through the stages by
hand: it doesn't need to be in the queue.

### 2. Gather: fetch sources

For the target good, collect candidate sources:

- its `wikipedia` article
- a Wikipedia search on its name and aliases
- the USGS chapter, if it is a mineral commodity
- sources already cited by recipes that use the good

Fetch them with the same cached fetchers as `verify_sources.py`, then keep the
best few (`max_sources_per_target`, truncated to `max_source_chars`).

### 3. Draft: ask the model

The stage fills in `pipeline/prompts/draft_recipes.md` with:

- the target good
- the full list of existing goods (ids, names, aliases), so the model **reuses** them
- the gathered texts

The model must answer with JSON matching `pipeline/schema/draft.schema.json`:

- one or more recipes, each with role-tagged inputs and outputs, a confidence,
  sources and short verbatim **quotes**
- any genuinely new goods
- open questions for the reviewer

The model id is set in `pipeline/config.yaml`.

### 4. Check: automatic gates

The check stage runs all of these, so a reviewer only looks at drafts that have
already passed the mechanical rules:

- The draft passes JSON-schema validation.
- Every referenced id exists, or is defined in `new_goods`.
- No new good duplicates an existing one by name, alias or near-identical spelling.
  This is the most common failure mode.
- Evidence: the share of links that are mentioned in the gathered sources. Drafts
  below `min_evidence_ratio` are flagged.
- A dry-run merge into a temporary copy of `data/` passes `scripts/build.py --check`.

### 5. Review: a person decides

The reviewer sees:

- the proposed recipes as a diff against the current data
- the quotes, evidence numbers, possible duplicates and open questions

They choose `approve`, `reject` or `edit`. The first version runs in the terminal;
a review page in the site can come later.

### 6. Merge: write to data/

Merge refuses anything not approved. It appends goods and recipes to the right
domain files in `data/`, runs `build.py`, and rolls back if the build fails.
Re-running `verify_sources.py` afterwards updates the evidence shown on the site.

## Draft file format

See [`pipeline/examples/ceramic-tile.draft.yaml`](../pipeline/examples/ceramic-tile.draft.yaml):

```yaml
meta:   { target, status, created, model, sources_gathered }
check:  { schema_ok, unknown_ids, duplicate_of_existing, evidence }
review: { reviewer, decision, comments }
draft:  { target, recipes: [...], new_goods: [...], open_questions: [...] }
```

Drafts are plain files in `pipeline/drafts/`, so they can be reviewed in pull
requests the same way as code.

## Guardrails

- **No auto-merge.** `auto_merge: false` in config; `merge` requires an approval.
- **Reuse before create.** The prompt lists existing goods, and `check` flags duplicates.
- **Quotes, not just citations.** Every recipe carries short verbatim support,
  so reviewers can check it quickly.
- **Honest confidence.** The prompt defines high, medium and low; `low` requires
  a note explaining why.
- **Same evidence rule everywhere.** Drafts and existing data are scored by the
  same `mentions()` function.

## Building out the stubs

Suggested order: `gather` → `check` → `draft` → `merge` → `review`.

- `gather` and `check` don't need a model, and they make the drafts reviewable.
- Each stub's docstring in `pipeline/pipeline.py` lists its steps.
- For `draft`, use structured JSON output so the answer always parses against
  the schema.
