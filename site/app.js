/* What Things Are Made Of — the simple explorer.
 * Reads window.GRAPH (data/graph.js, built by scripts/build.py; see docs/DATA_MODEL.md).
 * Three screens: #/ (products), #/web (the web of everything), #/item/<id> (inputs → process → outputs).
 * Hash routing keeps it working when opened straight from disk.
 */
(function () {
  "use strict";
  const G = window.GRAPH;
  const app = document.getElementById("app");
  if (!G) { app.innerHTML = "<p>Missing data/graph.js — run <code>python3 scripts/build.py</code>.</p>"; return; }

  // ------------------------------------------------------------ indexes
  const goods = new Map(G.goods.map(g => [g.id, g]));
  const sources = new Map(G.sources.map(s => [s.id, s]));
  const producedBy = new Map(), usedIn = new Map();
  for (const g of G.goods) { producedBy.set(g.id, []); usedIn.set(g.id, []); }
  for (const r of G.recipes) {
    for (const o of r.outputs) producedBy.get(o.good).push(r);
    for (const i of r.inputs) usedIn.get(i.good).push(r);
  }
  const finals = G.goods.filter(g => g.final);
  const isPrimary = (r, id) => r.outputs.some(o => o.good === id && o.role === "primary");
  const makers = id => producedBy.get(id).filter(r => isPrimary(r, id));
  // Everyday basics that almost everything needs; hidden by default so the web stays readable.
  const BASICS = new Set(["electricity", "process-heat", "water", "diesel", "natural-gas", "sunlight", "air", "carbon-dioxide"]);

  // ------------------------------------------------------------ words, colours, icons
  const KIND = {
    product: { label: "Finished product", color: "var(--product)", hex: "#e11d48", icon: "⭐" },
    component: { label: "Part", color: "var(--component)", hex: "#ea580c", icon: "⚙️" },
    intermediate: { label: "In-between step", color: "var(--intermediate)", hex: "#7c3aed", icon: "🧪" },
    commodity: { label: "Basic material", color: "var(--commodity)", hex: "#15803d", icon: "📦" },
    element: { label: "Pure element", color: "var(--element)", hex: "#0f766e", icon: "⚛️" },
    raw: { label: "From nature", color: "var(--raw)", hex: "#b45309", icon: "⛏️" },
  };
  const kindOf = g => g.element ? "element" : g.category;
  const ICONS = {
    "bread-loaf": "🍞", "canned-beer": "🍺", "milk-chocolate-bar": "🍫", "coffee-maker": "☕", "led-bulb": "💡",
    "li-ion-cell": "🔋", "pencil": "✏️", "bicycle": "🚲", "cotton-tshirt": "👕", "soap-bar": "🧼",
    "bag-of-coffee": "🫘", "cheddar-cheese": "🧀", "bottle-of-cola": "🥤", "solar-panel": "🔆", "usb-c-charger": "🔌",
    "e-bike": "🛵", "running-shoe": "👟", "toothpaste": "🪥", "ceramic-mug": "🍵", "diaper": "👶",
    water: "💧", air: "🌬️", electricity: "⚡", sunlight: "☀️", "crude-oil": "🛢️", "raw-natural-gas": "🔥",
    "natural-gas": "🔥", "process-heat": "🔥", coal: "🪨", wind: "💨", wheat: "🌾", corn: "🌽", barley: "🌾",
    sugarcane: "🎋", "sugar-beet": "🫚", "cocoa-beans": "🫘", "coffee-cherries": "🍒", "raw-milk": "🥛",
    "cotton-seed-cotton": "☁️", "standing-timber": "🌲", "oil-palm-fruit": "🌴", coconuts: "🥥", "citrus-fruit": "🍊",
    soybeans: "🫛", hops: "🌿", mint: "🌿", cattle: "🐄", "natural-rubber": "🌳", "silica-sand": "🏖️", "rock-salt": "🧂",
    salt: "🧂", sugar: "🍬", glass: "🫙", "soda-lime-glass": "🫙", steel: "🔩", "steel-scrap": "♻️", "aluminium-scrap": "♻️",
    "recovered-paper": "♻️", paper: "📄", "corrugated-box": "📦", "iron-ore": "⛰️", bauxite: "⛰️",
  };
  const iconOf = g => ICONS[g.id] || KIND[kindOf(g)].icon;
  const ROLE_IN = { material: "Ingredients & materials", energy: "Energy", consumable: "Used up along the way", packaging: "Packaging" };
  const ROLE_OUT = { primary: "Makes", "co-product": "Also makes", byproduct: "Leftovers", waste: "Waste" };
  const SURE = { high: "Well documented", medium: "Fairly sure", low: "Rough sketch" };

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const name = id => goods.get(id)?.name || id;
  const href = id => "#/item/" + encodeURIComponent(id);
  const dot = g => `<span class="dot" style="background:color-mix(in srgb, ${KIND[kindOf(g)].color} 16%, transparent)">${iconOf(g)}</span>`;
  const chip = (id, me) => { const g = goods.get(id);
    return `<a class="chip${me ? " me" : ""}" href="${href(id)}" title="${esc(KIND[kindOf(g)].label)}">${dot(g)}${esc(g.name)}</a>`; };
  const tag = g => { const k = KIND[kindOf(g)];
    return `<span class="tag" style="color:${k.color};background:color-mix(in srgb, ${k.color} 12%, transparent)">${k.label}${g.element ? ` · <span class="sym">${esc(g.element)}</span>` : ""}</span>`; };
  const shortDesc = (g, n = 90) => g.description.length > n ? g.description.slice(0, n).replace(/\s+\S*$/, "") + "…" : g.description;

  // ------------------------------------------------------------ graph helpers
  // Upstream goods with their distance, following the main recipe(s) of each good; basics skipped.
  // Goods that are only a by-product or scrap (no main recipe) are not traced further.
  function upstream(id, skip = BASICS) {
    const depth = new Map([[id, 0]]), q = [id];
    while (q.length) {
      const cur = q.shift();
      for (const r of makers(cur)) for (const i of r.inputs) {
        if (skip.has(i.good) || depth.has(i.good)) continue;
        depth.set(i.good, depth.get(cur) + 1); q.push(i.good);
      }
    }
    return depth;
  }
  const upCount = new Map(finals.map(f => [f.id, upstream(f.id, new Set()).size - 1]));
  // Distance of every good from the nearest finished product (for the web's detail levels).
  const fromProduct = new Map();
  for (const f of finals) for (const [id, d] of upstream(f.id)) if (!fromProduct.has(id) || fromProduct.get(id) > d) fromProduct.set(id, d);
  const directInputs = id => [...new Set(makers(id).flatMap(r => r.inputs.map(i => i.good)))];
  const usedToMake = id => [...new Set(usedIn.get(id).flatMap(r => r.outputs.filter(o => o.role === "primary").map(o => o.good)))];

  // ------------------------------------------------------------ search box with suggestions
  const searchIndex = G.goods.map(g => ({ id: g.id, keys: [g.name, ...(g.aliases || [])].map(s => s.toLowerCase()) }));
  function findGoods(q, n = 8) {
    q = q.trim().toLowerCase(); if (!q) return [];
    const scored = [];
    for (const e of searchIndex) {
      let best = 99;
      for (const k of e.keys) {
        if (k === q) best = Math.min(best, 0);
        else if (k.startsWith(q)) best = Math.min(best, 1);
        else if (k.split(/[\s\-(]+/).some(w => w.startsWith(q))) best = Math.min(best, 2);
        else if (k.includes(q)) best = Math.min(best, 3);
      }
      if (best < 99) scored.push([best + (goods.get(e.id).final ? -0.5 : 0), e.id]);
    }
    return scored.sort((a, b) => a[0] - b[0] || name(a[1]).length - name(b[1]).length).slice(0, n).map(x => x[1]);
  }
  function mountSearch(el, placeholder, big) {
    el.classList.toggle("big", !!big);
    el.innerHTML = `<input type="search" placeholder="${esc(placeholder)}" aria-label="Search" autocomplete="off"><ul class="suggest" role="listbox"></ul>`;
    const input = el.querySelector("input"), list = el.querySelector("ul");
    let items = [], sel = 0;
    const draw = () => {
      list.innerHTML = items.map((id, i) => { const g = goods.get(id);
        return `<li data-id="${esc(id)}" class="${i === sel ? "on" : ""}">${iconOf(g)} ${esc(g.name)}<span class="kind">${KIND[kindOf(g)].label}</span></li>`; }).join("")
        || (input.value.trim() ? `<li class="muted">Nothing found</li>` : "");
      list.classList.toggle("open", !!input.value.trim());
    };
    const go = id => { if (!id) return; input.value = ""; list.classList.remove("open"); location.hash = href(id); };
    input.addEventListener("input", () => { items = findGoods(input.value); sel = 0; draw(); });
    input.addEventListener("keydown", e => {
      if (e.key === "ArrowDown") { sel = Math.min(items.length - 1, sel + 1); draw(); e.preventDefault(); }
      else if (e.key === "ArrowUp") { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); }
      else if (e.key === "Enter") { go(items[sel]); e.preventDefault(); }
      else if (e.key === "Escape") { list.classList.remove("open"); }
    });
    list.addEventListener("mousedown", e => { const li = e.target.closest("li[data-id]"); if (li) { e.preventDefault(); go(li.dataset.id); } });
    input.addEventListener("blur", () => setTimeout(() => list.classList.remove("open"), 100));
    return input;
  }
  mountSearch(document.getElementById("top-search"), "Search anything — steel, sugar, glass…");

  function setNav(n) {
    document.querySelectorAll(".tabs a").forEach(a => a.classList.toggle("on", a.dataset.nav === n));
    document.body.classList.toggle("web-mode", n === "web" || n === "3d");
    app.classList.toggle("full", n === "web" || n === "3d");
  }

  // ------------------------------------------------------------ home
  const GROUPS = [
    ["Food & drink", ["bread-loaf", "canned-beer", "milk-chocolate-bar", "bag-of-coffee", "cheddar-cheese", "bottle-of-cola"]],
    ["Technology", ["coffee-maker", "led-bulb", "li-ion-cell", "solar-panel", "usb-c-charger", "e-bike"]],
    ["Everyday things", ["pencil", "bicycle", "cotton-tshirt", "soap-bar", "running-shoe", "toothpaste", "ceramic-mug", "diaper"]],
  ];
  function viewHome() {
    setNav("home");
    const grouped = new Set(GROUPS.flatMap(g => g[1]));
    const groups = [...GROUPS.map(([t, ids]) => [t, ids.filter(id => goods.has(id))]),
      ["More", finals.map(f => f.id).filter(id => !grouped.has(id))]].filter(g => g[1].length);
    app.innerHTML = `
      <section class="hero">
        <h1>What are things made of?</h1>
        <p>Pick an everyday product and follow it back, step by step, to the farms, mines and wells it comes from.</p>
        <div class="search" id="hero-search"></div>
        <div class="chips-line">${G.goods.length} things and ${G.recipes.length} ways of making them, all connected.</div>
      </section>
      ${groups.map(([title, ids]) => `<div class="group-title">${esc(title)}</div>
        <div class="grid">${ids.map(id => { const g = goods.get(id);
          return `<a class="pcard" href="${href(id)}"><span class="emo">${iconOf(g)}</span><b>${esc(g.name)}</b>
            <span>Made from ${directInputs(id).filter(x => !BASICS.has(x)).slice(0, 3).map(name).map(esc).join(", ").toLowerCase()}…</span>
            <span>${upCount.get(id)} things go into it</span></a>`; }).join("")}</div>`).join("")}
      <a class="cta" href="#/web"><span class="emo">🕸️</span><span><b>See the whole web</b>
        <span class="muted">Every product and material on one map — see what they share.</span></span></a>`;
    mountSearch(document.getElementById("hero-search"), "Search a product or material…", true).focus();
  }

  // ------------------------------------------------------------ item page: inputs → process → outputs
  function trail(id) {
    let t = [];
    try { t = JSON.parse(sessionStorage.getItem("trail") || "[]"); } catch (e) { /* ignore */ }
    const at = t.indexOf(id);
    t = at >= 0 ? t.slice(0, at + 1) : [...t, id].slice(-6);
    try { sessionStorage.setItem("trail", JSON.stringify(t)); } catch (e) { /* ignore */ }
    return t;
  }
  function sourceList(r) {
    const items = r.sources.map(sid => { const s = sources.get(sid); return s ? `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a> <span>(${esc(s.publisher)})</span></li>` : ""; }).join("");
    return items ? `<details class="src"><summary>Sources</summary><ul>${items}</ul></details>` : "";
  }
  function ipoBlock(r, me) {
    const groupIn = Object.keys(ROLE_IN).map(role => [role, r.inputs.filter(i => i.role === role)]).filter(x => x[1].length);
    const groupOut = Object.keys(ROLE_OUT).map(role => [role, r.outputs.filter(o => o.role === role)]).filter(x => x[1].length);
    return `<div class="ipo">
      <div class="box"><h3>In</h3>${groupIn.map(([role, xs]) => `<h4>${ROLE_IN[role]}</h4>${xs.map(i => chip(i.good)).join("")}`).join("")}</div>
      <div class="arrow">→</div>
      <div class="box process"><h3>Process</h3><div class="pname">${esc(r.name)}</div>
        ${r.notes ? `<p>${esc(r.notes)}</p>` : ""}<div class="sure">${SURE[r.confidence] || ""}</div>${sourceList(r)}</div>
      <div class="arrow">→</div>
      <div class="box"><h3>Out</h3>${groupOut.map(([role, xs]) => `<h4>${ROLE_OUT[role]}</h4>${xs.map(o => chip(o.good, o.good === me)).join("")}`).join("")}</div>
    </div>`;
  }
  function viewItem(id) {
    setNav("");
    const g = goods.get(id);
    if (!g) { app.innerHTML = `<h1>Not found</h1><p>No item called <code>${esc(id)}</code>. <a href="#/">Back to products</a></p>`; return; }
    const t = trail(id);
    const ways = makers(id), side = producedBy.get(id).filter(r => !ways.includes(r));
    const uses = usedIn.get(id);
    const ups = upstream(id, new Set()).size - 1, downs = usedToMake(id).length;
    const finalsNeeding = finals.filter(f => f.id !== id && upstream(f.id, new Set()).has(id));
    let how;
    if (g.category === "raw") how = `<div class="box nature"><div class="emo">🌍</div><p><b>Comes straight from nature.</b><br>
        <span class="muted">Mined, pumped, grown or collected — this is where the chain starts.</span></p></div>`;
    else if (ways.length) how = `${ways.length > 1 ? `<p class="muted small">There are ${ways.length} ways to make this. Pick one:</p>
        <div class="ways">${ways.map((r, i) => `<button data-way="${i}" class="${i ? "" : "on"}">${esc(r.name)}</button>`).join("")}</div>` : ""}
        <div id="way">${ipoBlock(ways[0], id)}</div>`;
    else if (side.length) how = `<p class="muted">This isn't made on purpose — it comes out of another process:</p>${side.map(r => ipoBlock(r, id)).join("<br>")}`;
    else how = `<p class="muted">We haven't traced how this is made yet.</p>`;

    const useCards = uses.map(r => {
      const out = r.outputs.find(o => o.role === "primary").good, og = goods.get(out);
      return `<a class="use" href="${href(out)}"><span class="emo">${iconOf(og)}</span><span><span class="to">${esc(og.name)}</span><br>
        <span class="via">via ${esc(r.name.charAt(0).toLowerCase() + r.name.slice(1))}</span></span></a>`; });
    app.innerHTML = `
      <div class="crumbs"><a href="#/">Products</a>${t.slice(0, -1).map(x => ` › <a href="${href(x)}">${esc(name(x))}</a>`).join("")} › ${esc(g.name)}</div>
      <div class="head"><div class="emo">${iconOf(g)}</div><div>
        <h1>${esc(g.name)}</h1>${tag(g)}
        <p>${esc(g.description)}</p>
        <div class="facts">
          <a class="fact" href="#/3d/${encodeURIComponent(id)}">🧊 View in 3D</a>
          <a class="fact" href="#/web?focus=${encodeURIComponent(id)}">🕸️ Show on the web</a>
          ${g.category !== "raw" ? `<div class="fact"><b>${ups}</b> things go into it</div>` : ""}
          ${g.bedrock_depth ? `<div class="fact"><b>${g.bedrock_depth}</b> steps from the ground</div>` : ""}
          ${downs ? `<div class="fact">Used to make <b>${downs}</b> things</div>` : ""}
          ${!g.final && finalsNeeding.length ? `<div class="fact">Needed for <b>${finalsNeeding.length}</b> of ${finals.length} products</div>` : ""}
        </div></div></div>
      <h2>How it's made</h2>
      ${how}
      ${uses.length ? `<h2>What it's used for</h2>
        <div class="uses" id="uses">${useCards.slice(0, 9).join("")}</div>
        ${useCards.length > 9 ? `<button class="more-btn" id="more">Show all ${useCards.length}</button>` : ""}` : ""}
      ${g.category !== "raw" && ups ? `<div class="row-between"><h2>Its supply chain</h2>
        <div class="seg" id="depth">${[["1", "1 step"], ["2", "2 steps"], ["3", "3 steps"], ["all", "Everything"]].map(([v, l]) =>
          `<button data-d="${v}" class="${v === "2" ? "on" : ""}">${l}</button>`).join("")}</div></div>
        <p class="muted small">Raw materials on the left, ${esc(g.name.toLowerCase())} on the right. Click anything to open it.
          Everyday basics like power and water are left out.</p>
        <div class="chain" id="chain"></div>` : ""}`;
    app.querySelectorAll(".ways button").forEach(b => b.addEventListener("click", () => {
      app.querySelectorAll(".ways button").forEach(x => x.classList.toggle("on", x === b));
      document.getElementById("way").innerHTML = ipoBlock(ways[+b.dataset.way], id);
    }));
    document.getElementById("more")?.addEventListener("click", e => { document.getElementById("uses").innerHTML = useCards.join(""); e.target.remove(); });
    if (document.getElementById("chain")) {
      const draw = d => drawChain(id, d === "all" ? Infinity : +d);
      document.querySelectorAll("#depth button").forEach(b => b.addEventListener("click", () => {
        document.querySelectorAll("#depth button").forEach(x => x.classList.toggle("on", x === b)); draw(b.dataset.d); }));
      draw("2");
    }
  }

  // Left-to-right supply chain picture: one column per step back from the item.
  function nodeStyle(dark) {
    const ink = dark ? "#eceef2" : "#14161a";
    return [
      { selector: "node", style: { shape: "round-rectangle", "background-color": e => e.data("hex"), "background-opacity": 0.14,
        "border-width": 1.5, "border-color": e => e.data("hex"), label: "data(label)", color: ink, "font-size": 12,
        "text-valign": "center", "text-halign": "center", width: "data(w)", height: 30, "text-wrap": "ellipsis", "text-max-width": "data(w)" } },
      { selector: "node.me", style: { "background-opacity": 1, color: "#fff", "font-weight": "bold", "font-size": 13 } },
      { selector: "edge", style: { width: 1.2, "line-color": dark ? "#3a404b" : "#cdd2da", "curve-style": "unbundled-bezier",
        "control-point-distances": [0], "target-arrow-shape": "triangle", "target-arrow-color": dark ? "#3a404b" : "#cdd2da", "arrow-scale": 0.7 } },
      { selector: ".dim", style: { opacity: 0.15 } },
      { selector: "edge.lit", style: { "line-color": "#2563eb", "target-arrow-color": "#2563eb", width: 2 } },
    ];
  }
  const dark = () => matchMedia("(prefers-color-scheme: dark)").matches;
  function drawChain(id, lim) {
    const up = new Map([...upstream(id)].filter(([, d]) => d <= lim));
    const maxD = Math.max(...up.values());
    const cols = [];
    for (const [n, d] of up) (cols[maxD - d] ||= []).push(n);
    const els = [];
    cols.forEach((col, ci) => {
      col.sort((a, b) => kindOf(goods.get(a)).localeCompare(kindOf(goods.get(b))) || name(a).localeCompare(name(b)));
      col.forEach((n, ri) => { const g = goods.get(n);
        els.push({ data: { id: n, label: `${iconOf(g)} ${g.name}`, hex: KIND[kindOf(g)].hex, w: Math.min(200, 40 + g.name.length * 7) },
          classes: n === id ? "me" : "", position: { x: ci * 250, y: (ri - (col.length - 1) / 2) * 44 } }); });
    });
    const seen = new Set();
    for (const [t, d] of up) for (const r of makers(t)) for (const i of r.inputs) {
      if (up.get(i.good) !== d + 1 || seen.has(i.good + ">" + t)) continue;
      seen.add(i.good + ">" + t); els.push({ data: { id: i.good + ">" + t, source: i.good, target: t } });
    }
    const cy = cytoscape({ container: document.getElementById("chain"), elements: els, style: nodeStyle(dark()),
      layout: { name: "preset", padding: 30 }, wheelSensitivity: 0.25, minZoom: 0.15, maxZoom: 2.5 });
    cy.on("tap", "node", e => { if (e.target.id() !== id) location.hash = href(e.target.id()); });
    cy.on("mouseover", "node", e => { const n = e.target, keep = n.predecessors().union(n.successors()).union(n);
      cy.elements().not(keep).addClass("dim"); keep.edges().addClass("lit"); });
    cy.on("mouseout", "node", () => cy.elements().removeClass("dim lit"));
  }

  // ------------------------------------------------------------ the web of everything
  function viewWeb(params) {
    setNav("web");
    const focusId = params.get("focus");
    let level = params.get("level") || "1";
    // A focused item that would be hidden at this detail level bumps the level up.
    if (focusId && goods.has(focusId) && level !== "all" && !(fromProduct.get(focusId) <= +level))
      level = fromProduct.get(focusId) <= 2 ? "2" : "all";
    const showBasics = params.get("basics") === "1";
    app.innerHTML = `<div class="web"><div id="cy"></div><div class="busy" id="busy">Arranging the web…</div>
      <div class="panel controls">
        <h1>The web of everything</h1>
        <p>Big dots are products. Lines show what goes into what. Click a dot to learn about it; scroll to zoom.</p>
        <div class="small muted">How much detail</div>
        <div class="seg" id="level">${[["1", "Products"], ["2", "More"], ["all", "Everything"]].map(([v, l]) =>
          `<button data-l="${v}" class="${v === level ? "on" : ""}">${l}</button>`).join("")}</div>
        <label><input type="checkbox" id="basics" ${showBasics ? "checked" : ""}> Show basics (power, water, air…)</label>
        <div class="legend">${Object.values(KIND).map(k => `<span><i style="background:${k.hex}"></i>${k.label}</span>`).join("")}</div>
      </div>
      <div class="panel details" id="details"></div></div>`;
    const set = (k, v) => { params.set(k, v); location.hash = "#/web?" + params.toString(); };
    document.querySelectorAll("#level button").forEach(b => b.addEventListener("click", () => set("level", b.dataset.l)));
    document.getElementById("basics").addEventListener("change", e => set("basics", e.target.checked ? "1" : "0"));

    const lim = level === "all" ? Infinity : +level;
    const show = g => g.id === focusId || (showBasics || !BASICS.has(g.id)) &&
      (level === "all" || (fromProduct.has(g.id) && fromProduct.get(g.id) <= lim));
    const degree = new Map();
    for (const r of G.recipes) for (const e of [...r.inputs, ...r.outputs]) degree.set(e.good, (degree.get(e.good) || 0) + 1);
    const els = [];
    for (const g of G.goods) if (show(g)) els.push({ data: { id: g.id, label: g.final ? `${iconOf(g)} ${g.name}` : g.name,
      hex: KIND[kindOf(g)].hex, size: g.final ? 46 : 10 + Math.min(22, Math.sqrt(degree.get(g.id) || 1) * 3.2) }, classes: g.final ? "final" : "" });
    const vis = new Set(els.map(e => e.data.id)), seen = new Set();
    for (const r of G.recipes) for (const o of r.outputs) {
      if (!vis.has(o.good) || o.role === "waste") continue;
      for (const i of r.inputs) {
        const k = i.good + ">" + o.good;
        if (!vis.has(i.good) || i.good === o.good || seen.has(k)) continue;
        seen.add(k); els.push({ data: { id: k, source: i.good, target: o.good } });
      }
    }
    const d = dark(), ink = d ? "#eceef2" : "#14161a";
    const style = [
      { selector: "node", style: { "background-color": "data(hex)", width: "data(size)", height: "data(size)", label: "data(label)",
        "font-size": 13, color: ink, "text-valign": "bottom", "text-margin-y": 3, "min-zoomed-font-size": 9,
        "text-background-color": d ? "#0f1115" : "#f6f7f9", "text-background-opacity": 0.7, "text-background-padding": 1 } },
      { selector: "node.final", style: { "font-size": 24, "font-weight": "bold", "min-zoomed-font-size": 4, "border-width": 4,
        "border-color": d ? "#0f1115" : "#fff" } },
      { selector: "edge", style: { width: 1, "line-color": d ? "#3a4250" : "#c3c9d3", "curve-style": "haystack", opacity: 0.9 } },
      { selector: ".dim", style: { opacity: 0.12, "text-opacity": 0 } },
      { selector: "node.sel", style: { "border-width": 4, "border-color": "#2563eb" } },
      { selector: "edge.in", style: { "line-color": "#2563eb", width: 2, opacity: 1 } },
      { selector: "edge.out", style: { "line-color": "#e11d48", width: 2, opacity: 1 } },
    ];
    const details = document.getElementById("details");
    // Let the "Arranging…" message paint before the (slow) layout runs.
    setTimeout(() => {
      // Seeded randomness so the web looks the same on every visit.
      const realRandom = Math.random; let seed = 42;
      Math.random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
      let cy;
      try { cy = cytoscape({ container: document.getElementById("cy"), elements: els, style, wheelSensitivity: 0.25, minZoom: 0.05,
        layout: { name: "cose", animate: false, randomize: true, nodeRepulsion: n => n.hasClass("final") ? 400000 : 60000,
          idealEdgeLength: 110, edgeElasticity: 60, gravity: 0.08, numIter: 1500, componentSpacing: 120, nodeDimensionsIncludeLabels: false } }); }
      finally { Math.random = realRandom; }
      document.getElementById("busy").remove();
      // Keep the picture clear of the floating controls panel on wide screens.
      const wide = innerWidth > 900;
      cy.fit(undefined, 30);
      if (wide) { cy.zoom({ level: cy.zoom() * 0.92, renderedPosition: { x: cy.width(), y: cy.height() / 2 } }); }
      const focus = focusId;
      const select = n => {
        cy.elements().removeClass("dim sel in out");
        const hood = n.closedNeighborhood();
        cy.elements().not(hood).addClass("dim");
        n.addClass("sel"); n.incomers("edge").addClass("in"); n.outgoers("edge").addClass("out");
        const g = goods.get(n.id()), ins = directInputs(g.id), outs = usedToMake(g.id);
        details.innerHTML = `<button class="x" aria-label="Close">×</button><div class="emo">${iconOf(g)}</div>
          <h2>${esc(g.name)}</h2>${tag(g)}<p class="muted small">${esc(shortDesc(g, 200))}</p>
          ${g.category === "raw" ? `<h4>Comes from</h4><p class="small">Nature — mined, pumped, grown or collected.</p>` :
            `<h4><span style="color:#2563eb">●</span> Made from</h4>${ins.slice(0, 12).map(x => chip(x)).join("") || '<span class="muted small">—</span>'}${ins.length > 12 ? `<span class="muted small">+${ins.length - 12} more</span>` : ""}`}
          <h4><span style="color:#e11d48">●</span> Used to make</h4>${outs.slice(0, 12).map(x => chip(x)).join("") || '<span class="muted small">Nothing else — it is a finished product.</span>'}${outs.length > 12 ? `<span class="muted small">+${outs.length - 12} more</span>` : ""}
          <br><a class="btn" href="${href(g.id)}">See how it's made →</a>`;
        details.classList.add("open");
        details.querySelector(".x").addEventListener("click", clear);
      };
      const clear = () => { cy.elements().removeClass("dim sel in out"); details.classList.remove("open"); };
      cy.on("tap", "node", e => select(e.target));
      cy.on("dbltap", "node", e => { location.hash = href(e.target.id()); });
      cy.on("tap", e => { if (e.target === cy) clear(); });
      if (focus && cy.getElementById(focus).length) { const n = cy.getElementById(focus); select(n); cy.animate({ center: { eles: n }, zoom: 1.2 }, { duration: 400 }); }
    }, 30);
  }

  // ------------------------------------------------------------ 3D exploded view
  let scene3d = null;
  const materialsOf = id => [...new Set(makers(id).flatMap(r => r.inputs.filter(i => i.role === "material").map(i => i.good)))];
  const packagingOf = id => [...new Set(makers(id).flatMap(r => r.inputs.filter(i => i.role === "packaging").map(i => i.good)))];
  function view3D(id) {
    setNav("3d");
    if (!id || !goods.has(id)) id = "coffee-maker";
    const g = goods.get(id);
    if (!window.THREE || !window.View3D) { app.innerHTML = `<p style="padding:2rem">3D needs vendor/three.min.js.</p>`; return; }
    const options = [...finals].sort((a, b) => a.name.localeCompare(b.name));
    if (!g.final) options.unshift(g);
    app.innerHTML = `<div class="web"><div class="three-host" id="three"></div>
      <div class="panel controls controls3d">
        <h1>${iconOf(g)} ${esc(g.name)}</h1>
        <select id="pick3d" aria-label="Choose a product">${options.map(o => `<option value="${esc(o.id)}" ${o.id === id ? "selected" : ""}>${esc(o.name)}</option>`).join("")}</select>
        <button class="explode-btn" id="explode">💥 Explode</button>
        <label><input type="checkbox" id="spin" checked> Spin</label>
        <p class="hint">Drag to turn · scroll or pinch to zoom · click a part to see what it's made of.</p>
        <a class="small" href="${href(id)}">How it's made, step by step →</a>
      </div>
      <div class="panel details open details3d" id="details3d"></div></div>`;
    const details = document.getElementById("details3d");
    const bottom = g.category === "raw" || !!g.element;
    const listParts = () => {
      details.innerHTML = `<h4>What's inside</h4>
        <p class="muted small">${bottom ? (g.element ? "A pure element — this is as far down as it goes." : "Straight from nature — this is where the chain starts.")
          : scene3d.custom ? "Explode it to pull the parts apart." : "A simple stand-in shape: explode it to split it into its ingredients."}</p>
        <div>${scene3d.parts.map(p => { const pg = goods.get(p);
          return `<button class="chip" data-part="${esc(p)}">${dot(pg)}${esc(pg.name)}</button>`; }).join("")}</div>`;
      details.querySelectorAll("[data-part]").forEach(b => b.addEventListener("click", () => scene3d.select(b.dataset.part)));
    };
    const showPart = pid => {
      details.classList.toggle("has-part", !!pid);
      if (!pid) { listParts(); return; }
      const pg = goods.get(pid), mats = materialsOf(pid);
      details.innerHTML = `<button class="back" id="back">← All parts</button>
        <div class="emo">${iconOf(pg)}</div><h2>${esc(pg.name)}</h2>${tag(pg)}
        <p class="muted small">${esc(shortDesc(pg, 180))}</p>
        ${pg.category === "raw" ? `<h4>Comes from</h4><p class="small">Nature — mined, pumped, grown or collected.</p>`
          : mats.length ? `<h4>Made from</h4>${mats.map(m => chip(m)).join("")}` : ""}
        ${pg.category !== "raw" && pid !== id ? `<a class="btn" href="#/3d/${encodeURIComponent(pid)}">💥 Explode this part</a>` : ""}
        <div class="small" style="margin-top:.8rem"><a href="${href(pid)}">How it's made →</a></div>`;
      document.getElementById("back").addEventListener("click", () => scene3d.select(null));
    };
    scene3d = View3D.mount(document.getElementById("three"), id, {
      goods, materialsOf, packagingOf, kindHex: x => KIND[kindOf(x)].hex, onSelect: showPart });
    listParts();
    if (bottom) { const b = document.getElementById("explode"); b.disabled = true; b.textContent = g.element ? "⚛️ Pure element" : "🌍 From nature"; }
    let on = false;
    const btn = document.getElementById("explode");
    btn.addEventListener("click", () => { on = !on; scene3d.explode(on); btn.textContent = on ? "🧩 Put back together" : "💥 Explode"; btn.classList.toggle("on", on); });
    document.getElementById("spin").addEventListener("change", e => scene3d.spin(e.target.checked));
    document.getElementById("pick3d").addEventListener("change", e => { location.hash = "#/3d/" + encodeURIComponent(e.target.value); });
  }

  // ------------------------------------------------------------ router
  function route() {
    if (scene3d) { scene3d.destroy(); scene3d = null; }
    const raw = location.hash.replace(/^#\/?/, "");
    const [path, query] = raw.split("?");
    const [head, arg] = path.split("/").map(decodeURIComponent);
    const params = new URLSearchParams(query || "");
    window.scrollTo(0, 0);
    if (head === "item" || head === "good") viewItem(arg);
    else if (head === "web") viewWeb(params);
    else if (head === "3d") view3D(arg);
    else viewHome();
  }
  window.addEventListener("hashchange", route);
  route();
})();
