#!/usr/bin/env python3
"""Validate the YAML data and compile it into site/data/graph.json (+ graph.js).

Usage:  python3 scripts/build.py            # validate + build
        python3 scripts/build.py --check    # validate only, exit 1 on errors

The compiled graph.json is the contract between the data and any frontend.
"""
import datetime
import json
import os
import re
import sys
from collections import defaultdict, deque

import yaml

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
OUT = os.path.join(ROOT, "site", "data")

ELEMENTS = set("""H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge
As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er
Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf
Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og""".split())
CATEGORIES = ["raw", "commodity", "intermediate", "component", "product"]
INPUT_ROLES = ["material", "energy", "consumable", "packaging"]
OUTPUT_ROLES = ["primary", "co-product", "byproduct", "waste"]
CONFIDENCE = ["high", "medium", "low"]
ID_RE = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")

errors, warnings = [], []


def err(msg):
    errors.append(msg)


def warn(msg):
    warnings.append(msg)


def load_yaml_dir(sub):
    """Each file may hold one mapping or a list of mappings."""
    items = []
    folder = os.path.join(DATA, sub)
    for name in sorted(os.listdir(folder)):
        if not name.endswith((".yaml", ".yml")):
            continue
        path = os.path.join(folder, name)
        with open(path, encoding="utf-8") as f:
            doc = yaml.safe_load(f) or []
        if isinstance(doc, dict):
            doc = [doc]
        stem = os.path.splitext(name)[0]
        for item in doc:
            item["_file"] = f"data/{sub}/{name}"
            item["_stem"] = stem
            items.append(item)
    return items


def expand_source(sid, named):
    """Shorthand sources: wp:<Article_Title>, usgs:<Commodity>."""
    if sid in named:
        return named[sid]
    if sid.startswith("wp:"):
        title = sid[3:]
        return {
            "id": sid,
            "title": title.replace("_", " "),
            "publisher": "Wikipedia",
            "type": "wikipedia",
            "url": "https://en.wikipedia.org/wiki/" + title.replace(" ", "_"),
        }
    if sid.startswith("usgs:"):
        c = sid[5:]
        return {
            "id": sid,
            "title": f"{c.replace('_', ' ')} — Mineral Commodity Summaries 2025",
            "publisher": "U.S. Geological Survey",
            "type": "usgs-mcs",
            "url": "https://pubs.usgs.gov/periodicals/mcs2025/mcs2025.pdf",
        }
    return None


def normalize_io(block, roles, where, default_role):
    """Accept {role: [ids]} or [ids] or [{good, role}] and return [{good, role}]."""
    out = []
    if block is None:
        return out
    if isinstance(block, list):
        for x in block:
            if isinstance(x, str):
                out.append({"good": x, "role": default_role})
            elif isinstance(x, dict):
                out.append({"good": x.get("good"), "role": x.get("role", default_role),
                            **({"note": x["note"]} if "note" in x else {})})
    elif isinstance(block, dict):
        for role, ids in block.items():
            for x in ids or []:
                out.append({"good": x, "role": role})
    for e in out:
        if e["role"] not in roles:
            err(f"{where}: unknown role '{e['role']}' (allowed: {roles})")
    return out


