# pipeline/

This folder is a scaffold for an LLM-assisted way to grow the dataset: a model
drafts recipes from fetched sources, and a person approves them before they
reach `data/`.

See **[docs/PIPELINE.md](../docs/PIPELINE.md)** for the design.

| Path | What |
|---|---|
| `pipeline.py` | CLI: `queue` works; `gather`, `draft`, `check`, `review` and `merge` are documented stubs |
| `config.yaml` | Model id and thresholds |
| `prompts/draft_recipes.md` | Prompt template for the draft stage |
| `schema/draft.schema.json` | The JSON the model must return |
| `examples/` | An example draft file |
| `drafts/` | Work in progress, one YAML file per target good |

Try the part that works:

```bash
python3 pipeline/pipeline.py queue --limit 15
```
