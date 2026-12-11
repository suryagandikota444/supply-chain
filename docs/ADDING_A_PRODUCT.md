# Adding a product

Example: adding a **ceramic mug**.

1. **Add the product** in `data/goods/products.yaml`:

   ```yaml
   - id: ceramic-mug
     name: Ceramic mug
     final: true
     domains: [everyday]
     category: product
     description: A glazed stoneware coffee mug.
     wikipedia: Mug
   ```

2. **List its parts and materials.** Before creating a new good, search the site
   (or `grep -r "id: kaolin" data/`) to see whether it already exists. Reusing
   existing goods is what turns separate trees into one web. A mug needs
   `kaolin`, `feldspar`, `silica-sand`, a glaze, and `natural-gas` for firing.

3. **Write the recipe that makes it** in `data/recipes/products.yaml`:

   ```yaml
   - id: mug-making
     name: Mug forming, glazing and firing
     inputs:
       material: [kaolin, feldspar, silica-sand, glaze, water]
       energy: [natural-gas]
       packaging: [corrugated-box]
     outputs:
       primary: [ceramic-mug]
       waste: [ceramic-rejects]
     confidence: high
     sources: [wp:Pottery, wp:Ceramic_glaze]
   ```

4. **Trace each new good** down until every branch reaches a raw material or a
   pure element (set `element: Cu` and so on). Do not skip traded intermediates. Give each one its
   own recipe, or leave it without a recipe for now; it will then be listed as
   *unexpanded* on the Data quality page.

5. **Build and check.**

   ```bash
   python3 scripts/build.py
   ```

   Fix any errors it reports, such as unknown goods or missing fields.

6. **Optionally re-check sources** (needs internet):

   ```bash
   python3 scripts/verify_sources.py && python3 scripts/build.py
   ```

7. Open `site/index.html`. The mug should appear on the Products page.

## Tips

- **Don't merge processes** that really run in different factories. If cocoa
  pressing happens in another plant than chocolate making, use two recipes.
- **Record every output.** Co-products and waste are half the point of the project.
- **Model alternatives** (another way to make the same good) as a second recipe
  with the same primary output.
- **Be honest about confidence.** Use `low` when you are simplifying a lot, and say
  why in `notes`.
- **Never rename an id.** Other recipes and saved links depend on it.

## Optional: a 3D model

Products without a model get an automatic one in the 3D view. To make a real
one, add an entry to `site/models.js` under the product's id. A model is a list
of parts built from basic shapes. Each part names the good it is made of, where
it sits, and how far it moves when exploded. The comment at the top of the file
lists every field, and the `split()` helper turns one block into slices, one per
ingredient, for foods. Check it with `node tests/smoke.js`.
