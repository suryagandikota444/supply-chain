#!/usr/bin/env python3
"""LLM-assisted data pipeline — SCAFFOLD.

Stages (see docs/PIPELINE.md):

    queue   → pick goods that need work                          [implemented]
    gather  → fetch source texts for a target                    [stub]
    draft   → ask a model for recipes (draft.schema.json)        [stub]
    check   → validate a draft against the schema and data/      [stub]
    review  → show a draft to a person and record a decision     [stub]
    merge   → write approved drafts into data/ and rebuild       [stub]

Usage:
    python3 pipeline/pipeline.py queue [--limit N]
    python3 pipeline/pipeline.py gather <good-id>
    python3 pipeline/pipeline.py draft <good-id>
    python3 pipeline/pipeline.py check <good-id>
    python3 pipeline/pipeline.py review <good-id>
    python3 pipeline/pipeline.py merge <good-id>

Drafts live in pipeline/drafts/<good-id>.yaml (format: pipeline/examples/).
Nothing is ever written to data/ except by `merge`, and only after a person approves.
"""
import argparse
import json
import os
import sys

import yaml

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PIPE = os.path.join(ROOT, "pipeline")
DRAFTS = os.path.join(PIPE, "drafts")
sys.path.insert(0, os.path.join(ROOT, "scripts"))


def load_config():
    with open(os.path.join(PIPE, "config.yaml"), encoding="utf-8") as f:
        return yaml.safe_load(f)


def load_graph():
    """The compiled graph is the easiest read-only view of the current data."""
    with open(os.path.join(ROOT, "site", "data", "graph.json"), encoding="utf-8") as f:
        return json.load(f)


def draft_path(target):
    return os.path.join(DRAFTS, f"{target}.yaml")


# --------------------------------------------------------------------------- queue
def cmd_queue(args):
    """List goods and recipes that most need work, most important first.

    Importance = how many of the final products depend on the good, so fixing a
    hub (e.g. sulfuric acid) beats fixing a leaf.
    """
    cfg = load_config()["queue"]
    g = load_graph()
    goods = {x["id"]: x for x in g["goods"]}
    produced = {}
    for r in g["recipes"]:
        for o in r["outputs"]:
            produced.setdefault(o["good"], []).append(r)
    # Reverse reachability: which final products need each good.
    uses = {}
    for r in g["recipes"]:
        for i in r["inputs"]:
            uses.setdefault(i["good"], set()).update(o["good"] for o in r["outputs"])
    def finals_needing(gid, seen=None):
        seen = seen or set()
        out = set()
        for nxt in uses.get(gid, ()):
            if nxt in seen:
                continue
            seen.add(nxt)
            if goods[nxt].get("final"):
                out.add(nxt)
            out |= finals_needing(nxt, seen)
        return out

    items = []
    if cfg["include_unexpanded"]:
        for x in g["goods"]:
            if x["expansion"] == "unexpanded":
                items.append(("unexpanded", x["id"], "no recipe yet"))
    for r in g["recipes"]:
        n = len(r["inputs"]) + len(r["outputs"])
        ratio = len(r.get("evidence", {})) / n if n else 0
        target = next(o["good"] for o in r["outputs"] if o["role"] == "primary")
        if cfg["include_low_confidence"] and r["confidence"] == "low":
            items.append(("low-confidence", target, f"recipe {r['id']}"))
        elif cfg["include_weak_evidence"] and ratio < cfg["weak_evidence_ratio"]:
            items.append(("weak-evidence", target, f"recipe {r['id']} ({ratio:.0%} of links in sources)"))
    # Hubs connect almost everything to every product, so break ties by how many
    # recipes use the good directly.
    direct = {gid: sum(1 for r in g["recipes"] for i in r["inputs"] if i["good"] == gid) for _, gid, _ in items}
    scored = sorted(((len(finals_needing(gid)), direct[gid], kind, gid, why) for kind, gid, why in items), reverse=True)
    print(f"{'products':>8} {'uses':>4}  {'reason':15s} {'good':28s} detail")
    for score, d, kind, gid, why in scored[: args.limit]:
        has_draft = " [draft exists]" if os.path.exists(draft_path(gid)) else ""
        print(f"{score:8d} {d:4d}  {kind:15s} {gid:28s} {why}{has_draft}")


# --------------------------------------------------------------------------- stubs
def cmd_gather(args):
    """Fetch source texts for a target good and store them on the draft's meta.

    Plan:
      1. Candidate sources: the good's `wikipedia` field, Wikipedia search for its
         name and aliases, the USGS chapter if it is a mineral commodity, and any
         sources already cited by recipes that use it.
      2. Fetch with the same cached fetchers as scripts/verify_sources.py
         (wikipedia_text / usgs_text) so the checker and the drafter read the same text.
      3. Keep at most `max_sources_per_target`, truncated to `max_source_chars`.
      4. Write pipeline/drafts/<id>.yaml with meta.status = gathered.
    """
    raise NotImplementedError("gather: see docstring and docs/PIPELINE.md")


def cmd_draft(args):
    """Ask the model for recipes and save the JSON answer under `draft:`.

    Plan:
      1. Render pipeline/prompts/draft_recipes.md with the target, the list of
         existing goods (id, name, aliases) and the gathered source texts.
      2. Call the model in `config.yaml` (Anthropic Messages API) and request
         structured JSON output that matches pipeline/schema/draft.schema.json.
      3. Store the answer, the model id and the prompt hash; meta.status = drafted.
    """
    raise NotImplementedError("draft: see docstring and docs/PIPELINE.md")


def cmd_check(args):
    """Validate a draft automatically before a person sees it.

    Plan:
      1. JSON-schema validation against draft.schema.json.
      2. Every referenced id exists in data/ or in draft.new_goods.
      3. New goods that look like existing ones (same name/alias, small edit
         distance) are listed under check.duplicate_of_existing.
      4. Evidence: reuse verify_sources.mentions() on the gathered texts; store
         links_total / links_mentioned and flag ratios below min_evidence_ratio.
      5. Dry-run: merge into a temporary copy of data/ and run build.py --check.
      6. meta.status = checked.
    """
    raise NotImplementedError("check: see docstring and docs/PIPELINE.md")


def cmd_review(args):
    """Show a checked draft to a person and record approve / reject / edit.

    Plan (first version is terminal-only; a review page in the site can come later):
      1. Print the recipes as a readable diff against the current data, with
         quotes, evidence counts, duplicates and open questions.
      2. Prompt for a decision and comment; write them to the draft's `review:`.
    """
    raise NotImplementedError("review: see docstring and docs/PIPELINE.md")


def cmd_merge(args):
    """Write an approved draft into data/ and rebuild.

    Plan:
      1. Refuse unless review.decision == approve.
      2. Append new goods to data/goods/<domain>.yaml and recipes to
         data/recipes/<domain>.yaml (domain from the target good).
      3. Run scripts/build.py; on failure, roll back the files.
      4. meta.status = merged. Re-running verify_sources.py afterwards is recommended.
    """
    raise NotImplementedError("merge: see docstring and docs/PIPELINE.md")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    q = sub.add_parser("queue", help="list goods that need work")
    q.add_argument("--limit", type=int, default=40)
    q.set_defaults(func=cmd_queue)
    for name, fn in [("gather", cmd_gather), ("draft", cmd_draft), ("check", cmd_check),
                     ("review", cmd_review), ("merge", cmd_merge)]:
        s = sub.add_parser(name)
        s.add_argument("target", help="good id")
        s.set_defaults(func=fn)
    args = p.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
