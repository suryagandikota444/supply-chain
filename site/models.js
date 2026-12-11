/* Simple 3D models of the products, built from basic shapes.
 *
 * A model is a list of parts. Each part is one shape tagged with the good it is
 * made of (`g`, an id from the data). Many parts can share a good: they are
 * labelled once. Fields:
 *   g   good id                    s   shape: box | cyl | cone | sphere | torus | lathe | tube | capsule
 *   a   shape arguments (see view3d.js)            p   position [x, y, z]
 *   r   rotation in degrees [x, y, z]              sc  scale [x, y, z]
 *   c   colour when put together                   ec  colour when exploded (default: c)
 *   o   opacity (0–1)                              m   metalness (0–1)
 *   ex  offset when fully exploded [x, y, z]
 * y is up. Models are roughly 2–4 units across. view3d.js turns these into meshes.
 */
(function () {
  "use strict";
  const part = (g, s, a, p, ex, opt = {}) => Object.assign({ g, s, a, p, ex }, opt);
  const add = (v, w) => v.map((x, i) => x + w[i]);

  // Colours for common materials, so parts look like what they are.
  const MAT = {
    steel: "#8d949e", alu: "#c9ced6", copper: "#c4733f", brass: "#cfa64a", glass: "#cfe8ff", wood: "#cf9f68",
    rubber: "#232323", black: "#2a2a2a", white: "#f3f3f1", pcb: "#1f7a3a", chrome: "#d6d9de",
  };

  // A block split into slices along an axis, one slice per ingredient. Put together it is one
  // colour (c); exploded, the slices spread apart and take on each ingredient's own colour.
  function split(goods, a, p, axis, opt = {}) {
    const ax = { x: 0, y: 1, z: 2 }[axis], n = goods.length, gap = opt.gap ?? 0.45;
    const size = a[ax] / n;
    return goods.flatMap((g, i) => {
      const off = (i - (n - 1) / 2);
      const pos = p.slice(); pos[ax] += off * size;
      const dims = a.slice(); dims[ax] = size * 0.999;
      const ex = (opt.ex || [0, 0, 0]).slice(); ex[ax] += off * gap;
      const out = [opt.round && axis === "y"
        ? part(g, "cyl", [a[0] / 2, a[0] / 2, dims[1], 40], pos, ex, { c: opt.c, ec: opt.colors?.[i], split: true })
        : part(g, "box", dims, pos, ex, { c: opt.c, ec: opt.colors?.[i], split: true })];
      if (opt.roundTop && axis !== "y") {
        // Bread-like rounded top on each slice.
        const r = a[2] / 2;
        out.push(part(g, "cyl", [r, r, size * 0.999, 24, false, 0, Math.PI], add(pos, [0, a[1] / 2, 0]), ex,
          { r: [0, 0, 90], c: opt.topColor || opt.c, ec: opt.colors?.[i], sc: [0.5, 1, 1], split: true }));
      }
      return out;
    });
  }

  // ---------------------------------------------------------------- bicycle / e-bike
  function bike(electric) {
    const parts = [];
    const R = 0.7, rear = [-1.05, R, 0], front = [1.05, R, 0], bb = [-0.2, 0.6, 0];
    const seatTop = [-0.45, 1.55, 0], headTop = [0.75, 1.45, 0], headBot = [0.82, 1.15, 0];
    const frameC = electric ? "#0f766e" : "#2b6cb0";
    const tube = (pts, r = 0.035) => part("bicycle-frame", "tube", { pts, r }, [0, 0, 0], [0, 0.9, 0], { c: frameC, m: 0.4 });
    parts.push(tube([bb, seatTop]), tube([seatTop, headTop]), tube([bb, headBot], 0.045),
      tube([bb, [rear[0], rear[1], 0.06]], 0.022), tube([bb, [rear[0], rear[1], -0.06]], 0.022),
      tube([seatTop, [rear[0], rear[1], 0.06]], 0.02), tube([seatTop, [rear[0], rear[1], -0.06]], 0.02),
      tube([headTop, headBot], 0.045), tube([headBot, [front[0], front[1], 0.06]], 0.025), tube([headBot, [front[0], front[1], -0.06]], 0.025),
      tube([headTop, [0.68, 1.68, 0]], 0.03), tube([[0.68, 1.68, -0.38], [0.68, 1.68, 0.38]], 0.025),
      tube([seatTop, [-0.5, 1.75, 0]], 0.025));
    for (const [hub, sx] of [[rear, -1], [front, 1]]) {
      const zs = sx; // rear wheel peels away to -z, front to +z
      parts.push(part("bicycle-tire", "torus", [R, 0.045, 48, 12], hub, [0.6 * sx, 0, 1.7 * zs], { c: MAT.rubber }));
      parts.push(part("inner-tube", "torus", [R - 0.045, 0.028, 48, 10], hub, [0.6 * sx, 0, 1.15 * zs], { c: "#8b2a2a" }));
      parts.push(part("wheelset", "torus", [R - 0.08, 0.02, 48, 8], hub, [0.6 * sx, 0, 0.6 * zs], { c: MAT.chrome, m: 0.85 }));
      parts.push(part("wheelset", "cyl", [0.05, 0.05, 0.16, 16], hub, [0.6 * sx, 0, 0.6 * zs], { r: [90, 0, 0], c: MAT.chrome, m: 0.8 }));
      for (let k = 0; k < 18; k++) {
        const ang = (k / 18) * Math.PI * 2, len = R - 0.1;
        const mid = [hub[0] + Math.cos(ang) * len / 2, hub[1] + Math.sin(ang) * len / 2, 0];
        parts.push(part("wheelset", "cyl", [0.006, 0.006, len, 4], mid, [0.6 * sx, 0, 0.6 * zs],
          { r: [0, 0, ang * 180 / Math.PI - 90], c: MAT.chrome, m: 0.8 }));
      }
      parts.push(part("bearings", "torus", [0.06, 0.018, 16, 8], hub, [0.6 * sx, -0.2, 0.25 * zs], { c: "#e0e0e0", m: 0.9 }));
    }
    // Drivetrain: chainring, cranks, pedals, cassette.
    const dt = [0, -0.55, 0.9];
    parts.push(part("drivetrain", "torus", [0.2, 0.022, 32, 8], [bb[0], bb[1], 0.08], dt, { c: "#9aa0a8", m: 0.8 }));
    parts.push(part("drivetrain", "box", [0.04, 0.38, 0.03], [bb[0] + 0.08, bb[1] - 0.15, 0.12], dt, { r: [0, 0, 25], c: "#555", m: 0.6 }));
    parts.push(part("drivetrain", "box", [0.2, 0.04, 0.1], [bb[0] + 0.16, bb[1] - 0.33, 0.2], dt, { c: "#333" }));
    parts.push(part("drivetrain", "torus", [0.1, 0.02, 24, 8], [rear[0], rear[1], 0.08], dt, { c: "#9aa0a8", m: 0.8 }));
    parts.push(part("bicycle-chain", "tube", { pts: [[bb[0], bb[1] + 0.2, 0.08], [rear[0], rear[1] + 0.1, 0.08], [rear[0] - 0.08, rear[1], 0.08],
      [rear[0], rear[1] - 0.1, 0.08], [bb[0], bb[1] - 0.2, 0.08], [bb[0] + 0.2, bb[1], 0.08]], r: 0.012, closed: true },
      [0, 0, 0], [0, -0.85, 1.35], { c: "#4a4a4a", m: 0.7 }));
    // Brakes and cables.
    const br = [0, 1.25, -0.9];
    parts.push(part("brakes-and-cables", "box", [0.06, 0.12, 0.16], [0.95, 1.3, 0], br, { c: "#333" }));
    parts.push(part("brakes-and-cables", "box", [0.06, 0.12, 0.16], [-0.98, 1.32, 0], br, { c: "#333" }));
    parts.push(part("brakes-and-cables", "tube", { pts: [[0.68, 1.68, 0.3], [0.5, 1.6, 0.05], [0.1, 1.5, 0.03], [-0.6, 1.45, 0.03], [-0.98, 1.38, 0]], r: 0.01 }, [0, 0, 0], br, { c: "#111" }));
    parts.push(part("brakes-and-cables", "tube", { pts: [[0.68, 1.68, -0.3], [0.85, 1.55, -0.05], [0.95, 1.38, 0]], r: 0.01 }, [0, 0, 0], br, { c: "#111" }));
    parts.push(part("saddle", "sphere", [0.18, 24, 16], [-0.52, 1.8, 0], [-0.3, 1.55, 0], { sc: [1.6, 0.32, 0.75], c: "#1d1d1d" }));
    parts.push(part("sbr-rubber", "cyl", [0.035, 0.035, 0.14, 16], [0.68, 1.68, 0.33], [0.5, 1.4, 0.4], { r: [90, 0, 0], c: "#3a3a3a" }));
    parts.push(part("sbr-rubber", "cyl", [0.035, 0.035, 0.14, 16], [0.68, 1.68, -0.33], [0.5, 1.4, -0.4], { r: [90, 0, 0], c: "#3a3a3a" }));
    for (const p of [[-0.5, 1.68, 0.05], [0.7, 1.58, 0.05], [rear[0], rear[1], 0.1], [front[0], front[1], 0.1]])
      parts.push(part("fasteners", "cyl", [0.022, 0.022, 0.06, 6], p, [0, 1.5, 0.3], { r: [90, 0, 0], c: "#b5b5b5", m: 0.9 }));
    parts.push(part("lithium-grease", "sphere", [0.05, 12, 8], [bb[0], bb[1], 0], [0, -0.5, -0.8], { c: "#f2c94c" }));
    if (electric) {
      const d = [headBot[0] - bb[0], headBot[1] - bb[1]], ang = Math.atan2(d[1], d[0]) * 180 / Math.PI;
      parts.push(part("battery-pack", "box", [0.72, 0.16, 0.15], [bb[0] + d[0] * 0.5, bb[1] + d[1] * 0.5 + 0.1, 0], [0.2, 1.9, 0.2],
        { r: [0, 0, ang], c: "#2e3238" }));
      parts.push(part("hub-motor", "cyl", [0.17, 0.17, 0.13, 32], rear, [-0.6, 0, -0.25], { r: [90, 0, 0], c: "#3d4148", m: 0.5 }));
      parts.push(part("motor-controller", "box", [0.2, 0.08, 0.1], [bb[0] + 0.12, bb[1] - 0.03, 0], [0.4, -1.2, -0.4], { r: [0, 0, ang], c: "#1f2328" }));
    }
    return parts;
  }

  const MODELS = {
    // ------------------------------------------------------------ technology
    pencil: [
      part("pencil-lacquer", "cyl", [0.205, 0.205, 3, 6], [0, 0, 0], [0, 1.1, 0], { r: [0, 0, 90], c: "#f5c518" }),
      part("cedar-slats", "cyl", [0.19, 0.19, 2.98, 6, false, 0, Math.PI], [0, 0, 0], [0, 0.55, 0], { r: [0, 0, 90], c: MAT.wood }),
      part("cedar-slats", "cyl", [0.19, 0.19, 2.98, 6, false, Math.PI, Math.PI], [0, 0, 0], [0, -0.55, 0], { r: [0, 0, 90], c: MAT.wood }),
      part("cedar-slats", "cone", [0.19, 0.5, 6], [1.75, 0, 0], [0.55, 0, 0], { r: [0, 0, -90], c: MAT.wood }),
      part("pva-glue", "box", [2.96, 0.012, 0.34], [0, 0, 0], [0, 0.28, 0], { c: "#ffffff", o: 0.55 }),
      part("pencil-core", "cyl", [0.055, 0.055, 3.6, 12], [0.3, 0, 0], [0, 0, 0], { r: [0, 0, 90], c: "#2f2f33", m: 0.3 }),
      part("pencil-core", "cone", [0.055, 0.12, 12], [2.16, 0, 0], [0, 0, 0], { r: [0, 0, -90], c: "#2f2f33", m: 0.3 }),
      part("ferrule", "cyl", [0.215, 0.215, 0.35, 32], [-1.65, 0, 0], [-0.8, 0, 0], { r: [0, 0, 90], c: MAT.chrome, m: 0.9 }),
      part("eraser", "cyl", [0.195, 0.195, 0.4, 32], [-1.98, 0, 0], [-1.5, 0, 0], { r: [0, 0, 90], c: "#f29bab" }),
    ],

    "led-bulb": [
      part("polycarbonate", "lathe", [[0.62, 0.75], [0.78, 0.92], [0.96, 1.2], [1.02, 1.6], [0.88, 2.05], [0.5, 2.3], [0.0, 2.36]], [0, 0, 0], [0, 1.5, 0], { c: "#ffffff", o: 0.45 }),
      part("bare-pcb", "cyl", [0.6, 0.6, 0.04, 48], [0, 0.78, 0], [0, 0.85, 0], { c: "#d9dde2", m: 0.6 }),
      ...Array.from({ length: 8 }, (_, k) => { const a = k / 8 * Math.PI * 2;
        return part("led-package", "box", [0.13, 0.05, 0.13], [Math.cos(a) * 0.4, 0.82, Math.sin(a) * 0.4], [0, 1.0, 0], { c: "#fff4a3" }); }),
      part("silicone", "cyl", [0.58, 0.58, 0.02, 48], [0, 0.86, 0], [0, 1.18, 0], { c: "#fdf6d8", o: 0.45 }),
      part("led-heat-sink", "lathe", [[0.42, -0.02], [0.5, 0.25], [0.6, 0.6], [0.64, 0.76]], [0, 0, 0], [0, 0, 0], { c: MAT.alu, m: 0.7 }),
      part("pcba", "box", [0.5, 0.62, 0.04], [0, 0.36, 0], [1.4, 0.15, 0], { c: MAT.pcb }),
      part("inductor", "cyl", [0.09, 0.09, 0.14, 20], [0.1, 0.42, 0.08], [1.4, 0.15, 0.35], { r: [90, 0, 0], c: "#3b3b3b" }),
      part("solder", "sphere", [0.025, 8, 6], [-0.12, 0.2, 0.03], [1.4, 0.15, 0.25], { c: "#d4d4d4", m: 0.9 }),
      part("solder", "sphere", [0.025, 8, 6], [0.12, 0.55, 0.03], [1.4, 0.15, 0.25], { c: "#d4d4d4", m: 0.9 }),
      part("lamp-base", "cyl", [0.42, 0.34, 0.62, 32], [0, -0.32, 0], [0, -1.1, 0], { c: MAT.brass, m: 0.85 }),
      ...[-0.12, -0.3, -0.48].map(y => part("lamp-base", "torus", [0.41 + y * 0.1, 0.03, 32, 8], [0, y, 0], [0, -1.1, 0], { r: [90, 0, 0], c: MAT.brass, m: 0.85 })),
      part("lamp-base", "cyl", [0.12, 0.08, 0.1, 24], [0, -0.68, 0], [0, -1.1, 0], { c: "#3a3a3a" }),
    ],

    "li-ion-cell": [
      part("cell-can", "cyl", [0.5, 0.5, 2.6, 48, true], [0, 0, 0], [-1.7, 0, 0], { c: "#9aa3ad", m: 0.8 }),
      part("cell-can", "cyl", [0.5, 0.5, 0.03, 48], [0, -1.3, 0], [-1.7, 0, 0], { c: "#9aa3ad", m: 0.8 }),
      part("cell-can", "cyl", [0.5, 0.5, 0.1, 48], [0, 1.35, 0], [0, 1.9, 0], { c: "#b6bdc5", m: 0.8 }),
      part("cell-can", "cyl", [0.2, 0.2, 0.1, 32], [0, 1.45, 0], [0, 1.9, 0], { c: "#b6bdc5", m: 0.8 }),
      part("separator", "cyl", [0.47, 0.47, 2.45, 48, true], [0, 0, 0], [2.3, 0, 0], { c: "#f2f2f2", o: 0.75 }),
      part("cathode-electrode", "cyl", [0.44, 0.44, 2.35, 48, true], [0, 0, 0], [1.2, 0, 1.1], { c: "#4b5058", m: 0.4 }),
      part("anode-electrode", "cyl", [0.4, 0.4, 2.35, 48, true], [0, 0, 0], [1.2, 0, -1.1], { c: "#1e1e1e", m: 0.2 }),
      part("electrolyte", "cyl", [0.36, 0.36, 2.3, 48], [0, 0, 0], [0, 0, 0], { c: "#f5d98b", o: 0.55 }),
      part("nickel", "box", [0.16, 0.5, 0.02], [0, 1.2, 0.2], [0, 2.7, 0.3], { c: "#c8c8c8", m: 0.9 }),
      part("nickel", "box", [0.16, 0.5, 0.02], [0, -1.15, 0.2], [0, -1.5, 0.3], { c: "#c8c8c8", m: 0.9 }),
    ],

    "solar-panel": (() => {
      const ps = [];
      const F = MAT.alu;
      ps.push(part("aluminium-extrusion", "box", [3.12, 0.22, 0.06], [0, 0.05, 1.03], [0, 0, 0.9], { c: F, m: 0.7 }));
      ps.push(part("aluminium-extrusion", "box", [3.12, 0.22, 0.06], [0, 0.05, -1.03], [0, 0, -0.9], { c: F, m: 0.7 }));
      ps.push(part("aluminium-extrusion", "box", [0.06, 0.22, 2.12], [1.53, 0.05, 0], [0.9, 0, 0], { c: F, m: 0.7 }));
      ps.push(part("aluminium-extrusion", "box", [0.06, 0.22, 2.12], [-1.53, 0.05, 0], [-0.9, 0, 0], { c: F, m: 0.7 }));
      ps.push(part("solar-glass", "box", [3, 0.04, 2], [0, 0.11, 0], [0, 2.0, 0], { c: MAT.glass, o: 0.35 }));
      ps.push(part("eva", "box", [3, 0.015, 2], [0, 0.083, 0], [0, 1.55, 0], { c: "#ffffff", o: 0.45 }));
      for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++)
        ps.push(part("solar-cell", "box", [0.47, 0.015, 0.47], [-1.25 + i * 0.5, 0.068, -0.75 + j * 0.5], [0, 1.1, 0], { c: "#1d2b5a", m: 0.35 }));
      for (let j = 0; j < 4; j++) for (const dz of [-0.11, 0.11])
        ps.push(part("copper-wire", "box", [2.95, 0.006, 0.025], [0, 0.078, -0.75 + j * 0.5 + dz], [0, 1.3, 0], { c: "#d9dbde", m: 0.9 }));
      for (let j = 0; j < 4; j++)
        ps.push(part("tin", "box", [0.05, 0.012, 0.3], [1.45, 0.078, -0.75 + j * 0.5], [0.25, 1.3, 0], { c: "#e9e9e9", m: 0.9 }));
      ps.push(part("eva", "box", [3, 0.015, 2], [0, 0.055, 0], [0, 0.65, 0], { c: "#ffffff", o: 0.45 }));
      ps.push(part("pv-backsheet", "box", [3, 0.02, 2], [0, 0.04, 0], [0, -0.35, 0], { c: "#f6f6f4" }));
      ps.push(part("junction-box", "box", [0.42, 0.12, 0.3], [0, -0.03, 0.6], [0, -1.3, 0.2], { c: "#1d1d1d" }));
      ps.push(part("silicone", "box", [2.98, 0.03, 0.03], [0, 0.03, 0.98], [0, -0.85, 0.25], { c: "#eaeaea" }));
      ps.push(part("silicone", "box", [2.98, 0.03, 0.03], [0, 0.03, -0.98], [0, -0.85, -0.25], { c: "#eaeaea" }));
      return ps;
    })(),

    "usb-c-charger": [
      part("polycarbonate", "box", [1.3, 0.7, 1.3], [0, -0.35, 0], [0, -1.5, 0], { c: MAT.white }),
      part("polycarbonate", "box", [1.3, 0.6, 1.3], [0, 0.3, 0], [0, 1.8, 0], { c: MAT.white }),
      part("brass", "box", [0.07, 0.5, 0.26], [0.25, -0.95, 0], [0, -2.5, 0], { c: MAT.brass, m: 0.9 }),
      part("brass", "box", [0.07, 0.5, 0.26], [-0.25, -0.95, 0], [0, -2.5, 0], { c: MAT.brass, m: 0.9 }),
      part("pcba", "box", [1.1, 0.05, 1.1], [0, -0.12, 0], [0, 0, 0], { c: MAT.pcb }),
      part("transformer", "box", [0.36, 0.3, 0.36], [0.25, 0.08, 0.15], [0.9, 0.8, 0.5], { c: "#2b2b2b" }),
      part("transformer", "torus", [0.2, 0.05, 20, 8], [0.25, 0.08, 0.15], [0.9, 0.8, 0.5], { r: [90, 0, 0], c: MAT.copper, m: 0.7 }),
      part("gan-transistor", "box", [0.18, 0.05, 0.18], [-0.25, -0.07, 0.25], [-0.9, 0.7, 0.7], { c: "#121212" }),
      part("passive-components", "cyl", [0.1, 0.1, 0.32, 20], [-0.3, 0.08, -0.25], [-0.9, 0.7, -0.6], { c: "#2e5aa8" }),
      part("passive-components", "box", [0.08, 0.04, 0.05], [0.0, -0.08, -0.35], [-0.9, 0.7, -0.6], { c: "#b08a5a" }),
      part("passive-components", "box", [0.08, 0.04, 0.05], [0.15, -0.08, -0.35], [-0.9, 0.7, -0.6], { c: "#b08a5a" }),
      part("usb-c-connector", "capsule", [0.06, 0.22], [0, -0.04, 0.62], [0, 0.3, 1.4], { r: [0, 0, 90], c: MAT.chrome, m: 0.9 }),
      part("solder", "sphere", [0.025, 8, 6], [-0.1, -0.08, 0.2], [0, 0.35, 0], { c: "#d4d4d4", m: 0.9 }),
      part("solder", "sphere", [0.025, 8, 6], [0.1, -0.08, -0.2], [0, 0.35, 0], { c: "#d4d4d4", m: 0.9 }),
    ],

    "coffee-maker": (() => {
      const pp = "#262626";
      const ps = [
        part("polypropylene", "box", [1.8, 0.35, 1.6], [0, 0.175, 0], [0, -1.3, 0], { c: pp }),
        part("polypropylene", "box", [0.7, 2.15, 1.6], [-0.55, 1.425, 0], [-1.7, 0, 0], { c: pp }),
        part("polypropylene", "box", [1.8, 0.25, 1.6], [0, 2.62, 0], [0, 1.8, 0], { c: pp }),
        part("polypropylene", "cone", [0.45, 0.45, 32, 1, true], [0.45, 2.22, 0], [1.6, 1.2, 0], { r: [180, 0, 0], c: "#3a3a3a" }),
        part("glass-carafe", "lathe", [[0.0, 0], [0.5, 0], [0.56, 0.15], [0.56, 0.75], [0.44, 1.02], [0.4, 1.2]], [0.45, 0.39, 0], [2.0, 0, 0], { c: MAT.glass, o: 0.35 }),
        part("warming-plate", "cyl", [0.55, 0.55, 0.04, 40], [0.45, 0.37, 0], [0.6, -0.4, 1.3], { c: "#5e5e5e", m: 0.6 }),
        part("heating-element", "torus", [0.35, 0.05, 32, 10], [0.25, 0.22, 0], [-1.55, 0.08, 2.2], { r: [90, 0, 0], c: "#b8b8b8", m: 0.7 }),
        part("thermostat", "cyl", [0.09, 0.09, 0.06, 20], [0.6, 0.22, 0.32], [-0.9, 0.08, 2.08], { c: "#9a9a9a", m: 0.6 }),
        part("thermal-fuse", "capsule", [0.03, 0.15], [0.6, 0.22, -0.32], [-0.9, 0.88, 2.72], { r: [0, 0, 90], c: "#6b6b6b" }),
        part("pcba", "box", [0.45, 0.03, 0.32], [0.45, 0.2, 0.55], [0.25, 0.1, 1.85], { c: MAT.pcb }),
        part("led-package", "box", [0.06, 0.04, 0.04], [0.65, 0.18, 0.81], [0.05, 0.82, 1.79], { c: "#ff4d4d" }),
        part("rocker-switch", "box", [0.2, 0.12, 0.08], [0.35, 0.18, 0.83], [1.25, 0.12, 1.57], { c: "#c0392b" }),
        part("power-cord", "tube", { pts: [[-0.9, 0.18, -0.6], [-1.3, 0.12, -0.9], [-1.8, 0.06, -1.0], [-2.3, 0.04, -0.7]], r: 0.04 }, [0, 0, 0], [-0.8, 0, -0.7], { c: "#111" }),
        part("power-cord", "box", [0.2, 0.12, 0.14], [-2.35, 0.05, -0.65], [-0.8, 0, -0.7], { c: "#111" }),
        part("silicone", "tube", { pts: [[-0.55, 0.42, 0.25], [-0.25, 0.28, 0.25], [0.15, 0.24, 0.2]], r: 0.05 }, [0, 0, 0], [-1.1, 0.9, 1.95], { c: "#efefef", o: 0.85 }),
      ];
      for (const [x, z] of [[0.8, 0.7], [-0.8, 0.7], [0.8, -0.7], [-0.8, -0.7]])
        ps.push(part("fasteners", "cyl", [0.03, 0.03, 0.16, 8], [x, 0.06, z], [x * 0.5, -1.4, z * 0.5], { c: "#b0b0b0", m: 0.9 }));
      return ps;
    })(),

    "bicycle": bike(false),
    "e-bike": bike(true),

    // ------------------------------------------------------------ food & drink
    "milk-chocolate-bar": [
      part("chocolate-wrapper", "box", [2.62, 0.3, 1.27], [0, 0, 0], [0, 1.5, 0], { c: "#5b2c83" }),
      ...split(["sugar", "cocoa-butter", "milk-powder", "cocoa-liquor", "soy-lecithin", "vanillin"], [2.4, 0.22, 1.1], [0, 0, 0], "x",
        { c: "#5a3220", colors: ["#f4f1ea", "#efe0b9", "#fbf6ea", "#3d2214", "#d9b84a", "#e9dcc0"], gap: 0.5 }),
    ],
    "canned-beer": [
      part("aluminium-can", "lathe", [[0, 0], [0.48, 0], [0.52, 0.1], [0.52, 1.62], [0.42, 1.82], [0.42, 1.86], [0, 1.86]], [0, -0.93, 0], [-1.7, 0, 0], { c: "#c9cfd6", m: 0.85 }),
      ...split(["beer-bulk", "carbon-dioxide"], [0.9, 1.7, 0.9], [0, -0.05, 0], "y", { c: "#d89b2b", colors: ["#e0a12f", "#f4fbff"], gap: 0.8, ex: [0.4, 0, 0], round: true }),
    ],
    "bottle-of-cola": [
      part("pet-bottle", "lathe", [[0, 0], [0.48, 0], [0.5, 0.15], [0.5, 1.4], [0.42, 1.75], [0.2, 2.2], [0.15, 2.35]], [0, -1.1, 0], [-1.6, 0, 0], { c: "#e9f6ff", o: 0.3 }),
      part("pet-bottle", "cyl", [0.17, 0.17, 0.18, 24], [0, 1.33, 0], [-1.6, 0.6, 0], { c: "#d62828" }),
      part("polyethylene", "cyl", [0.505, 0.505, 0.5, 40, true], [0, -0.3, 0], [-0.9, 0, 1.0], { c: "#e63946" }),
      ...split(["water", "hfcs", "carbon-dioxide", "caramel-color", "phosphoric-acid", "caffeine", "cola-flavouring"], [0.86, 1.4, 0.86], [0, -0.38, 0], "y",
        { c: "#3a1a0e", colors: ["#6fb7f0", "#f2e2b8", "#f4fbff", "#6b3a1a", "#d7e9c9", "#ffffff", "#c97b3b"], gap: 0.35, ex: [0.5, 0, 0], round: true }),
    ],
    "bread-loaf": [
      part("polyethylene", "box", [2.7, 1.6, 1.5], [0, 0.2, 0], [0, 2.0, 0], { c: "#ffffff", o: 0.25 }),
      part("polystyrene", "box", [0.12, 0.3, 0.5], [1.45, 0.2, 0], [1.6, 2.0, 0], { c: "#2f6fd6" }),
      ...split(["flour", "water", "bakers-yeast", "salt", "sugar", "vegetable-oil", "food-additives"], [2.4, 0.9, 1.2], [0, -0.1, 0], "x",
        { c: "#e8c58c", topColor: "#b5732f", roundTop: true, colors: ["#f6efe0", "#6fb7f0", "#c9a46b", "#ffffff", "#f4f1ea", "#e3c34a", "#c9d6e3"], gap: 0.45 }),
    ],
    "cheddar-cheese": [
      part("cheese-packaging", "box", [2.1, 0.75, 1.3], [0, 0, 0], [0, 1.6, 0], { c: "#ffffff", o: 0.3 }),
      ...split(["raw-milk", "starter-cultures", "rennet", "salt", "annatto", "calcium-chloride"], [1.9, 0.6, 1.1], [0, 0, 0], "x",
        { c: "#f0a32a", colors: ["#fbf7ec", "#e8e3b5", "#d9c7a5", "#ffffff", "#d9531e", "#dfe7ee"], gap: 0.5 }),
    ],
    "bag-of-coffee": (() => {
      const ps = [part("coffee-bag", "box", [1.2, 1.8, 0.62], [0, 0, 0], [0, 0, -1.6], { c: "#8a6a45" }),
        part("nitrogen", "box", [1.1, 0.35, 0.52], [0, 0.68, 0], [0, 1.6, 0.4], { c: "#bfe3ff", o: 0.35 })];
      let s = 7;
      const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 60; i++)
        ps.push(part("roasted-coffee", "sphere", [0.07, 10, 8], [(rnd() - 0.5) * 1.0, -0.8 + rnd() * 1.3, (rnd() - 0.5) * 0.45],
          [(rnd() - 0.5) * 0.8, -0.3, 0.6 + rnd() * 0.6], { sc: [1, 0.7, 1.35], c: "#4a2a17", r: [rnd() * 90, rnd() * 90, 0] }));
      return ps;
    })(),

    // ------------------------------------------------------------ everyday things
    "cotton-tshirt": [
      part("dyed-fabric", "box", [1.5, 1.9, 0.05], [0, 0, 0.04], [0, 0, 0.8], { c: "#2f6fd6" }),
      part("dyed-fabric", "box", [1.5, 1.9, 0.05], [0, 0, -0.04], [0, 0, -0.8], { c: "#2a62bd" }),
      part("dyed-fabric", "box", [0.75, 0.5, 0.12], [1.0, 0.7, 0], [0.9, 0.3, 0], { r: [0, 0, -30], c: "#2f6fd6" }),
      part("dyed-fabric", "box", [0.75, 0.5, 0.12], [-1.0, 0.7, 0], [-0.9, 0.3, 0], { r: [0, 0, 30], c: "#2f6fd6" }),
      part("plastisol-ink", "box", [0.7, 0.45, 0.02], [0, 0.35, 0.075], [0, 0.2, 1.6], { c: "#f2f2f2" }),
      part("polyester-fiber", "box", [1.5, 0.02, 0.13], [0, -0.94, 0], [0, -0.9, 0.3], { c: "#e5e5e5" }),
      part("polyester-fiber", "torus", [0.3, 0.02, 24, 6, Math.PI], [0, 0.95, 0], [0, 0.9, 0.3], { r: [0, 0, 180], c: "#e5e5e5" }),
    ],
    "soap-bar": [
      part("paperboard", "box", [2.0, 0.75, 1.3], [0, 0, 0], [0, 1.5, 0], { c: "#7fb8d8" }),
      ...split(["soap-noodles", "fragrance", "titanium-dioxide", "chelating-agents", "water"], [1.8, 0.6, 1.1], [0, 0, 0], "x",
        { c: "#f4f0ff", colors: ["#f7efd6", "#e7b7d9", "#ffffff", "#cfe6d6", "#6fb7f0"], gap: 0.5 }),
    ],
    toothpaste: [
      part("toothpaste-tube", "cyl", [0.36, 0.36, 2.4, 40, true], [0, 0, 0], [0, 1.4, 0], { r: [0, 0, 90], c: "#f5f7fa" }),
      part("toothpaste-tube", "box", [0.12, 0.1, 0.74], [1.24, 0, 0], [0, 1.4, 0], { c: "#e4e8ee" }),
      part("toothpaste-tube", "cyl", [0.2, 0.24, 0.3, 24], [-1.35, 0, 0], [-0.6, 1.4, 0], { r: [0, 0, 90], c: "#1e88e5" }),
      ...split(["precipitated-silica", "sorbitol", "glycerin", "water", "sls", "sodium-fluoride", "cmc-binder", "mint-oil", "saccharin", "titanium-dioxide"],
        [2.3, 0.5, 0.5], [0, 0, 0], "x",
        { c: "#ffffff", colors: ["#f0f0f0", "#fff6cf", "#fdf3e6", "#6fb7f0", "#ecf3ff", "#cde4ff", "#e7ddc8", "#7fd6a6", "#ffffff", "#fafafa"], gap: 0.3 }),
    ],
    "running-shoe": [
      part("rubber-outsole", "box", [2.3, 0.12, 0.85], [0, 0, 0], [0, -0.9, 0], { c: "#2a2a2a" }),
      part("eva-midsole", "box", [2.25, 0.3, 0.82], [0, 0.21, 0], [0, -0.25, 0], { c: "#f4f4f4" }),
      part("polyurethane", "box", [2.1, 0.05, 0.72], [0.0, 0.39, 0], [0, 0.45, 0], { c: "#c9d2dc" }),
      part("solvents", "box", [2.2, 0.01, 0.8], [0, 0.065, 0], [0, -0.55, 0], { c: "#fff7c2", o: 0.6 }),
      part("shoe-upper", "sphere", [1, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2], [0.05, 0.37, 0], [0, 1.2, 0], { sc: [1.15, 0.75, 0.42], c: "#e4572e" }),
      ...[0.15, 0.35, 0.55].map(x => part("polyester-fiber", "box", [0.04, 0.02, 0.5], [x, 1.05 - x * 0.35, 0], [0, 2.2, 0], { r: [0, 0, 20], c: "#ffffff" })),
    ],
    "ceramic-mug": (() => {
      const ps = [part("ceramic-glaze", "cyl", [0.66, 0.6, 1.42, 48, true], [0, 0.0, 0], [0, 2.1, 0], { c: "#3d7ea6", o: 0.45, m: 0.1 })];
      const goods = ["ball-clay", "kaolin", "feldspar", "silica-sand", "sodium-silicate", "water"];
      const cols = ["#b9a38a", "#f3efe6", "#e8d3c0", "#e8dcbc", "#d8e6ee", "#6fb7f0"];
      goods.forEach((g, i) => {
        const h = 1.4 / goods.length, y = -0.7 + h * (i + 0.5);
        ps.push(part(g, "cyl", [0.64 - (i + 1) * 0.01, 0.64 - i * 0.01, h * 0.99, 48, true], [0, y, 0], [1.4, (i - 2.5) * 0.35, 0], { c: "#f1ede6", ec: cols[i] }));
      });
      ps.push(part("ball-clay", "cyl", [0.6, 0.6, 0.04, 48], [0, -0.69, 0], [1.4, -1.2, 0], { c: "#f1ede6", ec: cols[0] }));
      ps.push(part("ball-clay", "torus", [0.34, 0.07, 16, 24, Math.PI], [0.66, 0.05, 0], [1.9, 0.0, 0], { r: [0, 0, -90], c: "#f1ede6", ec: cols[0] }));
      return ps;
    })(),
    diaper: [
      part("nonwoven-fabric", "box", [1.4, 0.03, 2.6], [0, 0.18, 0], [0, 1.7, 0], { c: "#ffffff" }),
      part("fluff-pulp", "box", [0.95, 0.12, 2.0], [0, 0.1, 0], [0, 1.0, 0], { c: "#f6f1e3" }),
      ...Array.from({ length: 24 }, (_, k) => part("superabsorbent-polymer", "sphere", [0.04, 8, 6],
        [-0.36 + (k % 6) * 0.145, 0.1, -0.8 + Math.floor(k / 6) * 0.5], [0, 0.55, 0], { c: "#dbeeff" })),
      part("hot-melt-adhesive", "box", [1.3, 0.01, 2.5], [0, 0.035, 0], [0, 0.15, 0], { c: "#fff3b0", o: 0.65 }),
      part("polyethylene", "box", [1.4, 0.02, 2.6], [0, 0.02, 0], [0, -0.45, 0], { c: "#e8f2ff" }),
      part("calcium-carbonate", "box", [1.3, 0.008, 2.5], [0, 0.0, 0], [0, -0.85, 0], { c: "#fafafa", o: 0.75 }),
      part("elastane", "box", [0.04, 0.04, 1.2], [0.66, 0.2, 0], [0.9, 0.5, 0], { c: "#ffd6e0" }),
      part("elastane", "box", [0.04, 0.04, 1.2], [-0.66, 0.2, 0], [-0.9, 0.5, 0], { c: "#ffd6e0" }),
      part("polypropylene", "box", [0.35, 0.03, 0.25], [0.85, 0.15, -1.1], [1.1, 0.3, -0.4], { c: "#7fc8f8" }),
      part("polypropylene", "box", [0.35, 0.03, 0.25], [-0.85, 0.15, -1.1], [-1.1, 0.3, -0.4], { c: "#7fc8f8" }),
    ],
  };

  window.MODELS = MODELS;
  window.MODEL_MAT = MAT;
})();
