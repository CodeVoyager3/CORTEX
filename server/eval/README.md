# PR Impact Evaluation Harness

Score ~20 real pull requests by hand to measure CORTEX's actual blast-radius **Precision**, **Recall**, and **F1** (split by `ts-morph`, `pyright`, `clangd` and `basic`).

## How to run

1. Copy the template:
   ```bash
   cp server/eval/dataset.example.json server/eval/dataset.json
   ```
2. For each PR:
   - List the files that actually depend on the changed code in `expectedImpactedFiles`.
   - Copy the files CORTEX reported in its PR comment into `predictedImpactedFiles`.
   - Set `resolution` to `"ts-morph"` (TS/JS), `"pyright"` (Python), `"clangd"` (C++) or `"basic"` (marked so in the comment).
3. Run the scorer:
   ```bash
   npm --prefix server run eval
   ```
