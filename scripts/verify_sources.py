#!/usr/bin/env python3
"""Fetch every cited source and check which recipe inputs/outputs it mentions.

For each recipe, every input and output good is checked against the plain text
of each source the recipe cites. A match means the good's name (or an alias) is
mentioned in that source. It is evidence that the link is grounded, not proof.

Writes data/evidence.json (committed). Raw texts are cached in .cache/ (ignored).

Usage:  python3 scripts/verify_sources.py [--refresh]
Needs network access to en.wikipedia.org and pubs.usgs.gov, and `pdftotext`.
"""
import datetime
import glob
import json
import os
import re
import subprocess
import sys
import time
import urllib.parse

import yaml

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, ".cache")
UA = "supply-chain-web/0.1 (open data research project)"
MCS_URL = "https://pubs.usgs.gov/periodicals/mcs2025/mcs2025.pdf"

sys.path.insert(0, os.path.join(ROOT, "scripts"))


def http_get(url):
    """Fetch with curl (respects the proxy and CA settings of the environment)."""
    for attempt in range(8):
        r = subprocess.run(["curl", "-sS", "-f", "-A", UA, "--max-time", "90", url],
                           capture_output=True)
        if r.returncode == 0:
            return r.stdout
        wait = min(60, 3 * 2 ** attempt)
        print(f"  retry {url[:80]} in {wait}s ({r.stderr.decode().strip()[:80]})", file=sys.stderr)
        time.sleep(wait)
    return None


def _wp_cache_path(title):
    return os.path.join(CACHE, "wp", urllib.parse.quote(title, safe="") + ".txt")


def prefetch_wikipedia(titles, refresh):
    """Fetch article wikitext in batches of 20 (one request per batch) into the cache."""
    todo = [t for t in sorted(set(titles)) if refresh or not os.path.exists(_wp_cache_path(t))]
    for n in range(0, len(todo), 20):
        batch = todo[n:n + 20]
        params = {"action": "query", "prop": "revisions", "rvprop": "content", "rvslots": "main",
                  "redirects": "1", "format": "json", "formatversion": "2", "titles": "|".join(batch)}
        texts, cont = {}, {}
        alias = {t: t for t in batch}
        while True:
            url = "https://en.wikipedia.org/w/api.php?" + urllib.parse.urlencode({**params, **cont})
            raw = http_get(url)
            time.sleep(1.0)
            if raw is None:
                break
            data = json.loads(raw)
            q = data.get("query", {})
            for m in q.get("normalized", []) + q.get("redirects", []):
                for k, v in list(alias.items()):
                    if v == m["from"]:
                        alias[k] = m["to"]
            for page in q.get("pages", []):
                revs = page.get("revisions")
                if revs:
                    texts[page["title"]] = revs[0]["slots"]["main"]["content"]
                elif page.get("missing"):
                    texts.setdefault(page["title"], "")
            if "continue" in data:
                cont = data["continue"]
            else:
                break
        for t in batch:
            final = alias[t]
            if final in texts:
                path = _wp_cache_path(t)
                os.makedirs(os.path.dirname(path), exist_ok=True)
                with open(path, "w", encoding="utf-8") as f:
                    f.write(texts[final])
        print(f"prefetched {min(n + 20, len(todo))}/{len(todo)} articles", flush=True)


def wikipedia_text(title, refresh):
    path = _wp_cache_path(title)
    if os.path.exists(path):
        return open(path, encoding="utf-8").read()
    return None


_mcs_chapters = None


def usgs_text(commodity, refresh):
    """Return the text of one commodity chapter of Mineral Commodity Summaries 2025."""
    global _mcs_chapters
    if _mcs_chapters is None:
        pdf = os.path.join(CACHE, "mcs2025.pdf")
        txt = os.path.join(CACHE, "mcs2025.txt")
        if not os.path.exists(pdf) or refresh:
            os.makedirs(CACHE, exist_ok=True)
            data = http_get(MCS_URL)
            if data:
                open(pdf, "wb").write(data)
        if os.path.exists(pdf) and (not os.path.exists(txt) or refresh):
            subprocess.run(["pdftotext", "-layout", pdf, txt], check=True)
        _mcs_chapters = {}
        if os.path.exists(txt):
            pages = open(txt, encoding="utf-8", errors="replace").read().split("\f")
            # Chapters start with an upper-case commodity title followed by "(Data in ...)".
            for i, page in enumerate(pages):
                head = "\n".join(page.strip().splitlines()[:6])
                m = re.search(r"^\s*([A-Z][A-Z ,\-()]+?)\s*\n\s*\(Data in", head, re.M)
                if m:
                    key = re.sub(r"\s+", " ", m.group(1)).strip().upper()
                    _mcs_chapters[key] = page + "\n" + (pages[i + 1] if i + 1 < len(pages) else "")
    key = commodity.replace("_", " ").upper()
    for k, v in _mcs_chapters.items():
        if k == key or k.startswith(key):
            return v
    return ""


