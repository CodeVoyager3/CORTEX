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

## Rename test

The accuracy figures on the website and in the main README come from this test, run on public projects that were not used while building the analysis.

1. Pick functions, methods and classes at random from the library's own code, 40 per project for Python, C and C++. The name has to appear in at least one other file.
2. Rename the definition, and its prototype in C and C++, but none of the places that use it.
3. Find the files that broke. Each language has a judge that Cortex doesn't use itself:
   - **TypeScript:** the files that stop compiling.
   - **Python:** new errors from `mypy --check-untyped-defs`, plus files seen calling the function while the project's own tests ran.
   - **C, C++:** the files `clang` no longer accepts, with the project's real build settings and system headers.
4. Compare them with the files Cortex lists as direct dependents. Files that never mention the renamed name, and only fail because something else did, are left out. So are files the judge didn't check.

| Language | Project | Broke | Listed | Of all files listed, how many broke |
|---|---|---|---|---|
| Python | Starlette 0.38.6 | 104 | 101 | 94% |
| Python | Werkzeug 3.0.4 | 62 | 56 | 90% |
| Python | Rich 13.8.1 | 71 | 70 | 90% |
| **Python** | | **237** | **227 (96%)** | **92%** |
| **C** | libuv 1.48.0 | **156** | **156 (100%)** | **89%** |
| C++ | glog 0.7.1 | 45 | 32 | 89% |
| C++ | Box2D 2.4.2 | 50 | 50 | 63% |
| C++ | Catch2 3.7.1 | 49 | 42 | 70% |
| **C++** | | **144** | **124 (86%)** | **70%** |

TypeScript was measured earlier on four libraries: 129 files broke and 120 of them had been listed (93%).

A listed file that didn't break isn't always a mistake. In Box2D most of them only pass a pointer to the renamed class along, which still compiles.

## Real breakages

[`real-breakages/cases.csv`](real-breakages/cases.csv) has 77 changes to well-known Python projects that broke something, with links to each change and its fix, where it broke, and what Cortex listed. The [case study](../../docs/case-study.md) explains how they were chosen and what they show.
