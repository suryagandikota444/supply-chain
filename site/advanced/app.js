/* Supply Chain Web — a static explorer for site/data/graph.json.
 * Everything here reads window.GRAPH (from data/graph.js); the data contract is
 * documented in docs/DATA_MODEL.md. Routing is hash-based so the site works from file://.
 */
(function () {
  "use strict";
  const G = window.GRAPH;
  const app = document.getElementById("app");
  if (!G) { app.innerHTML = "<p>Missing data/graph.js — run <code>python3 scripts/build.py</code>.</p>"; return; }

  // ------------------------------------------------------------------ indexes
  const goods = new Map(G.goods.map(g => [g.id, g]));
  const recipes = new Map(G.recipes.map(r => [r.id, r]));
  const sources = new Map(G.sources.map(s => [s.id, s]));
  const producedBy = new Map(), usedIn = new Map();
  for (const g of G.goods) { producedBy.set(g.id, []); usedIn.set(g.id, []); }
  for (const r of G.recipes) {
    for (const o of r.outputs) producedBy.get(o.good).push(r);
    for (const i of r.inputs) usedIn.get(i.good).push(r);
  }
  const finals = G.goods.filter(g => g.final);
  const DEFAULT_HUBS = ["electricity", "process-heat", "water", "diesel", "natural-gas", "sunlight", "air", "carbon-dioxide"];
  const nameIndex = new Map();
  for (const g of G.goods) for (const n of [g.name, ...(g.aliases || [])]) nameIndex.set(n.toLowerCase(), g.id);

  // Upstream: every good needed (transitively) to make id. Returns Map id -> depth.
  // stopAtElements: do not look upstream of pure elements (other than id itself).
  function upstream(id, skip = new Set(), stopAtElements = false) {
    const depth = new Map([[id, 0]]), q = [id];
    while (q.length) {
      const cur = q.shift();
      if (stopAtElements && cur !== id && goods.get(cur).element) continue;
      for (const r of producedBy.get(cur) || []) {
        if (!r.outputs.some(o => o.good === cur && o.role === "primary") && hasPrimaryRecipe(cur)) continue;
        for (const i of r.inputs) {
          if (skip.has(i.good) || depth.has(i.good)) continue;
          depth.set(i.good, depth.get(cur) + 1); q.push(i.good);
        }
      }
    }
    return depth;
  }
  function hasPrimaryRecipe(id) {
    return (producedBy.get(id) || []).some(r => r.outputs.some(o => o.good === id && o.role === "primary"));
  }
  // Downstream: every good that (transitively) uses id, including co-products of those recipes.
  function downstream(id, skip = new Set()) {
    const depth = new Map([[id, 0]]), q = [id];
    while (q.length) {
      const cur = q.shift();
      for (const r of usedIn.get(cur) || []) for (const o of r.outputs) {
        if (o.role !== "primary" && o.role !== "co-product") continue;
        if (skip.has(o.good) || depth.has(o.good)) continue;
        depth.set(o.good, depth.get(cur) + 1); q.push(o.good);
      }
    }
    return depth;
  }
  // Shortest material-flow path from a to b (a is used, eventually, to make b).
  function shortestPath(a, b, skip = new Set()) {
    const prev = new Map([[a, null]]), q = [a];
    while (q.length) {
      const cur = q.shift();
      if (cur === b) break;
      for (const r of usedIn.get(cur) || []) for (const o of r.outputs) {
        if (prev.has(o.good) || (skip.has(o.good) && o.good !== b)) continue;
        prev.set(o.good, { from: cur, recipe: r }); q.push(o.good);
      }
    }
    if (!prev.has(b)) return null;
    const steps = []; let cur = b;
    while (prev.get(cur)) { const p = prev.get(cur); steps.unshift({ good: cur, recipe: p.recipe }); cur = p.from; }
    return [{ good: a, recipe: null }, ...steps];
  }
  const finalsUsing = new Map(); // good id -> list of final product ids that need it
  for (const f of finals) for (const id of upstream(f.id).keys()) {
    if (id === f.id) continue;
    if (!finalsUsing.has(id)) finalsUsing.set(id, []);
    finalsUsing.get(id).push(f.id);
  }

  // ------------------------------------------------------------------ helpers
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const gname = id => goods.get(id)?.name || id;
  const glink = id => `<a href="#/good/${encodeURIComponent(id)}">${esc(gname(id))}</a>`;
  const elPill = g => g.element ? ` <span class="pill element" title="Pure chemical element — a stopping point for decomposition">${esc(g.element)}</span>` : "";
  const catPill = g => `<span class="pill cat-${g.category}${g.expansion === "unexpanded" ? " unexpanded" : ""}" title="${g.expansion === "unexpanded" ? "Not yet traced further" : ""}">${g.category}${g.expansion === "unexpanded" ? " · unexpanded" : ""}</span>${elPill(g)}`;
  const confPill = c => `<span class="pill conf-${c}" title="Author confidence">${c} confidence</span>`;
  const finalProducts = new Set(finals.map(f => f.id));
  function parseHash() {
    const h = location.hash.replace(/^#\/?/, "");
    const [path, qs] = h.split("?");
    const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
    return { parts, params: new URLSearchParams(qs || "") };
  }
  function setHash(path, params) {
    const qs = params ? new URLSearchParams(Object.entries(params).filter(([, v]) => v !== "" && v != null)).toString() : "";
    location.hash = "#/" + path + (qs ? "?" + qs : "");
  }
  function resolveGood(text) {
    if (!text) return null;
    const t = text.trim();
    if (goods.has(t)) return t;
    if (nameIndex.has(t.toLowerCase())) return nameIndex.get(t.toLowerCase());
    const hit = G.goods.find(g => g.name.toLowerCase().includes(t.toLowerCase()));
    return hit ? hit.id : null;
  }
  function matchGoods(q) {
    q = q.trim().toLowerCase();
    if (!q) return [];
    const scored = [];
    for (const g of G.goods) {
      const hay = [g.name, ...(g.aliases || []), g.id].map(s => s.toLowerCase());
      let score = 0;
      if (hay.some(h => h === q)) score = 100;
      else if (hay.some(h => h.startsWith(q))) score = 60;
      else if (hay.some(h => h.includes(q))) score = 40;
      else if ((g.description || "").toLowerCase().includes(q)) score = 10;
      if (score) scored.push([score + (g.final ? 5 : 0), g]);
    }
    return scored.sort((a, b) => b[0] - a[0] || a[1].name.localeCompare(b[1].name)).map(x => x[1]);
  }
  function evidenceFor(r, goodId) {
    const ev = (r.evidence || {})[goodId];
    if (ev && ev.length) return `<span class="ev" title="Mentioned in: ${esc(ev.join(", "))}">✓ in source</span>`;
    return `<span class="ev no" title="Not found in the text of the cited sources">·</span>`;
  }
  function sourceLinks(r) {
    if (!r.sources?.length) return `<div class="src">No sources.</div>`;
    return `<div class="src">Sources: ${r.sources.map(sid => {
      const s = sources.get(sid); if (!s) return esc(sid);
      return `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a> <span class="muted">(${esc(s.publisher)})</span>`;
    }).join(" · ")}</div>`;
  }
  function recipeCard(r, highlight) {
    const side = (list, kind) => `<ul>${list.map(e => `<li>${e.good === highlight ? "<b>" : ""}${glink(e.good)}${e.good === highlight ? "</b>" : ""}
        <span class="role">${esc(e.role)}</span> ${evidenceFor(r, e.good)}</li>`).join("")}</ul>`;
    return `<div class="recipe" id="r-${esc(r.id)}">
      <div class="head"><div><a href="#/recipe/${encodeURIComponent(r.id)}"><b>${esc(r.name)}</b></a></div><div>${confPill(r.confidence)}</div></div>
      <div class="io"><div><div class="role">Inputs</div>${side(r.inputs)}</div><div class="arrow">→</div>
        <div><div class="role">Outputs</div>${side(r.outputs)}</div></div>
      ${r.notes ? `<div class="notes">${esc(r.notes)}</div>` : ""}
      ${sourceLinks(r)}
    </div>`;
  }
  function setNav(name) {
    document.querySelectorAll("nav a").forEach(a => a.classList.toggle("active", a.dataset.nav === name));
    app.classList.toggle("wide", name === "web" || name === "flow");
  }
  function goodOptions() {
    return G.goods.slice().sort((a, b) => a.name.localeCompare(b.name));
  }
  document.getElementById("good-names").innerHTML = goodOptions().map(g => `<option value="${esc(g.name)}">`).join("");
  document.getElementById("quick-search").addEventListener("submit", e => {
    e.preventDefault();
    const q = document.getElementById("quick-q").value;
    const id = resolveGood(q);
    if (id && (goods.get(id).name.toLowerCase() === q.trim().toLowerCase() || goods.has(q.trim()))) setHash("good/" + id);
    else setHash("search", { q, mode: "goods" });
  });

  // ------------------------------------------------------------------ views
  function viewHome() {
    setNav("home");
    const c = G.meta.counts;
    const ev = G.evidence_meta || {};
    const domains = [["food", "Food"], ["technology", "Technology"], ["everyday", "Everyday goods"]];
    app.innerHTML = `
      <h1>How things are made</h1>
      <p class="lede">A connected web of goods: every product broken down into the goods it is made from, and every
        process listed with all its outputs — including co-products and waste. Start with one of the ${finals.length} products, or open the full web.</p>
      <div class="stats">
        <div class="stat"><b>${c.goods}</b>goods</div>
        <div class="stat"><b>${c.recipes}</b>recipes (processes)</div>
        <div class="stat"><b>${G.goods.filter(g => g.category === "raw").length}</b>raw materials</div>
        <div class="stat"><b>${G.goods.filter(g => g.expansion === "unexpanded").length}</b>not yet traced</div>
        <div class="stat"><b>${c.sources}</b>sources cited</div>
        ${ev.edges_total ? `<div class="stat"><b>${Math.round(100 * ev.edges_mentioned / ev.edges_total)}%</b>links found in a cited source</div>` : ""}
      </div>
      ${domains.map(([d, label]) => `<h2>${label}</h2><div class="cards">${finals.filter(f => f.domains.includes(d)).map(f => {
        const up = upstream(f.id, new Set(DEFAULT_HUBS));
        const raws = [...up.keys()].filter(id => goods.get(id).category === "raw");
        const depth = Math.max(...up.values());
        return `<div class="card"><h3>${glink(f.id)}</h3><div class="small muted">${esc(f.description)}</div>
          <div class="meta" title="Excluding utility hubs such as electricity and water">${up.size - 1} goods upstream · ${raws.length} raw materials · ${depth} levels deep</div>
          <div class="meta"><a href="#/flow/${f.id}">Flow diagram</a> · <a href="#/web?focus=${f.id}">See in web</a> · <a href="#/query?type=raw&a=${f.id}">Raw materials</a></div></div>`;
      }).join("")}</div>`).join("")}
      <h2>Try a query</h2>
      <ul class="list">
        <li><a href="#/query?type=path&a=natural-gas&b=milk-chocolate-bar">How does natural gas end up in a chocolate bar?</a></li>
        <li><a href="#/query?type=shared&ids=coffee-maker,led-bulb,bicycle">What do a coffee maker, an LED bulb and a bicycle have in common?</a></li>
        <li><a href="#/query?type=downstream&a=sulfuric-acid">Which products depend on sulfuric acid?</a></li>
        <li><a href="#/query?type=path&a=bauxite&b=led-bulb">From bauxite to an LED bulb</a></li>
        <li><a href="#/query?type=raw&a=pencil">Every raw material in a pencil</a></li>
        <li><a href="#/query?type=path&a=coffee-cherries&b=bottle-of-cola">From a coffee farm to a bottle of cola (via decaf caffeine)</a></li>
        <li><a href="#/query?type=shared&ids=e-bike,solar-panel,usb-c-charger">What do an e-bike, a solar panel and a phone charger share?</a></li>
      </ul>`;
  }

  function viewGood(id) {
    const g = goods.get(id);
    setNav("");
    if (!g) { app.innerHTML = `<p>Unknown good <code>${esc(id)}</code>.</p>`; return; }
    const makes = producedBy.get(id);
    const primaryMakes = makes.filter(r => r.outputs.some(o => o.good === id && o.role === "primary"));
    const sideMakes = makes.filter(r => !primaryMakes.includes(r));
    const uses = usedIn.get(id);
    const coProducts = new Map();
    for (const r of primaryMakes) for (const o of r.outputs) if (o.good !== id) coProducts.set(o.good, o.role);
    const usedByFinals = finalsUsing.get(id) || [];
    const up = upstream(id), down = downstream(id);
    const wp = g.wikipedia ? `<a href="https://en.wikipedia.org/wiki/${encodeURIComponent(g.wikipedia)}" target="_blank" rel="noopener">Wikipedia</a>` : "";
    app.innerHTML = `
      <div class="muted small">${g.domains.map(esc).join(" · ")}</div>
      <h1>${esc(g.name)} ${catPill(g)} ${g.final ? '<span class="pill cat-product">final product</span>' : ""}</h1>
      ${g.aliases?.length ? `<div class="muted small">Also: ${g.aliases.map(esc).join(", ")}</div>` : ""}
      <p class="lede">${esc(g.description)} ${wp}</p>
      <div class="stats">
        <div class="stat"><b>${up.size - 1}</b>goods upstream</div>
        <div class="stat"><b>${down.size - 1}</b>goods downstream</div>
        <div class="stat"><b>${usedByFinals.length}</b>of ${finals.length} products need it</div>
        <div class="stat" title="Recipe levels until every material input is a raw material or a pure element (deepest branch, shallowest alternative)"><b>${g.bedrock_depth ?? "–"}</b>levels to raw / element</div>
      </div>
      ${usedByFinals.length ? `<div class="small">Needed for: ${usedByFinals.map(glink).join(", ")}</div>` : ""}
      <div class="form-row small">
        <a href="#/flow/${id}">Flow diagram</a> ·
        <a href="#/web?focus=${id}">Show in full web</a> ·
        <a href="#/query?type=raw&a=${id}">Raw materials</a> ·
        <a href="#/query?type=upstream&a=${id}">Everything upstream</a> ·
        <a href="#/query?type=downstream&a=${id}">Everything downstream</a>
      </div>
      <div class="grid2">
        <div>
          <h2>Made by</h2>
          ${g.category === "raw" ? `<p class="empty">A raw material — taken directly from nature.</p>` : ""}
          ${g.element ? `<p class="empty">A pure element (${esc(g.element)}) — a stopping point for decomposition. How it is won from ore is shown below.</p>` : ""}
          ${!makes.length && g.category !== "raw" ? `<p class="empty">Not traced yet. This good is marked <b>unexpanded</b>.</p>` : ""}
          ${primaryMakes.length > 1 ? `<p class="small muted">${primaryMakes.length} alternative recipes.</p>` : ""}
          ${primaryMakes.map(r => recipeCard(r, id)).join("")}
          ${sideMakes.length ? `<h3>Also comes out of</h3>${sideMakes.map(r => recipeCard(r, id)).join("")}` : ""}
          ${coProducts.size ? `<h3>Co-produced with</h3><ul class="list">${[...coProducts].map(([c, role]) => `<li>${glink(c)} <span class="role">${role}</span></li>`).join("")}</ul>` : ""}
        </div>
        <div>
          <h2>Used in</h2>
          ${uses.length ? `<ul class="list">${uses.map(r => `<li><a href="#/recipe/${r.id}">${esc(r.name)}</a> → ${r.outputs.filter(o => o.role === "primary").map(o => glink(o.good)).join(", ")}
             <span class="role">as ${esc(r.inputs.find(i => i.good === id).role)}</span></li>`).join("")}</ul>` : `<p class="empty">Not used by any recipe yet.</p>`}
          <h2>Local web</h2>
          <div id="cy" class="small"></div>
        </div>
      </div>
      <h2>Supply tree</h2>
      <p class="small muted">Click to unfold. Each level shows the recipe and its inputs. ↺ marks a good already shown higher up (a loop or shared input).</p>
      <div id="tree"></div>`;
    renderTree(document.getElementById("tree"), id);
    renderLocalGraph(id);
  }

  function renderTree(el, rootId) {
    function node(id, seen, open) {
      const g = goods.get(id);
      const rs = (producedBy.get(id) || []).filter(r => r.outputs.some(o => o.good === id && o.role === "primary"));
      if (!rs.length || seen.has(id)) {
        return `<div class="leaf">${glink(id)} ${catPill(g)} ${seen.has(id) && rs.length ? '<span class="muted" title="Shown elsewhere in this tree">↺</span>' : ""}</div>`;
      }
      const d = document.createElement("details");
      d.className = "tree"; d.open = !!open;
      d.innerHTML = `<summary>${glink(id)} ${catPill(g)} <span class="via">${rs.length > 1 ? rs.length + " recipes" : "via " + esc(rs[0].name)}</span></summary>`;
      d.dataset.id = id;
      d._seen = new Set([...seen, id]);
      d._filled = false;
      const fill = () => {
        if (d._filled) return; d._filled = true;
        for (const r of rs) {
          if (rs.length > 1) { const h = document.createElement("div"); h.className = "via leaf"; h.textContent = "Recipe: " + r.name; d.appendChild(h); }
          for (const i of r.inputs) {
            const child = node(i.good, d._seen, false);
            if (typeof child === "string") { const w = document.createElement("div"); w.innerHTML = child; d.appendChild(w.firstElementChild); }
            else d.appendChild(child);
          }
        }
      };
      d.addEventListener("toggle", fill);
      if (open) fill();
      return d;
    }
    const root = node(rootId, new Set(), true);
    el.innerHTML = "";
    if (typeof root === "string") el.innerHTML = root; else { root.classList.add("tree-root"); el.appendChild(root); }
  }

  const CAT_COLORS = { raw: "#8a5a2b", commodity: "#2f7d4f", intermediate: "#6b5bb5", component: "#c26a12", product: "#c2264b" };
  function cyStyle() {
    const dark = matchMedia("(prefers-color-scheme: dark)").matches;
    const ink = dark ? "#ecebe6" : "#1d1d1b";
    return [
      { selector: "node", style: { "background-color": e => CAT_COLORS[e.data("cat")] || "#888", label: "data(label)",
        "font-size": 9, color: ink, "text-valign": "bottom", "text-margin-y": 2, width: "data(size)", height: "data(size)",
        "text-wrap": "wrap", "text-max-width": 90, "min-zoomed-font-size": 7 } },
      { selector: "node.recipe", style: { shape: "diamond", "background-color": "#999", width: 9, height: 9, label: "", } },
      { selector: "node.final", style: { "border-width": 3, "border-color": "#c2264b", "font-weight": "bold", "font-size": 11 } },
      { selector: "edge", style: { width: 0.7, "line-color": dark ? "#555" : "#c9c8c0", "curve-style": "bezier",
        "target-arrow-shape": "triangle", "target-arrow-color": dark ? "#555" : "#c9c8c0", "arrow-scale": 0.6 } },
      { selector: "edge.coproduct", style: { "line-style": "dashed" } },
      { selector: ".faded", style: { opacity: 0.12 } },
      { selector: "node.hl", style: { "border-width": 3, "border-color": "#2d5bd7" } },
      { selector: "edge.hl", style: { "line-color": "#2d5bd7", "target-arrow-color": "#2d5bd7", width: 1.6 } },
    ];
  }

  function renderLocalGraph(id) {
    const el = document.getElementById("cy");
    const elements = [], seen = new Set();
    const addGood = gid => { if (seen.has(gid)) return; seen.add(gid); const g = goods.get(gid);
      elements.push({ data: { id: gid, label: g.name, cat: g.category, size: gid === id ? 26 : 14 }, classes: g.final ? "final" : "" }); };
    addGood(id);
    const rs = new Set([...producedBy.get(id), ...usedIn.get(id)]);
    for (const r of rs) {
      elements.push({ data: { id: "r:" + r.id, label: r.name }, classes: "recipe" });
      for (const i of r.inputs) { addGood(i.good); elements.push({ data: { id: `e:${i.good}>${r.id}`, source: i.good, target: "r:" + r.id } }); }
      for (const o of r.outputs) { addGood(o.good); elements.push({ data: { id: `e:${r.id}>${o.good}`, source: "r:" + r.id, target: o.good }, classes: o.role !== "primary" ? "coproduct" : "" }); }
    }
    const cy = cytoscape({ container: el, elements, style: cyStyle(), layout: { name: "breadthfirst", directed: true, spacingFactor: 0.9, roots: [...rs].length ? undefined : [id] }, wheelSensitivity: 0.3 });
    cy.layout({ name: "cose", animate: false, nodeRepulsion: 9000, idealEdgeLength: 50 }).run();
    cy.on("tap", "node", e => { const n = e.target.id(); if (n.startsWith("r:")) setHash("recipe/" + n.slice(2)); else setHash("good/" + n); });
  }

  function viewRecipe(id) {
    setNav("");
    const r = recipes.get(id);
    if (!r) { app.innerHTML = `<p>Unknown recipe <code>${esc(id)}</code>.</p>`; return; }
    const alts = new Set();
    for (const o of r.outputs.filter(o => o.role === "primary"))
      for (const x of producedBy.get(o.good)) if (x.id !== r.id && x.outputs.some(p => p.good === o.good && p.role === "primary")) alts.add(x);
    app.innerHTML = `<div class="muted small">Recipe (process) · <code>${esc(r.id)}</code></div><h1>${esc(r.name)}</h1>
      ${recipeCard(r)}
      ${alts.size ? `<h2>Alternative recipes for the same good</h2>${[...alts].map(x => recipeCard(x)).join("")}` : ""}
      <p class="small muted">✓ in source = the good is mentioned in the text of at least one cited source (checked automatically).
      Edit this recipe in <code>${esc(r.file || "data/recipes/")}</code>.</p>`;
  }

  // ---------------------------------------------------------------- full web
  function viewWeb(params) {
    setNav("web");
    const hideHubs = params.get("hubs") !== "show";
    const showRecipes = params.get("recipes") === "1";
    const focus = params.get("focus") || "";
    const domainFilter = params.get("domain") || "";
    const only = params.get("only") !== "0";
    const maxDepth = params.get("depth") || "3";
    const hubs = new Set(DEFAULT_HUBS);
    app.innerHTML = `
      <div class="graph-controls">
        <label><input type="checkbox" id="hubs" ${hideHubs ? "checked" : ""}> Hide utility hubs
          <span class="muted small" title="${DEFAULT_HUBS.join(", ")}">(electricity, heat, water…)</span></label>
        <label><input type="checkbox" id="recipes" ${showRecipes ? "checked" : ""}> Show recipes as nodes</label>
        <label>Focus product <select id="focus"><option value="">— everything —</option>
          ${goodOptions().map(g => `<option value="${g.id}" ${g.id === focus ? "selected" : ""}>${esc(g.name)}${g.final ? " ★" : ""}</option>`).join("")}</select></label>
        ${focus ? `<label><input type="checkbox" id="only" ${only ? "checked" : ""}> Only this chain</label>
          <label>Depth <select id="depth">${["1", "2", "3", "4", "6", "all"].map(d => `<option ${d === maxDepth ? "selected" : ""}>${d}</option>`).join("")}</select></label>` : ""}
        <label>Domain <select id="domain"><option value="">all</option>
          ${[...new Set(G.goods.flatMap(g => g.domains))].sort().map(d => `<option ${d === domainFilter ? "selected" : ""}>${esc(d)}</option>`).join("")}</select></label>
        <div class="legend">${Object.entries(CAT_COLORS).map(([k, v]) => `<span style="color:${v}">${k}</span>`).join("")}</div>
      </div>
      <div class="graph-wrap"><div id="cy"></div><div class="info-box" id="info"></div></div>
      <p class="small muted">Arrows point from input to output. Scroll to zoom, drag to pan, click a node for details,
        double-click to open its page. ${focus ? (only ? "Showing goods within the chosen number of steps of the focused good; material flows top to bottom." : "Faded nodes are not part of the focused good's supply chain.") : "Zoom in to see all labels."}</p>`;
    const update = () => setHash("web", {
      hubs: document.getElementById("hubs").checked ? "" : "show",
      recipes: document.getElementById("recipes").checked ? "1" : "",
      focus: document.getElementById("focus").value, domain: document.getElementById("domain").value,
      only: document.getElementById("only") && !document.getElementById("only").checked ? "0" : "",
      depth: document.getElementById("depth") ? document.getElementById("depth").value : "" });
    ["hubs", "recipes", "focus", "domain", "only", "depth"].forEach(x => document.getElementById(x)?.addEventListener("change", update));

    const skip = hideHubs ? hubs : new Set();
    let keep = null, upD = new Map(), downD = new Map();
    if (focus) {
      const lim = maxDepth === "all" ? Infinity : Number(maxDepth);
      upD = new Map([...upstream(focus, skip)].filter(([, d]) => d <= lim));
      downD = new Map([...downstream(focus, skip)].filter(([, d]) => d <= lim));
      keep = new Set([...upD.keys(), ...downD.keys()]);
    }
    const layered = focus && only;
    // In layered mode, keep only edges between adjacent levels of the focused chain.
    const chainEdge = (i, o) => (upD.has(i) && upD.has(o) && upD.get(i) === upD.get(o) + 1) ||
                                (downD.has(i) && downD.has(o) && downD.get(o) === downD.get(i) + 1);
    const inDomain = g => !domainFilter || g.domains.includes(domainFilter);
    const visible = g => !skip.has(g.id) && inDomain(g) && (!focus || !only || keep.has(g.id));
    const degree = new Map();
    for (const r of G.recipes) for (const e of [...r.inputs, ...r.outputs]) degree.set(e.good, (degree.get(e.good) || 0) + 1);
    const elements = [];
    for (const g of G.goods) if (visible(g)) elements.push({ data: { id: g.id, label: g.name, cat: g.category,
      size: 8 + Math.min(26, Math.sqrt(degree.get(g.id) || 1) * 4) }, classes: (g.final ? "final " : "") + (keep && !keep.has(g.id) ? "faded" : "") });
    const vis = new Set(elements.map(e => e.data.id));
    const edgeSeen = new Set();
    for (const r of G.recipes) {
      const ins = r.inputs.filter(i => vis.has(i.good)), outs = r.outputs.filter(o => vis.has(o.good));
      if (!outs.length) continue;
      const fadedR = keep && !r.outputs.some(o => keep.has(o.good) && o.role === "primary") ;
      if (showRecipes) {
        elements.push({ data: { id: "r:" + r.id, label: r.name }, classes: "recipe" + (fadedR ? " faded" : "") });
        for (const i of ins) elements.push({ data: { id: `e:${i.good}>${r.id}`, source: i.good, target: "r:" + r.id }, classes: fadedR ? "faded" : "" });
        for (const o of outs) elements.push({ data: { id: `e:${r.id}>${o.good}`, source: "r:" + r.id, target: o.good }, classes: (o.role !== "primary" ? "coproduct " : "") + (fadedR ? "faded" : "") });
      } else {
        for (const i of ins) for (const o of outs) {
          const k = i.good + ">" + o.good; if (edgeSeen.has(k) || i.good === o.good) continue;
          if (layered && !chainEdge(i.good, o.good)) continue;
          edgeSeen.add(k);
          const faded = keep && !(keep.has(i.good) && keep.has(o.good));
          elements.push({ data: { id: "e:" + k, source: i.good, target: o.good, recipe: r.id }, classes: (o.role !== "primary" ? "coproduct " : "") + (faded ? "faded" : "") });
        }
      }
    }
    if (layered && !showRecipes) {
      // Level = signed distance from the focus: upstream above (negative), downstream below.
      const level = id => upD.has(id) ? -upD.get(id) : downD.get(id);
      const rows = new Map();
      for (const e of elements) if (!e.data.source) { const l = level(e.data.id); (rows.get(l) || rows.set(l, []).get(l)).push(e); }
      const PER_ROW = 10, COL = 135, LINE = 60, GAP = 110;
      let y = 0;
      for (const l of [...rows.keys()].sort((a, b) => a - b)) {
        const row = rows.get(l);
        row.sort((a, b) => a.data.cat.localeCompare(b.data.cat) || a.data.label.localeCompare(b.data.label));
        row.forEach((e, i) => {
          const line = Math.floor(i / PER_ROW), inLine = Math.min(PER_ROW, row.length - line * PER_ROW);
          e.position = { x: (i % PER_ROW - (inLine - 1) / 2) * COL + (line % 2) * COL / 2, y: y + line * LINE };
        });
        y += Math.ceil(row.length / PER_ROW) * LINE + GAP;
      }
    }
    const cy = cytoscape({ container: document.getElementById("cy"), elements, style: cyStyle(), wheelSensitivity: 0.3,
      layout: layered ? (showRecipes ? { name: "breadthfirst", directed: true } : { name: "preset" })
        : { name: "cose", animate: false, randomize: true, nodeRepulsion: 12000, idealEdgeLength: 70, gravity: 0.4, numIter: 1500 } });
    if (!layered) cy.style().selector("node").style("min-zoomed-font-size", 11).update();
    if (focus && cy.getElementById(focus).length) { cy.getElementById(focus).addClass("hl"); }
    const info = document.getElementById("info");
    cy.on("tap", "node", e => {
      const id = e.target.id();
      cy.elements().removeClass("hl"); e.target.addClass("hl"); e.target.connectedEdges().addClass("hl");
      if (id.startsWith("r:")) { const r = recipes.get(id.slice(2));
        info.innerHTML = `<b><a href="#/recipe/${r.id}">${esc(r.name)}</a></b><div class="small">In: ${r.inputs.map(i => esc(gname(i.good))).join(", ")}</div><div class="small">Out: ${r.outputs.map(o => esc(gname(o.good))).join(", ")}</div>`;
      } else { const g = goods.get(id);
        info.innerHTML = `<b>${glink(id)}</b> ${catPill(g)}<div class="small muted">${esc(g.description)}</div>
          <div class="small">Made from: ${[...new Set(producedBy.get(id).flatMap(r => r.inputs.map(i => i.good)))].slice(0, 12).map(glink).join(", ") || "—"}</div>
          <div class="small">Used in: ${[...new Set(usedIn.get(id).flatMap(r => r.outputs.filter(o => o.role === "primary").map(o => o.good)))].slice(0, 12).map(glink).join(", ") || "—"}</div>
          <div class="small"><a href="#/web?focus=${id}${hideHubs ? "" : "&hubs=show"}">Focus on this</a></div>`; }
      info.style.display = "block";
    });
    cy.on("dbltap", "node", e => { const id = e.target.id(); setHash(id.startsWith("r:") ? "recipe/" + id.slice(2) : "good/" + id); });
    cy.on("tap", e => { if (e.target === cy) { info.style.display = "none"; cy.elements().removeClass("hl"); } });
    if (focus) cy.fit(cy.nodes().not(".faded"), 40);
  }


  // ------------------------------------------------------------------ flow (Sankey-style)
  // No quantities exist in the data, so every link has the same width: band thickness shows
  // how many supply links meet at a good, not how much material flows.
  function viewFlow(id, params) {
    setNav("flow");
    if (!id) id = finals[0].id;
    const g = goods.get(id);
    if (!g) { app.innerHTML = `<p>Unknown good <code>${esc(id)}</code>.</p>`; return; }
    const maxDepth = params.get("depth") || "4";
    const hideHubs = params.get("hubs") !== "show";
    const stopEl = params.get("el") !== "go";
    const skip = hideHubs ? new Set(DEFAULT_HUBS.filter(h => h !== id)) : new Set();
    const lim = maxDepth === "all" ? Infinity : Number(maxDepth);
    const up = new Map([...upstream(id, skip, stopEl)].filter(([, d]) => d <= lim));
    app.innerHTML = `<h1>Flow into ${esc(g.name)}</h1>
      <div class="graph-controls">
        <label>Good <select id="fgood">${goodOptions().filter(x => producedBy.get(x.id).length).map(x =>
          `<option value="${x.id}" ${x.id === id ? "selected" : ""}>${esc(x.name)}${x.final ? " ★" : ""}</option>`).join("")}</select></label>
        <label>Depth <select id="fdepth">${["2", "3", "4", "5", "6", "all"].map(d => `<option ${d === maxDepth ? "selected" : ""}>${d}</option>`).join("")}</select></label>
        <label><input type="checkbox" id="fhubs" ${hideHubs ? "checked" : ""}> Hide utility hubs</label>
        <label title="Stop at pure elements such as copper, silicon or chlorine instead of tracing them back to ore"><input type="checkbox" id="fel" ${stopEl ? "checked" : ""}> Stop at elements</label>
        <div class="legend">${Object.entries(CAT_COLORS).map(([k, v]) => `<span style="color:${v}">${k}</span>`).join("")}</div>
      </div>
      <p class="small muted">Materials flow left to right, from raw materials to ${esc(g.name)}. Each band is one input of one recipe;
        there are no quantities, so a node's height shows how many links meet there, not tonnage. Hover a node to trace it, click to open it.
        Goods that feed several steps appear once, at their shortest distance.</p>
      <div class="flow-wrap"><svg id="flow"></svg></div>`;
    const go = () => setHash("flow/" + document.getElementById("fgood").value,
      { depth: document.getElementById("fdepth").value, hubs: document.getElementById("fhubs").checked ? "" : "show",
        el: document.getElementById("fel").checked ? "" : "go" });
    ["fgood", "fdepth", "fhubs", "fel"].forEach(x => document.getElementById(x).addEventListener("change", go));

    // Links between adjacent levels only (input at depth d+1 → output at depth d).
    const links = [], seenL = new Set();
    for (const [t, d] of up) {
      const prim = producedBy.get(t).filter(r => r.outputs.some(o => o.good === t && o.role === "primary"));
      for (const r of (prim.length ? prim : producedBy.get(t)))
        for (const i of r.inputs) {
          if (up.get(i.good) !== d + 1) continue;
          const k = i.good + ">" + t; if (seenL.has(k)) continue; seenL.add(k);
          links.push({ s: i.good, t, recipe: r });
        }
    }
    const depthMax = Math.max(...up.values());
    const cols = [];
    for (const [n, d] of up) (cols[depthMax - d] ||= []).push(n);
    const U = 7, GAP = 10, COLW = 230, NODEW = 12, TOP = 10;
    const ins = new Map(), outs = new Map();
    for (const n of up.keys()) { ins.set(n, []); outs.set(n, []); }
    for (const l of links) { outs.get(l.s).push(l); ins.get(l.t).push(l); }
    const h = n => Math.max(1, ins.get(n).length, outs.get(n).length) * U;
    const y = new Map();
    const place = col => { let cy = TOP; for (const n of col) { y.set(n, cy); cy += h(n) + GAP; } return cy; };
    cols.forEach(c => c.sort((a, b) => goods.get(a).category.localeCompare(goods.get(b).category) || gname(a).localeCompare(gname(b))));
    cols.forEach(place);
    const centre = n => y.get(n) + h(n) / 2;
    for (let pass = 0; pass < 6; pass++) {  // barycentre sweeps to reduce crossings
      const order = pass % 2 ? [...cols.keys()].reverse() : [...cols.keys()];
      for (const ci of order) {
        const bc = n => { const nb = [...ins.get(n).map(l => l.s), ...outs.get(n).map(l => l.t)];
          return nb.length ? nb.reduce((a, m) => a + centre(m), 0) / nb.length : centre(n); };
        cols[ci].sort((a, b) => bc(a) - bc(b));
        place(cols[ci]);
      }
    }
    const height = Math.max(...cols.map(c => place(c))) + TOP;
    const width = cols.length * COLW + 260;
    const x = n => (depthMax - up.get(n)) * COLW + 10;
    // Stack link ends on each node, ordered by the other end's position.
    const outOff = new Map(), inOff = new Map();
    for (const n of up.keys()) {
      outs.get(n).sort((a, b) => centre(a.t) - centre(b.t)).forEach((l, k) => outOff.set(l, y.get(n) + k * U + U / 2));
      ins.get(n).sort((a, b) => centre(a.s) - centre(b.s)).forEach((l, k) => inOff.set(l, y.get(n) + k * U + U / 2));
    }
    const svg = document.getElementById("flow");
    svg.setAttribute("width", width); svg.setAttribute("height", height);
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    const paths = links.map((l, k) => {
      const x0 = x(l.s) + NODEW, x1 = x(l.t), y0 = outOff.get(l), y1 = inOff.get(l), xm = (x0 + x1) / 2;
      return `<path class="flink" data-s="${esc(l.s)}" data-t="${esc(l.t)}" d="M${x0},${y0} C${xm},${y0} ${xm},${y1} ${x1},${y1}"
        stroke="${CAT_COLORS[goods.get(l.s).category]}" stroke-width="${U - 1}"><title>${esc(gname(l.s))} → ${esc(gname(l.t))} (${esc(l.recipe.name)})</title></path>`;
    }).join("");
    const nodes = [...up.keys()].map(n => {
      const gg = goods.get(n), last = up.get(n) === 0;
      return `<g class="fnode" data-id="${esc(n)}"><rect x="${x(n)}" y="${y.get(n)}" width="${NODEW}" height="${h(n)}" rx="2" fill="${CAT_COLORS[gg.category]}"></rect>
        <text x="${x(n) + NODEW + 5}" y="${centre(n) + 4}"${last ? ' font-weight="600"' : ""}>${esc(gg.name)}${gg.element ? ` [${esc(gg.element)}]` : ""}</text></g>`;
    }).join("");
    svg.innerHTML = paths + nodes;
    // Hover: highlight everything connected upstream and downstream of the node.
    const adjUp = new Map(), adjDown = new Map();
    for (const l of links) { (adjUp.get(l.t) || adjUp.set(l.t, []).get(l.t)).push(l.s); (adjDown.get(l.s) || adjDown.set(l.s, []).get(l.s)).push(l.t); }
    const reach = (start, adj) => { const seen = new Set([start]), q = [start];
      while (q.length) for (const m of adj.get(q.shift()) || []) if (!seen.has(m)) { seen.add(m); q.push(m); } return seen; };
    svg.querySelectorAll(".fnode").forEach(el => {
      const n = el.dataset.id;
      el.addEventListener("mouseenter", () => {
        const on = new Set([...reach(n, adjUp), ...reach(n, adjDown)]);
        svg.classList.add("dim");
        svg.querySelectorAll(".flink").forEach(p => p.classList.toggle("on", on.has(p.dataset.s) && on.has(p.dataset.t)));
        svg.querySelectorAll(".fnode").forEach(q => q.classList.toggle("on", on.has(q.dataset.id)));
      });
      el.addEventListener("mouseleave", () => svg.classList.remove("dim"));
      el.addEventListener("click", () => setHash("good/" + n));
    });
  }

  // ------------------------------------------------------------------ search
  function viewSearch(params) {
    setNav("search");
    const q = params.get("q") || "", mode = params.get("mode") || "goods";
    const modes = [["goods", "Goods"], ["inputs", "As an input (what uses it?)"], ["outputs", "As an output (what produces it?)"], ["recipes", "Processes"]];
    app.innerHTML = `<h1>Search</h1>
      <form class="form-row" id="sf"><input type="search" id="sq" value="${esc(q)}" placeholder="e.g. copper, sugar, glass" style="min-width:22rem" autofocus>
        <button>Search</button></form>
      <div class="tabs">${modes.map(([m, l]) => `<a href="#/search?q=${encodeURIComponent(q)}&mode=${m}" class="${m === mode ? "active" : ""}">${l}</a>`).join("")}</div>
      <div id="results"></div>`;
    document.getElementById("sf").addEventListener("submit", e => { e.preventDefault(); setHash("search", { q: document.getElementById("sq").value, mode }); });
    const out = document.getElementById("results");
    if (!q.trim()) { out.innerHTML = `<p class="muted">Type a name, alias or word from a description.</p>`; return; }
    const hits = matchGoods(q);
    if (mode === "goods") {
      out.innerHTML = hits.length ? `<p class="muted small">${hits.length} goods</p><ul class="list">${hits.map(g =>
        `<li>${glink(g.id)} ${catPill(g)} <span class="small muted">${esc(g.description)}</span></li>`).join("")}</ul>` : `<p class="empty">No goods match.</p>`;
    } else if (mode === "inputs") {
      const rows = hits.filter(g => usedIn.get(g.id).length);
      out.innerHTML = rows.length ? rows.map(g => `<div class="panel"><b>${glink(g.id)}</b> is an input to ${usedIn.get(g.id).length} recipe(s):
        <ul class="list">${usedIn.get(g.id).map(r => `<li><a href="#/recipe/${r.id}">${esc(r.name)}</a> → ${r.outputs.map(o => glink(o.good) + ` <span class="role">${o.role}</span>`).join(", ")}</li>`).join("")}</ul>
        ${(finalsUsing.get(g.id) || []).length ? `<div class="small">Ends up in: ${finalsUsing.get(g.id).map(glink).join(", ")}</div>` : ""}</div>`).join("")
        : `<p class="empty">No matching good is used as an input.</p>`;
    } else if (mode === "outputs") {
      const rows = hits.filter(g => producedBy.get(g.id).length);
      out.innerHTML = rows.length ? rows.map(g => `<div class="panel"><b>${glink(g.id)}</b> comes out of ${producedBy.get(g.id).length} recipe(s):
        <ul class="list">${producedBy.get(g.id).map(r => `<li><a href="#/recipe/${r.id}">${esc(r.name)}</a> as <span class="role">${r.outputs.find(o => o.good === g.id).role}</span>
          — from ${r.inputs.map(i => glink(i.good)).join(", ")}</li>`).join("")}</ul></div>`).join("")
        : `<p class="empty">No matching good is produced by any recipe (it may be raw or unexpanded).</p>`;
    } else {
      const ql = q.toLowerCase();
      const rs = G.recipes.filter(r => (r.name + " " + (r.notes || "") + " " + r.id).toLowerCase().includes(ql));
      out.innerHTML = rs.length ? rs.map(r => recipeCard(r)).join("") : `<p class="empty">No processes match.</p>`;
    }
  }

  // ------------------------------------------------------------------ query
  function viewQuery(params) {
    setNav("query");
    const type = params.get("type") || "path";
    const a = params.get("a") || "", b = params.get("b") || "", ids = (params.get("ids") || "").split(",").filter(Boolean);
    const hideHubs = params.get("hubs") !== "show";
    const types = [["path", "Path A → B"], ["shared", "Shared inputs"], ["raw", "Raw materials of"], ["upstream", "Everything upstream of"], ["downstream", "Everything downstream of"]];
    const field = (name, val, ph) => `<input type="text" name="${name}" list="good-names" value="${esc(val ? gname(val) : "")}" placeholder="${ph}" style="min-width:16rem">`;
    let form = "";
    if (type === "path") form = `${field("a", a, "From (e.g. Natural gas)")} → ${field("b", b, "To (e.g. Milk chocolate bar)")}`;
    else if (type === "shared") form = `<input type="text" name="ids" value="${esc(ids.map(gname).join(", "))}" placeholder="Comma-separated goods, e.g. Bicycle, Coffee maker" style="min-width:30rem">`;
    else form = field("a", a, "Good (e.g. Pencil)");
    app.innerHTML = `<h1>Query the web</h1>
      <div class="tabs">${types.map(([t, l]) => `<a href="#/query?type=${t}" class="${t === type ? "active" : ""}">${l}</a>`).join("")}</div>
      <form class="form-row" id="qf">${form}
        <label><input type="checkbox" name="hubs" ${hideHubs ? "checked" : ""}> Skip utility hubs</label><button>Run</button></form>
      <div id="qout"></div>`;
    document.getElementById("qf").addEventListener("submit", e => {
      e.preventDefault(); const f = new FormData(e.target);
      const p = { type, hubs: f.get("hubs") ? "" : "show" };
      if (f.has("a")) p.a = resolveGood(f.get("a")) || f.get("a");
      if (f.has("b")) p.b = resolveGood(f.get("b")) || f.get("b");
      if (f.has("ids")) p.ids = String(f.get("ids")).split(",").map(s => resolveGood(s)).filter(Boolean).join(",");
      setHash("query", p);
    });
    const out = document.getElementById("qout");
    const skip = hideHubs ? new Set(DEFAULT_HUBS.filter(h => h !== a && h !== b)) : new Set();
    const bad = x => x && !goods.has(x) ? `<p class="empty">Unknown good “${esc(x)}”.</p>` : "";
    if (bad(a) || bad(b)) { out.innerHTML = bad(a) + bad(b); return; }

    if (type === "path" && a && b) {
      const p = shortestPath(a, b, skip);
      const rev = p ? null : shortestPath(b, a, skip);
      const show = (path, x, y) => `<p>${glink(x)} is ${path.length - 1} step(s) upstream of ${glink(y)}:</p>
        <div class="panel">${path.map((s, i) => `<div class="path">${i ? `<span class="step-r">↓ <a href="#/recipe/${s.recipe.id}">${esc(s.recipe.name)}</a>
          ${s.recipe.outputs.find(o => o.good === s.good).role !== "primary" ? `(as ${s.recipe.outputs.find(o => o.good === s.good).role})` : ""}</span><br>` : ""}
          ${glink(s.good)} ${catPill(goods.get(s.good))}</div>`).join("")}</div>
        <p class="small muted">This is the shortest chain. There may be many others — try with hubs shown, or explore the supply tree of ${glink(y)}.</p>`;
      out.innerHTML = p ? show(p, a, b) : rev ? `<p>No path from ${glink(a)} to ${glink(b)}, but the reverse exists.</p>` + show(rev, b, a)
        : `<p class="empty">No connection found between these goods${hideHubs ? " (try including utility hubs)" : ""}.</p>`;
    } else if (type === "shared" && ids.length >= 2) {
      const sets = ids.map(id => upstream(id, skip));
      const common = [...sets[0].keys()].filter(x => !ids.includes(x) && sets.every(s => s.has(x)));
      const byCat = {};
      for (const x of common) (byCat[goods.get(x).category] ||= []).push(x);
      out.innerHTML = `<p>${ids.map(glink).join(", ")} share <b>${common.length}</b> upstream goods.</p>` +
        G.meta.categories.filter(c => byCat[c]).map(c => `<h3>${c}</h3><div>${byCat[c].sort((x, y) => gname(x).localeCompare(gname(y))).map(x => `${glink(x)}`).join(" · ")}</div>`).join("");
    } else if ((type === "raw" || type === "upstream" || type === "downstream") && a) {
      const res = type === "downstream" ? downstream(a, skip) : upstream(a, skip);
      res.delete(a);
      let list = [...res.entries()];
      if (type === "raw") list = list.filter(([x]) => goods.get(x).category === "raw");
      list.sort((x, y) => x[1] - y[1] || gname(x[0]).localeCompare(gname(y[0])));
      const finalsHit = type === "downstream" ? list.filter(([x]) => finalProducts.has(x)) : [];
      out.innerHTML = `<p>${list.length} ${type === "raw" ? "raw materials" : "goods"} ${type === "downstream" ? "downstream of" : "upstream of"} ${glink(a)}.</p>
        ${type === "downstream" ? `<p>Final products reached: ${finalsHit.map(([x]) => glink(x)).join(", ") || "none"}</p>` : ""}
        <table><tr><th>Good</th><th>Category</th><th>Steps away</th></tr>${list.map(([x, d]) => `<tr><td>${glink(x)}</td><td>${catPill(goods.get(x))}</td><td>${d}</td></tr>`).join("")}</table>`;
    } else {
      out.innerHTML = `<p class="muted">Fill in the form and press Run.</p>`;
    }
  }

  // ------------------------------------------------------------------ hubs
  function viewHubs() {
    setNav("hubs");
    const rows = G.goods.map(g => ({ g, finals: (finalsUsing.get(g.id) || []).length, uses: usedIn.get(g.id).length }))
      .filter(r => r.uses > 0).sort((a, b) => b.finals - a.finals || b.uses - a.uses).slice(0, 80);
    const maxUses = Math.max(...rows.map(r => r.uses));
    app.innerHTML = `<h1>Hubs</h1><p class="lede">The goods that hold the web together: how many of the ${finals.length} products depend on each,
      and how many recipes use it directly.</p>
      <table><tr><th>Good</th><th>Category</th><th>Products that need it</th><th>Recipes using it</th></tr>
      ${rows.map(r => `<tr><td>${glink(r.g.id)}</td><td>${catPill(r.g)}</td><td>${r.finals} / ${finals.length}</td>
        <td><span class="bar" style="width:${Math.round(120 * r.uses / maxUses)}px"></span> ${r.uses}</td></tr>`).join("")}</table>`;
  }

  // ------------------------------------------------------------------ quality
  function viewQuality() {
    setNav("quality");
    const unexpanded = G.goods.filter(g => g.expansion === "unexpanded");
    const low = G.recipes.filter(r => r.confidence === "low");
    const evRatio = r => { const n = r.inputs.length + r.outputs.length; return n ? Object.keys(r.evidence || {}).length / n : 0; };
    const weak = G.recipes.filter(r => evRatio(r) < 0.34).sort((a, b) => evRatio(a) - evRatio(b));
    const ev = G.evidence_meta || {};
    const unfetched = Object.entries(ev.sources || {}).filter(([, v]) => v !== "fetched");
    const orphans = G.goods.filter(g => !producedBy.get(g.id).length && !usedIn.get(g.id).length);
    app.innerHTML = `<h1>Data quality</h1>
      <p class="lede">What is thin, uncertain or not yet traced — the to-do list for the next round of data work.</p>
      <div class="stats">
        <div class="stat"><b>${unexpanded.length}</b>unexpanded goods</div>
        <div class="stat"><b>${low.length}</b>low-confidence recipes</div>
        <div class="stat"><b>${weak.length}</b>recipes with weak source match</div>
        <div class="stat"><b>${G.cycles.length}</b>loops</div>
      </div>
      ${ev.checked_at ? `<p class="small muted">Sources last checked ${esc(ev.checked_at)}: ${ev.edges_mentioned} of ${ev.edges_total} recipe links are mentioned in a cited source. ${esc(ev.method || "")}</p>` : `<p class="small muted">Sources have not been checked yet (run scripts/verify_sources.py).</p>`}
      <h2>Unexpanded goods (not traced further yet)</h2>
      ${unexpanded.length ? `<ul class="list">${unexpanded.map(g => `<li>${glink(g.id)} ${catPill(g)} — used in ${usedIn.get(g.id).length} recipe(s)</li>`).join("")}</ul>` : `<p class="empty">None — every non-raw good has at least one recipe.</p>`}
      <h2>Depth to raw materials and elements</h2>
      <p class="small muted">Recipe levels until every material input is a raw material or a pure element — deepest branch, shallowest alternative recipe; loops are skipped.
        ${G.goods.filter(g => g.bedrock_depth == null).length ? `<b>${G.goods.filter(g => g.bedrock_depth == null).length} goods never get there.</b>` : "Every good gets there."}</p>
      <table><tr><th>Product</th><th>Levels</th></tr>${[...finals].sort((a, b) => (b.bedrock_depth ?? 99) - (a.bedrock_depth ?? 99)).map(g =>
        `<tr><td>${glink(g.id)}</td><td>${g.bedrock_depth ?? "never"}</td></tr>`).join("")}</table>
      <p class="small muted">${G.goods.filter(g => g.element).length} goods are pure elements: ${G.goods.filter(g => g.element).sort((a, b) => a.element.localeCompare(b.element)).map(g => `${glink(g.id)} (${esc(g.element)})`).join(", ")}.</p>
      <h2>Low-confidence recipes</h2>
      <ul class="list">${low.map(r => `<li><a href="#/recipe/${r.id}">${esc(r.name)}</a>${r.notes ? ` <span class="small muted">— ${esc(r.notes)}</span>` : ""}</li>`).join("") || '<li class="empty">None</li>'}</ul>
      <h2>Weakest source match</h2>
      <p class="small muted">Recipes where fewer than a third of inputs/outputs are mentioned in the cited sources. Not necessarily wrong — but the first place to check.</p>
      <table><tr><th>Recipe</th><th>Links found in source</th><th>Confidence</th></tr>${weak.map(r => `<tr><td><a href="#/recipe/${r.id}">${esc(r.name)}</a></td>
        <td>${Object.keys(r.evidence || {}).length} / ${r.inputs.length + r.outputs.length}</td><td>${confPill(r.confidence)}</td></tr>`).join("")}</table>
      <h2>Loops</h2>
      <p class="small muted">Sets of goods that (directly or indirectly) need each other — e.g. steel tools for steel, seed for wheat.</p>
      ${G.cycles.map(c => `<div class="panel small">${c.length} goods: ${c.slice(0, 60).map(glink).join(", ")}${c.length > 60 ? " …" : ""}</div>`).join("")}
      ${orphans.length ? `<h2>Orphans</h2><ul class="list">${orphans.map(g => `<li>${glink(g.id)}</li>`).join("")}</ul>` : ""}
      ${unfetched.length ? `<h2>Sources that could not be fetched</h2><ul class="list">${unfetched.map(([k, v]) => `<li><code>${esc(k)}</code> — ${esc(v)}</li>`).join("")}</ul>` : ""}`;
  }

  function viewAbout() {
    setNav("about");
    app.innerHTML = `<h1>About this data</h1>
      <div class="panel">
      <p><b>Model.</b> Goods are connected only through <b>recipes</b> — black-box processes with a list of inputs and a list of outputs.
        A good can have several alternative recipes (cane vs beet sugar), and a recipe can have several outputs
        (<span class="role">primary</span>, <span class="role">co-product</span>, <span class="role">byproduct</span>, <span class="role">waste</span>).
        Inputs have roles too: <span class="role">material</span>, <span class="role">energy</span>, <span class="role">consumable</span>, <span class="role">packaging</span>.
        Loops are allowed.</p>
      <p><b>Categories.</b> <span class="pill cat-raw">raw</span> taken from nature ·
        <span class="pill cat-commodity">commodity</span> standardised, widely traded ·
        <span class="pill cat-intermediate">intermediate</span> ·
        <span class="pill cat-component">component</span> · <span class="pill cat-product">product</span>.</p>
      <p><b>Stopping rule.</b> Product-specific parts are traced to commodities; commodities are traced one or two steps
        to raw materials. Goods with no recipe yet are shown as <span class="pill unexpanded">unexpanded</span>.</p>
      <p><b>Sources and confidence.</b> Each recipe cites sources (mostly Wikipedia articles and USGS Mineral Commodity Summaries 2025)
        and carries an author confidence (high / medium / low). A script fetched every cited article and marks each
        input/output that the source text mentions with <span class="ev">✓ in source</span>. That is evidence, not proof:
        the graph was written from general knowledge and then checked against these sources.</p>
      <p><b>Built</b> ${esc(G.meta.built_at)} · schema v${G.meta.schema_version}. Data lives in <code>data/</code> as YAML;
        <code>scripts/build.py</code> validates it and writes <code>site/data/graph.json</code>.</p>
      </div>`;
  }

  // ------------------------------------------------------------------ router
  function route() {
    const { parts, params } = parseHash();
    const [head, arg] = parts;
    window.scrollTo(0, 0);
    if (!head) viewHome();
    else if (head === "good") viewGood(arg);
    else if (head === "recipe") viewRecipe(arg);
    else if (head === "web") viewWeb(params);
    else if (head === "flow") viewFlow(arg, params);
    else if (head === "search") viewSearch(params);
    else if (head === "query") viewQuery(params);
    else if (head === "hubs") viewHubs();
    else if (head === "quality") viewQuality();
    else if (head === "about") viewAbout();
    else viewHome();
  }
  window.addEventListener("hashchange", route);
  route();
})();
