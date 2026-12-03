# Evaluation: what was measured and what was not

## Evidence levels

This repository separates **software invariants**, **authored fixture behavior**, **runtime measurements**, and **clinical utility**. Passing one level does not validate another. The supplied eight-condition reference set and eighteen fixtures were written together and are not an independent medical benchmark.

The test command checks rule precedence, all six emergency flags, conflicts and unknowns, high-risk scope gates, resource/language invariance, finite interview progression, source identity, schema boundaries, output injection rejection, exact preservation of structured findings, streaming checksums, signed-pack integrity, wrong-key rejection and downgrade rejection. See the test sources for the exact assertions.

## Reproduce

```sh
npm ci
npm test
npm run test:provision
npm run build
npm run evaluate
npm run bench
python scripts/compare-storage.py
npx playwright install chromium
npm run test:browser
```

Browser tests run the production build rather than the dev server, because offline caching and deployment CSP need to be tested. For an already installed Chromium, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to its absolute executable path. Container launch arguments can be provided as a JSON array through `PLAYWRIGHT_CONTAINER_ARGS`; they are used only by the test runner, not the app.

The model installer has a separate production-built browser harness that uses small synthetic binary fixtures with known hashes. It exercises the real dedicated worker and OPFS store, including saved-file recovery after reload, pause/resume, rejected corruption and provider errors. These fixture transfers do not load MedGemma or measure a multi-gigabyte authenticated download. The Python provisioner tests use local in-memory responses and temporary directories to verify range handling, redirect credential stripping and publication only after size/hash checks. They require Python 3.8+ and make no network requests.

## Generated outputs

| File | Meaning | Limits |
|---|---|---|
| `knowledge-size.json` | Actual JSON and gzip bytes, record/source/question counts | No clinical-coverage percentage. |
| `storage-comparison.json` | Same-field JSON vs SQLite/FTS storage and host-side microtiming | Eight records; substring and FTS token semantics differ; no browser-WASM startup measurement. |
| `fixtures.json` | Per-case expected/actual policy states, record-matching checks, ablation availability | Circular software fixtures; no estimate of clinical sensitivity or safety. |
| `reference-benchmark.json` | 300 reference-engine iterations, median/p95 and actual build-host details | Not an Android benchmark, not model inference, and not peak device memory. |
| `build-size.json` | Actual uncompressed core and optional runtime bytes | Excludes source maps and HTTP compression; model weights absent. |
| `browser-tests.json` | Playwright results for the production UI | Browser simulation is not field reliability or device certification. |

The app's Device view can run the same reference microbenchmark on a real target device. Copy the result alongside OS/browser version, power state, thermal state and repeated runs. Without those measurements, device claims stay unknown.

## Question-order comparison

The evaluator replays each scripted emergency case with two policies: mandatory warning signs first, and a comparator that asks symptoms then context then emergency questions. It counts questions until the first explicitly scripted emergency finding. This shows the mechanical consequence of order. It does not establish optimal questioning, superiority to an actual clinical questionnaire, completeness of history, or a reduction in medical errors. The comparator is intentionally named and specified so the result cannot be mistaken for a clinical trial.

For adaptive discrimination, collect a separately reviewed case set, designate clinically important missing data, and compare a fixed baseline with the proposed question utility under the same stopping rule. Score omissions and reviewer-rated handoff quality as well as question count. An interview that asks fewer questions by neglecting important uncertainty has failed.

## A–E ablation status

| Requested arm | This release |
|---|---|
| A. MedGemma alone | Not run. No weights were acquired or inference performed. |
| B. Deterministic database alone | Reference engine exercised on authored software fixtures. Clinical performance unknown. |
| C. MedGemma with conventional RAG | Not run. No licensed independent evaluation set or model execution. |
| D. MedGemma with structured reasoning | Optional integration implemented, but no model experiment performed. |
| E. Complete hybrid with adaptive interview and safety | Controller and safety components tested; full model comparison not run. |

The future experiment must use the same cases, permitted source corpus, model version, prompt budget, output constraints and blinded outcome definitions across arms. Include latency, memory, energy and questions per case in addition to error measures. Track human time required to correct a draft; a model that produces more work has not helped.

## Deliberately null measurements

Clinical sensitivity/specificity, undertriage/overtriage, calibration, real model hallucination frequency, claim-level citation correctness, demographic fairness, multilingual accuracy, quantization degradation, model cold/warm initialization, time to first token, peak GPU/RAM, and energy are unmeasured. Values are null or marked not run, never assumed to be zero.

The adapter exposes real runtime metrics only after a successful model invocation. Its schema validation means an output satisfies the identifier contract. It does not mean the model's reasoning, citation choice or clinical interpretation is correct. Because facts and wording are rendered deterministically, the initial role is intentionally limited. Its benefit still needs a controlled study.

## Research denominator

The claim that a small database could cover 80% of useful primary-care knowledge is not established. Define the clinical task distribution, geography, age/risk groups, language, essential decision criteria and source-coverage denominator before measuring it. Database bytes and record count are not a medical-coverage metric. Nor is a benchmark advantage over a general model proof of safe remote practice.

See the risk register and clinical roadmap for independent review, locked evaluation, silent prospective study and supervised validation gates.
