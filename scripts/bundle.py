"""Bundle the simple site into one self-contained HTML file (dist/what-things-are-made-of.html).

Handy for phones or for sending to someone: no folders, no server, just one file.
Run after scripts/build.py.
"""
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.path.join(ROOT, "site")
OUT = os.path.join(ROOT, "dist", "what-things-are-made-of.html")


def read(*p):
    with open(os.path.join(SITE, *p), encoding="utf-8") as f:
        return f.read()


def main():
    html = read("index.html")
    html = html.replace('<link rel="stylesheet" href="style.css">', "<style>\n" + read("style.css") + "\n</style>")
    for src in ["vendor/cytoscape.min.js", "vendor/three.min.js", "vendor/OrbitControls.js", "data/graph.js", "models.js", "view3d.js", "app.js"]:
        code = read(*src.split("/")).replace("</script", "<\\/script")
        html = html.replace(f'<script src="{src}"></script>', "<script>\n" + code + "\n</script>")
    # The advanced tools are separate pages, so they are not part of the single file.
    html = html.replace(' ·\n  <a href="advanced/index.html">Advanced tools</a> (flow diagrams, queries, data quality)', "")
    assert 'src="' not in html, "a script was not inlined"
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(html)
    print(f"wrote {os.path.relpath(OUT, ROOT)} ({os.path.getsize(OUT) // 1024} KB)")


if __name__ == "__main__":
    main()
