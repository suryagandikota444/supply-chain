// Smoke test: open each page from file://, fail on any console error, save screenshots.
// Usage: node tests/smoke.js [outdir]
const { chromium } = require("playwright");
const path = require("path");
const out = process.argv[2] || "screenshots";
const base = "file://" + path.resolve(__dirname, "../site/index.html");
const pages = {
  home: "#/",
  good: "#/good/aluminium",
  product: "#/good/milk-chocolate-bar",
  recipe: "#/recipe/cocoa-pressing",
  web: "#/web",
  webfocus: "#/web?focus=pencil",
  flow: "#/flow/milk-chocolate-bar",
  flowebike: "#/flow/e-bike?depth=3",
  flowel: "#/flow/solar-panel?depth=all&el=go",
  element: "#/good/copper",
  search: "#/search?q=copper&mode=inputs",
  path: "#/query?type=path&a=natural-gas&b=milk-chocolate-bar",
  shared: "#/query?type=shared&ids=coffee-maker,led-bulb,bicycle",
  raw: "#/query?type=raw&a=pencil",
  hubs: "#/hubs",
  quality: "#/quality",
  about: "#/about",
};
(async () => {
  const fs = require("fs"); fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const errors = [];
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", e => errors.push(String(e)));
  for (const [name, hash] of Object.entries(pages)) {
    await page.goto(base + hash);
    await page.waitForTimeout(name.startsWith("web") || name.startsWith("flow") ? 2500 : 600);
    const text = await page.locator("#app").innerText();
    if (text.trim().length < 50) errors.push(`${name}: page looks empty`);
    await page.screenshot({ path: `${out}/${name}.png` });
    console.log("ok", name, text.split("\n")[0].slice(0, 70));
  }
  await browser.close();
  if (errors.length) { console.error("ERRORS:\n" + errors.join("\n")); process.exit(1); }
  console.log("all pages rendered without errors");
})();