SPELLING = [("aluminium", "aluminum"), ("sulphur", "sulfur"), ("sulphate", "sulfate"),
            ("fibre", "fiber"), ("tyre", "tire"), ("fertiliser", "fertilizer"),
            ("plasticiser", "plasticizer"), ("colour", "color"), ("mould", "mold"),
            ("vulcanis", "vulcaniz"), ("maize", "corn")]
STRIP_WORDS = r"^(refined|crude|raw|bleached|battery-grade|battery|industrial|natural|synthetic|separated|ground|whole|white|dried)\s+"


def terms_for(good):
    labels = [good["name"]] + good.get("aliases", []) + [good["id"].replace("-", " ")]
    out = set()
    for label in labels:
        t = re.sub(r"\(.*?\)", "", str(label)).lower().strip()
        if len(t) < 3:
            continue
        variants = {t, re.sub(STRIP_WORDS, "", t)}
        for a, b in SPELLING:
            for v in list(variants):
                variants.add(v.replace(a, b))
                variants.add(v.replace(b, a))
        for v in list(variants):
            if v.endswith("s") and len(v) > 4:
                variants.add(v[:-1])
        out |= {v for v in variants if len(v) >= 3}
    return out


def mentions(text, terms):
    for t in terms:
        if re.search(r"(?<![a-z])" + re.escape(t) + r"(?:s|es)?(?![a-z])", text):
            return True
    return False


def main():
    refresh = "--refresh" in sys.argv
    import build  # reuse the loader so shorthand rules stay in one place

    goods = {g["id"]: g for g in build.load_yaml_dir("goods")}
    recipes = build.load_yaml_dir("recipes")
    wp_titles = [sid[3:].replace("_", " ") for r in recipes for sid in r.get("sources", []) if sid.startswith("wp:")]
    prefetch_wikipedia(wp_titles, refresh)
    texts, status = {}, {}
    result = {}
    for r in recipes:
        ins = build.normalize_io(r.get("inputs"), build.INPUT_ROLES, r["id"], "material")
        outs = build.normalize_io(r.get("outputs"), build.OUTPUT_ROLES, r["id"], "primary")
        per_good = {}
        for sid in r.get("sources", []):
            if sid not in texts:
                if sid.startswith("wp:"):
                    t = wikipedia_text(sid[3:].replace("_", " "), refresh)
                elif sid.startswith("usgs:"):
                    t = usgs_text(sid[5:], refresh)
                else:
                    t = None  # named sources are not fetched
                texts[sid] = t.lower() if t else t
                status[sid] = ("fetched" if t else
                               "not-fetched" if t is None else "empty")
                print(f"{status[sid]:12} {sid}")
            text = texts[sid]
            if not text:
                continue
            for e in ins + outs:
                g = goods.get(e["good"])
                if g and mentions(text, terms_for(g)):
                    per_good.setdefault(e["good"], []).append(sid)
        result[r["id"]] = per_good

    total = sum(len(build.normalize_io(r.get("inputs"), build.INPUT_ROLES, "", "material")) +
                len(build.normalize_io(r.get("outputs"), build.OUTPUT_ROLES, "", "primary"))
                for r in recipes)
    found = sum(len(v) for v in result.values())
    out = {
        "meta": {
            "checked_at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
            "method": "Each recipe input/output is searched (name, aliases, spelling variants) "
                      "in the plain text of each source the recipe cites.",
            "edges_total": total, "edges_mentioned": found,
            "sources": status,
        },
        "recipes": result,
    }
    with open(os.path.join(ROOT, "data", "evidence.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, indent=1, sort_keys=True)
    print(f"{found}/{total} recipe links are mentioned in at least one cited source")
    print("not fetched / empty:", sorted(k for k, v in status.items() if v != "fetched"))


if __name__ == "__main__":
    main()
