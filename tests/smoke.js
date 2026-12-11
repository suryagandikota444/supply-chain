// Smoke test: open each page from file://, fail on any console error, save screenshots.
// Usage: node tests/smoke.js [outdir]
const { chromium } = require("playwright");
const path = require("path");
const out = process.argv[2] || "screenshots";
const base = "file://" + path.resolve(__dirname, "../site/index.html");
const simple = {
  home: "#/",
  item: "#/item/bicycle",
  itemways: "#/item/steel",
  itemraw: "#/item/iron-ore",
  element: "#/item/copper",
  web: "#/web",
  webmore: "#/web?level=2",
  webfocus: "#/web?level=all&focus=solar-panel",
  "3d": "#/3d/coffee-maker",
  "3dauto": "#/3d/steel",
  "3delement": "#/3d/copper",
};
const advanced = {
  "adv-home": "#/",
  "adv-good": "#/good/aluminium",
  "adv-recipe": "#/recipe/cocoa-pressing",
  "adv-web": "#/web",
  "adv-flow": "#/flow/milk-chocolate-bar",
  "adv-flowel": "#/flow/solar-panel?depth=all&el=go",
  "adv-search": "#/search?q=copper&mode=inputs",
  "adv-path": "#/query?type=path&a=natural-gas&b=milk-chocolate-bar",
  "adv-shared": "#/query?type=shared&ids=coffee-maker,led-bulb,bicycle",
  "adv-quality": "#/quality",
  "adv-about": "#/about",
};
const advBase = "file://" + path.resolve(__dirname, "../site/advanced/index.html");
const pages = Object.fromEntries([
  ...Object.entries(simple).map(([k, v]) => [k, base + v]),
  ...Object.entries(advanced).map(([k, v]) => [k, advBase + v]),
]);
(async () => {
  const fs = require("fs"); fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const errors = [];
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", e => errors.push(String(e)));
  for (const [name, url] of Object.entries(pages)) {
    await page.goto(url);
    await page.waitForTimeout(/web|flow|3d/.test(name) ? 3000 : 600);
    const text = await page.locator("#app").innerText();
    if (text.trim().length < 50) errors.push(`${name}: page looks empty`);
    await page.screenshot({ path: `${out}/${name}.png` });
    console.log("ok", name, text.split("\n")[0].slice(0, 70));
  }
  await browser.close();
  if (errors.length) { console.error("ERRORS:\n" + errors.join("\n")); process.exit(1); }
  console.log("all pages rendered without errors");
})();
