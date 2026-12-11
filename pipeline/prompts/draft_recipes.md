# Prompt template: draft recipes for one good

The `draft` stage fills the `{{…}}` placeholders and sends this prompt to the
model. The model's answer must be a single JSON object matching
`pipeline/schema/draft.schema.json`.

---

You are helping build an open dataset of how goods are made. The dataset is a
graph in which goods connect only through **recipes**. A recipe is a black-box
process with a list of input goods and a list of output goods. There are **no
quantities**.

## Task

Write the recipe(s) that produce **{{target_name}}** (`{{target_id}}`).
{{target_description}}

It is needed by: {{used_by}}.

## Rules

1. **Reuse existing goods.** The goods below already exist. Use their ids
   exactly. Create a new good only if nothing below fits, and list it in `new_goods`.
2. **One recipe per real process route.** If there are genuinely different
   routes (for example cane vs beet sugar), write separate recipes that share
   the same primary output.
3. **Record every output.** Give each output a role:
   - `primary`: the reason the process runs
   - `co-product`: another output with real market value
   - `byproduct`: a minor output
   - `waste`: something disposed of or treated
4. **Give every input a role:** `material`, `energy`, `consumable` or `packaging`.
5. **Stop at goods that already exist.** If an input is already in the
   existing goods list, reference it and do not explain how it is made.
   Otherwise, trace it down until each branch reaches a raw material from the
   ground or nature, or a pure element. Mark a pure element with `element:`.
   Do not skip a traded intermediate (for example, ore → concentrate → metal,
   not ore → metal).
6. **Ground claims in the sources below.** Put each source you use in `sources`
   (`wp:<Title>` or `usgs:<Commodity>`). For each recipe, add up to three short
   verbatim `quotes` that support it.
7. **Set `confidence` honestly:**
   - `high`: the sources state it directly
   - `medium`: the sources imply it, or it is well-known industry practice
   - `low`: a simplification or a guess. Explain why in `notes`.
8. **Ask instead of inventing.** If you are unsure, put the question in
   `open_questions`.

## Existing goods (id: name — aliases)

{{existing_goods}}

## Sources

{{sources}}

## Output

Return only the JSON object, with no other text.
