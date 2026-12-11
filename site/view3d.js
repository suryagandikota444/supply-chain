/* 3D exploded view: turns a model from models.js (or an automatic one) into a three.js scene.
 * window.View3D.mount(host, goodId, api) → { explode(on), spin(on), select(id), destroy() }
 * api: { goods: Map, materialsOf(id) → [good ids], packagingOf(id) → [good ids], kindHex(good),
 *        onSelect(id) }
 */
(function () {
  "use strict";
  const DEG = Math.PI / 180;

  // ---------------------------------------------------------------- colours for goods
  const KEYS = [
    [/steel|iron|fastener|ferrule|nickel|chrome/, "#8d949e"], [/alumin/, "#c9ced6"], [/copper/, "#c4733f"], [/brass|gold/, "#cfa64a"],
    [/silver|tin|zinc|solder/, "#d6d9de"], [/glass|silica|quartz/, "#cfe8ff"], [/water/, "#6fb7f0"], [/air|nitrogen|oxygen|carbon-dioxide|gas/, "#e8f4ff"],
    [/wood|cedar|lumber|timber|pulp|paper|board|box/, "#cf9f68"], [/rubber|tire|tyre|carbon-black/, "#2b2b2b"], [/oil|fat|butter|tallow/, "#e9cf6b"],
    [/sugar|salt|flour|starch|milk|lactose|whey/, "#f4efe4"], [/cocoa|coffee|chocolate|caramel/, "#5a3220"], [/clay|kaolin|feldspar/, "#d8c6ad"],
    [/coal|coke|graphite|pitch/, "#2f2f33"], [/sulfur/, "#f2d33b"], [/chlor|acid|hydroxide|soda|lime/, "#dfe9d8"],
    [/poly|plastic|pet|pvc|nylon|eva|resin|silicone/, "#e9eef5"], [/cotton|fabric|yarn|fiber|fibre/, "#f3f0ea"], [/pcb|pcba|circuit/, "#1f7a3a"],
  ];
  const knownColor = id => { for (const [re, c] of KEYS) if (re.test(id)) return c; return null; };
  function colorFor(id) {
    const k = knownColor(id); if (k) return k;
    let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return `hsl(${h % 360}, 45%, 62%)`;
  }

  // ---------------------------------------------------------------- automatic model
  // Any good: a block made of its ingredients that bursts apart into them.
  function autoModel(id, api) {
    const g = api.goods.get(id);
    if (g.category === "raw" || g.element) {
      return [{ g: id, s: g.element ? "sphere" : "ico", a: g.element ? [0.9, 40, 28] : [1, 1], p: [0, 0, 0], ex: [0, 0, 0],
        c: knownColor(id) || api.kindHex(g), m: g.element ? 0.8 : 0 }];
    }
    const mats = api.materialsOf(id).slice(0, 27), pack = api.packagingOf(id).slice(0, 3);
    if (!mats.length) return [{ g: id, s: "box", a: [1.4, 1.4, 1.4], p: [0, 0, 0], ex: [0, 0, 0], c: api.kindHex(g) }];
    const n = mats.length, side = Math.ceil(Math.cbrt(n)), cell = 0.62;
    const layers = Math.ceil(n / (side * side));
    const parts = mats.map((m, i) => {
      const x = i % side, z = Math.floor(i / side) % side, y = Math.floor(i / (side * side));
      const p = [(x - (side - 1) / 2) * cell, (y - (layers - 1) / 2) * cell, (z - (Math.min(side, Math.ceil(n / side)) - 1) / 2) * cell];
      // Exploded: spread on a ring (few parts) or a sphere (many parts).
      let t;
      if (n <= 8) { const a = (i / n) * Math.PI * 2; t = [Math.cos(a) * 2.1, 0, Math.sin(a) * 2.1]; }
      else { const k = i + 0.5, phi = Math.acos(1 - 2 * k / n), th = Math.PI * (1 + Math.sqrt(5)) * k;
        t = [Math.cos(th) * Math.sin(phi) * 2.6, Math.cos(phi) * 2.0, Math.sin(th) * Math.sin(phi) * 2.6]; }
      return { g: m, s: "box", a: [cell * 0.96, cell * 0.96, cell * 0.96], p, ex: t.map((v, j) => v - p[j]), c: api.kindHex(g), ec: colorFor(m) };
    });
    const span = side * cell + 0.1;
    pack.forEach((pk, i) => parts.push({ g: pk, s: "box", a: [span + 0.1 * (i + 1), layers * cell + 0.1 * (i + 1), span + 0.1 * (i + 1)],
      p: [0, 0, 0], ex: [0, 2.6 + i * 0.6, 0], c: colorFor(pk), o: 0.22 }));
    return parts;
  }

  // ---------------------------------------------------------------- geometry
  function geometry(s, a) {
    const T = THREE;
    switch (s) {
      case "box": return new T.BoxGeometry(a[0], a[1], a[2]);
      case "cyl": return new T.CylinderGeometry(a[0], a[1], a[2], a[3] || 32, 1, !!a[4], a[5] || 0, a[6] ?? Math.PI * 2);
      case "cone": return new T.ConeGeometry(a[0], a[1], a[2] || 32, a[3] || 1, !!a[4]);
      case "sphere": return new T.SphereGeometry(a[0], a[1] || 24, a[2] || 16, a[3] || 0, a[4] ?? Math.PI * 2, a[5] || 0, a[6] ?? Math.PI);
      case "torus": return new T.TorusGeometry(a[0], a[1], a[3] || 12, a[2] || 32, a[4] ?? Math.PI * 2);
      case "capsule": return new T.CapsuleGeometry(a[0], a[1], 6, 12);
      case "ico": return new T.IcosahedronGeometry(a[0], a[1] || 0);
      case "lathe": return new T.LatheGeometry(a.map(([r, y]) => new T.Vector2(r, y)), 48);
      case "tube": {
        const curve = new T.CatmullRomCurve3(a.pts.map(p => new T.Vector3(...p)), !!a.closed);
        return new T.TubeGeometry(curve, 64, a.r, 8, !!a.closed);
      }
      default: return new T.BoxGeometry(0.3, 0.3, 0.3);
    }
  }

  const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  function mount(host, id, api) {
    const T = THREE;
    const dark = matchMedia("(prefers-color-scheme: dark)").matches;
    const spec = (window.MODELS || {})[id] || autoModel(id, api);
    const custom = !!(window.MODELS || {})[id];

    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    host.appendChild(renderer.domElement);
    const labels = document.createElement("div");
    labels.className = "labels3d";
    host.appendChild(labels);

    const scene = new T.Scene();
    scene.add(new T.HemisphereLight(0xffffff, dark ? 0x30343c : 0x8f99a8, 0.62));
    const sun = new T.DirectionalLight(0xffffff, 0.7); sun.position.set(4, 8, 6); scene.add(sun);
    const fill = new T.DirectionalLight(0xffffff, 0.28); fill.position.set(-6, 2, -4); scene.add(fill);

    const root = new T.Group(); scene.add(root);
    const meshes = [], byGood = new Map();
    for (const p of spec) {
      const color = new T.Color(p.c || colorFor(p.g));
      const ecolor = new T.Color(p.ec || p.c || colorFor(p.g));
      const mat = new T.MeshStandardMaterial({ color: color.clone(), metalness: (p.m || 0) * 0.35, roughness: p.m ? 0.38 : 0.65,
        transparent: p.o != null && p.o < 1, opacity: p.o ?? 1, side: T.DoubleSide, depthWrite: !(p.o != null && p.o < 1) });
      const mesh = new T.Mesh(geometry(p.s, p.a), mat);
      if (p.r) mesh.rotation.set(p.r[0] * DEG, p.r[1] * DEG, p.r[2] * DEG);
      if (p.sc) mesh.scale.set(...p.sc);
      mesh.position.set(...p.p);
      mesh.userData = { good: p.g, base: new T.Vector3(...p.p), ex: new T.Vector3(...(p.ex || [0, 0, 0])), color, ecolor };
      if (mat.transparent) mesh.renderOrder = 2;
      root.add(mesh); meshes.push(mesh);
      if (!byGood.has(p.g)) byGood.set(p.g, []);
      byGood.get(p.g).push(mesh);
    }

    // Centre the model and frame the camera on its exploded size.
    const boxAt = t => { const b = new T.Box3(); for (const m of meshes) {
      m.position.copy(m.userData.base).addScaledVector(m.userData.ex, t); m.updateMatrixWorld(); b.expandByObject(m); } return b; };
    const assembled = boxAt(0), exploded = boxAt(1).union(assembled);
    boxAt(0);
    const centre = assembled.getCenter(new T.Vector3());
    const centreEx = boxAt(1).getCenter(new T.Vector3()); boxAt(0);
    root.position.copy(centre).negate();
    const radius = exploded.getBoundingSphere(new T.Sphere()).radius;

    // Soft round shadow under the model.
    const cv = document.createElement("canvas"); cv.width = cv.height = 128;
    const cx = cv.getContext("2d"), grad = cx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, dark ? "rgba(0,0,0,.55)" : "rgba(20,30,50,.22)"); grad.addColorStop(1, "rgba(0,0,0,0)");
    cx.fillStyle = grad; cx.fillRect(0, 0, 128, 128);
    const shadowSize = Math.max(assembled.max.x - assembled.min.x, assembled.max.z - assembled.min.z) * 1.4 + 0.5;
    const shadow = new T.Mesh(new T.PlaneGeometry(shadowSize, shadowSize),
      new T.MeshBasicMaterial({ map: new T.CanvasTexture(cv), transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = assembled.min.y - centre.y - 0.05; scene.add(shadow);

    const camera = new T.PerspectiveCamera(40, 1, 0.05, 200);
    const dist = radius / Math.sin(20 * DEG) * 0.95;
    camera.position.set(dist * 0.55, dist * 0.42, dist * 0.72);
    const controls = new T.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.dampingFactor = 0.08;
    controls.autoRotate = true; controls.autoRotateSpeed = 1.1;
    controls.minDistance = radius * 0.4; controls.maxDistance = dist * 3;
    controls.target.set(0, 0, 0);

    // Labels, one per good, placed on its biggest part.
    const anchorOf = new Map();
    for (const [g, ms] of byGood) {
      let best = ms[0], br = -1;
      for (const m of ms) { m.geometry.computeBoundingSphere(); const r = m.geometry.boundingSphere.radius * Math.max(m.scale.x, m.scale.y, m.scale.z);
        if (r > br) { br = r; best = m; } }
      anchorOf.set(g, best);
    }
    const labelEls = new Map();
    for (const [g, ms] of byGood) {
      const good = api.goods.get(g);
      const el = document.createElement("button");
      el.className = "lbl3d";
      el.innerHTML = `<i style="background:${"#" + ms[0].userData.ecolor.getHexString()}"></i>${(good?.name || g).replace(/[<>&]/g, "")}`;
      el.addEventListener("click", () => select(g));
      el.addEventListener("mouseenter", () => hover(g));
      el.addEventListener("mouseleave", () => hover(null));
      labels.appendChild(el); labelEls.set(g, el);
    }

    let t = 0, target = 0, selected = null, hovered = null, raf = 0, alive = true;
    function explode(on) { target = on ? 1 : 0; }
    function spin(on) { controls.autoRotate = on; }
    function paint() {
      for (const m of meshes) {
        const g = m.userData.good, on = g === selected || g === hovered;
        m.material.emissive.setHex(on ? (dark ? 0x2a3550 : 0x1d3a7a) : 0x000000);
        m.material.emissiveIntensity = g === selected ? 0.55 : 0.35;
      }
      for (const [g, el] of labelEls) el.classList.toggle("on", g === selected || g === hovered);
    }
    function hover(g) { hovered = g; paint(); renderer.domElement.style.cursor = g ? "pointer" : "grab"; }
    function select(g) { selected = g; paint(); api.onSelect(g); }

    // Picking.
    const ray = new T.Raycaster(), ptr = new T.Vector2();
    const pick = e => {
      const r = renderer.domElement.getBoundingClientRect();
      ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ptr, camera);
      const hit = ray.intersectObjects(meshes, false).find(h => h.object.material.opacity > 0.05);
      return hit ? hit.object.userData.good : null;
    };
    let down = null;
    renderer.domElement.addEventListener("pointerdown", e => { down = [e.clientX, e.clientY]; });
    renderer.domElement.addEventListener("pointerup", e => {
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) select(pick(e));
      down = null;
    });
    renderer.domElement.addEventListener("pointermove", e => { if (!down && e.pointerType === "mouse") { const g = pick(e); if (g !== hovered) hover(g); } });

    function resize() {
      const w = host.clientWidth, h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false); renderer.domElement.style.width = w + "px"; renderer.domElement.style.height = h + "px";
      camera.aspect = w / h;
      // Pull back a little on narrow screens so the exploded model fits.
      camera.zoom = Math.min(1, w / h * 1.1);
      camera.updateProjectionMatrix();
    }
    const ro = new ResizeObserver(resize); ro.observe(host); resize();

    const v = new T.Vector3();
    let last = performance.now();
    function frame(now) {
      if (!alive) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (t !== target) { const step = dt / 1.1; t = target > t ? Math.min(target, t + step) : Math.max(target, t - step); }
      const e = ease(t);
      // Keep the model centred as it explodes.
      root.position.copy(centre).lerp(centreEx, e).negate();
      shadow.position.y = assembled.min.y - centre.y - 0.05 - (centreEx.y - centre.y) * e;
      for (const m of meshes) {
        m.position.copy(m.userData.base).addScaledVector(m.userData.ex, e);
        if (m.userData.color !== m.userData.ecolor) m.material.color.copy(m.userData.color).lerp(m.userData.ecolor, e);
      }
      controls.update();
      renderer.render(scene, camera);
      // Place labels.
      const w = host.clientWidth, h = host.clientHeight, show = custom ? Math.max(0, (e - 0.35) / 0.5) : Math.max(0, (e - 0.25) / 0.5);
      // Project each label's anchor, then push overlapping labels apart vertically.
      const placed = [];
      for (const [g, el] of labelEls) {
        const m = anchorOf.get(g);
        v.copy(m.geometry.boundingSphere.center).applyMatrix4(m.matrixWorld).project(camera);
        const lw = el.offsetWidth || 100, lh = el.offsetHeight || 22;
        placed.push({ g, el, x: (v.x * 0.5 + 0.5) * w - lw / 2, y: (-v.y * 0.5 + 0.5) * h - lh / 2, lw, lh, front: v.z < 1 });
      }
      placed.sort((a, b) => a.y - b.y);
      for (let i = 0; i < placed.length; i++) {
        const a = placed[i];
        for (let tries = 0; tries < 8; tries++) {
          const hit = placed.slice(0, i).find(b => a.x < b.x + b.lw && b.x < a.x + a.lw && a.y < b.y + b.lh + 2 && b.y < a.y + a.lh + 2);
          if (!hit) break;
          a.y = hit.y + hit.lh + 3;
        }
      }
      const fade = Math.min(1, show);
      for (const a of placed) {
        const focus = a.g === hovered || a.g === selected;
        a.el.style.opacity = focus ? 1 : fade;
        a.el.style.pointerEvents = fade > 0 || focus ? "auto" : "none";
        a.el.style.transform = `translate(${a.x}px, ${a.y}px)`;
        a.el.style.display = a.front ? "" : "none";
      }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    return {
      explode, spin, select, custom, parts: [...byGood.keys()],
      destroy() {
        alive = false; cancelAnimationFrame(raf); ro.disconnect(); controls.dispose();
        for (const m of meshes) { m.geometry.dispose(); m.material.dispose(); }
        renderer.dispose(); host.innerHTML = "";
      },
    };
  }

  window.View3D = { mount, colorFor };
})();