def main():
    check_only = "--check" in sys.argv

    goods_raw = load_yaml_dir("goods")
    recipes_raw = load_yaml_dir("recipes")
    with open(os.path.join(DATA, "sources.yaml"), encoding="utf-8") as f:
        named_sources = {s["id"]: s for s in (yaml.safe_load(f) or [])}

    # ---- goods
    goods = {}
    alias_owner = {}
    for g in goods_raw:
        gid = g.get("id")
        where = f"{g['_file']} good '{gid}'"
        if not gid or not ID_RE.match(gid):
            err(f"{where}: missing or invalid id")
            continue
        if gid in goods:
            err(f"{where}: duplicate id (also in {goods[gid]['_file']})")
            continue
        for field in ("name", "category", "description"):
            if not g.get(field):
                err(f"{where}: missing '{field}'")
        if g.get("category") not in CATEGORIES:
            err(f"{where}: category must be one of {CATEGORIES}")
        if "element" in g and g["element"] not in ELEMENTS:
            err(f"{where}: element '{g['element']}' is not a chemical symbol")
        g.setdefault("domains", [g["_stem"]])
        if isinstance(g["domains"], str):
            g["domains"] = [g["domains"]]
        g["aliases"] = [str(a) for a in g.get("aliases", [])]
        for label in [g.get("name", "")] + g["aliases"]:
            key = label.lower()
            if key in alias_owner and alias_owner[key] != gid:
                warn(f"{where}: name/alias '{label}' also used by '{alias_owner[key]}'")
            alias_owner[key] = gid
        goods[gid] = g

    # ---- recipes
    recipes = {}
    used_sources = {}
    for r in recipes_raw:
        rid = r.get("id")
        where = f"{r['_file']} recipe '{rid}'"
        if not rid or not ID_RE.match(rid):
            err(f"{where}: missing or invalid id")
            continue
        if rid in recipes:
            err(f"{where}: duplicate id")
            continue
        if not r.get("name"):
            err(f"{where}: missing name")
        r["inputs"] = normalize_io(r.get("inputs"), INPUT_ROLES, where, "material")
        r["outputs"] = normalize_io(r.get("outputs"), OUTPUT_ROLES, where, "primary")
        if not r["outputs"]:
            err(f"{where}: needs at least one output")
        if not any(o["role"] == "primary" for o in r["outputs"]):
            err(f"{where}: needs a primary output")
        if r.get("confidence") not in CONFIDENCE:
            err(f"{where}: confidence must be one of {CONFIDENCE}")
        for e in r["inputs"] + r["outputs"]:
            if e["good"] not in goods:
                err(f"{where}: unknown good '{e['good']}'")
        ins = [e["good"] for e in r["inputs"]]
        if len(ins) != len(set(ins)):
            err(f"{where}: an input is listed twice")
        r.setdefault("sources", [])
        if not r["sources"]:
            warn(f"{where}: no sources")
        for sid in r["sources"]:
            s = expand_source(sid, named_sources)
            if not s:
                err(f"{where}: unknown source '{sid}' (add it to data/sources.yaml)")
            else:
                used_sources[sid] = s
        recipes[rid] = r

    for g in goods.values():
        if g.get("wikipedia"):
            sid = "wp:" + g["wikipedia"].replace(" ", "_")
            used_sources[sid] = expand_source(sid, named_sources)

    # ---- graph analysis
    produced_by = defaultdict(list)
    used_in = defaultdict(list)
    for r in recipes.values():
        for o in r["outputs"]:
            produced_by[o["good"]].append(r["id"])
        for i in r["inputs"]:
            used_in[i["good"]].append(r["id"])

    for gid, g in goods.items():
        has_recipe = any(
            o["good"] == gid and o["role"] == "primary"
            for rid in produced_by[gid] for o in recipes[rid]["outputs"])
        if g["category"] == "raw":
            g["expansion"] = "terminal"
            if has_recipe:
                warn(f"good '{gid}' is raw but has a producing recipe")
        elif has_recipe:
            g["expansion"] = "expanded"
        elif produced_by[gid]:
            g["expansion"] = "expanded"   # only made as a co-product / byproduct
        else:
            g["expansion"] = "unexpanded"
        if not produced_by[gid] and not used_in[gid]:
            warn(f"good '{gid}' is not connected to any recipe")

    # Every final product must reach at least one raw good upstream.
    def upstream(gid):
        seen, q = {gid}, deque([gid])
        while q:
            cur = q.popleft()
            for rid in produced_by[cur]:
                for i in recipes[rid]["inputs"]:
                    if i["good"] not in seen:
                        seen.add(i["good"])
                        q.append(i["good"])
        return seen

    finals = [g for g in goods.values() if g.get("final")]
    for g in finals:
        up = upstream(g["id"])
        if not any(goods[x]["category"] == "raw" for x in up):
            err(f"final product '{g['id']}' does not reach any raw material")

    # Cycle detection on the good->good dependency graph (Tarjan SCC).
    adj = defaultdict(set)
    for r in recipes.values():
        for o in r["outputs"]:
            for i in r["inputs"]:
                adj[i["good"]].add(o["good"])
    index, low, stack, on, sccs, counter = {}, {}, [], set(), [], [0]
    comp_of, comp_of_list = {}, []
    sys.setrecursionlimit(10000)

    def strong(v):
        index[v] = low[v] = counter[0]
        counter[0] += 1
        stack.append(v)
        on.add(v)
        for w in adj[v]:
            if w not in index:
                strong(w)
                low[v] = min(low[v], low[w])
            elif w in on:
                low[v] = min(low[v], index[w])
        if low[v] == index[v]:
            comp = []
            while True:
                w = stack.pop()
                on.discard(w)
                comp.append(w)
                if w == v:
                    break
            for w in comp:
                comp_of[w] = len(comp_of_list)
            comp_of_list.append(comp)
            if len(comp) > 1 or v in adj[v]:
                sccs.append(sorted(comp))

    for v in list(goods):
        if v not in index:
            strong(v)

    # Bedrock depth: how many recipe levels until every material input is a raw
    # (mined/harvested) good or a pure element. Alternative recipes take the
    # shallowest; inputs that loop back to a good already on the current chain
    # (seed -> crop -> seed, recycling) are skipped, so cycles cannot block it.
    def is_bedrock(gid):
        return goods[gid]["category"] == "raw" or "element" in goods[gid]
    INF = float("inf")
    primary_recipes = defaultdict(list)
    for r in recipes.values():
        for o in r["outputs"]:
            if o["role"] == "primary":
                primary_recipes[o["good"]].append(r)

    def bedrock_depth(root):
        memo, on_path = {}, set()

        def d(gid):
            if is_bedrock(gid):
                return 0
            if gid in memo:
                return memo[gid]
            on_path.add(gid)
            best = INF
            for r in primary_recipes[gid] or [recipes[rid] for rid in produced_by[gid]]:
                mats = [i["good"] for i in r["inputs"] if i["role"] == "material"] or \
                       [i["good"] for i in r["inputs"]]
                best = min(best, 1 + max((d(m) for m in mats if m not in on_path), default=0))
            on_path.discard(gid)
            memo[gid] = best
            return best
        return d(root)

    for gid, g in goods.items():
        dep = bedrock_depth(gid)
        g["bedrock_depth"] = None if dep == INF else dep
        if dep == INF:
            warn(f"good '{gid}' never reaches a raw material or element")

    # ---- report
    for w in warnings:
        print("warning:", w)
    for e in errors:
        print("ERROR:", e)
    print(f"{len(goods)} goods, {len(recipes)} recipes, {len(used_sources)} sources, "
          f"{len(finals)} final products, {len(sccs)} cycles, "
          f"{len(errors)} errors, {len(warnings)} warnings")
    if errors:
        sys.exit(1)
    if check_only:
        return

    evidence = {}
    ev_path = os.path.join(DATA, "evidence.json")
    if os.path.exists(ev_path):
        with open(ev_path, encoding="utf-8") as f:
            evidence = json.load(f)

    def clean(d):
        return {k: v for k, v in d.items() if not k.startswith("_")}

    graph = {
        "meta": {
            "built_at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
            "schema_version": 2,
            "counts": {"goods": len(goods), "recipes": len(recipes),
                       "sources": len(used_sources), "cycles": len(sccs)},
            "categories": CATEGORIES, "input_roles": INPUT_ROLES,
            "output_roles": OUTPUT_ROLES, "confidence": CONFIDENCE,
        },
        "goods": [{**clean(g), "file": g["_file"]} for g in sorted(goods.values(), key=lambda g: g["id"])],
        "recipes": [
            {**clean(r), "file": r["_file"], "evidence": evidence.get("recipes", {}).get(r["id"], {})}
            for r in sorted(recipes.values(), key=lambda r: r["id"])],
        "sources": sorted(used_sources.values(), key=lambda s: s["id"]),
        "cycles": sccs,
        "evidence_meta": evidence.get("meta", {}),
    }
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, "graph.json"), "w", encoding="utf-8") as f:
        json.dump(graph, f, ensure_ascii=False, indent=1)
    # graph.js lets index.html work when opened straight from disk (file://).
    with open(os.path.join(OUT, "graph.js"), "w", encoding="utf-8") as f:
        f.write("window.GRAPH = ")
        json.dump(graph, f, ensure_ascii=False)
        f.write(";\n")
    print("wrote site/data/graph.json and site/data/graph.js")


if __name__ == "__main__":
    main()
