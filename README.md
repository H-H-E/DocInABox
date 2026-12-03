# DocInABox

**Offline medical intelligence research, with a useful reference mode before a model is loaded.**

DocInABox is a working, local-first PWA for testing structured history collection, independent warning-sign rules, source-linked reference retrieval, and portable handoffs. It includes an optional, real LiteRT-LM adapter and a persistent installer for the official MedGemma 2 E4B checkpoint.

**This first release is for invented cases and software research only. It is not a validated medical device, a diagnostic service, a treatment recommender, or a substitute for clinical care. No real patient data should be entered.** The model, reference records, rules, and draft Arabic text have not undergone independent clinical validation.

## Run it

Requires Node.js 22.12+ (tested with Node 24).

```sh
npm ci
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
```

Open `http://127.0.0.1:4173`, wait for the Device view to confirm the app cache, then test with the network disconnected. The production build includes a service worker; development mode deliberately does not install one.

For development:

```sh
npm run dev -- --host 127.0.0.1
```

The reference app needs no account, cloud inference endpoint, API key, or subscription. The optional model's initial acquisition is a separate, gated provider workflow.

## What is implemented

| Area | Working behavior |
|---|---|
| Interview | One question at a time, mandatory warning signs first, then a transparent question-selection heuristic. Present, absent, unknown, conflicting, and unreported remain distinct. |
| Independent safety | Deterministic escalation and out-of-scope gates that cannot be overridden by a model or lower resource availability. |
| Clinical review | Supporting and missing findings, explicitly limited contrary evidence, source-linked records, editable structured history, editable text handoff and export. |
| Reference | Eight original educational records, eleven primary sources, local lexical search, no invented disease probabilities. |
| Offline operation | Versioned, checksum-verified app assets; reference functionality survives network loss and model failure. |
| Local storage | Optional IndexedDB save/restore/delete for a single synthetic session. No automatic upload or analytics. Storage is not encrypted by the app. |
| MedGemma integration | Pinned official checkpoint; explicit download or file import into browser storage; resumable downloads; streaming SHA-256 verification; local reuse after reload; dedicated inference worker, bounded execution, strict output validation and deterministic rendering of facts. |
| Multilingual interface | English and clearly labeled draft Arabic question/navigation text. The clinical reference content remains English. |
| Evaluation | Automated invariants, eighteen authored synthetic fixtures, explicit A–E ablation availability, storage comparison, reference-engine timing, browser regression tests. |
| Update primitives | Ed25519 signature verification, trusted-key allowlist, size limits, identity matching, corruption detection, replay/downgrade rejection. Production trust roots and activation UI are not supplied. |

## Optional MedGemma

The official MedGemma 2 E4B browser path is an **early preview**. The published `.litertlm` checkpoint is approximately **4.69 GB**. Google describes a capable-device target, including **12 GB+ phones**; this is not a proven low-cost-phone solution. See [the verified runtime research](docs/research/model-and-runtime.md) and [Google's model guide](https://developers.google.com/edge/litert-lm/models/medgemma-2).

1. Open the [official LiteRT model repository](https://huggingface.co/litert-community/medgemma-2-e4b-it-litert-lm) and accept the applicable HAI-DEF terms through your own Hugging Face account. Provider access is currently gated.
2. In Device, install MedGemma using a read-only Hugging Face token, or import an already acquired official `.litertlm` file. The token is used only for that download and is not saved. A provisioner can also run `npm run provision:model` to prepare a verified same-origin copy; see the [installation guide](docs/model-installation.md).
3. The installer checks the exact file size and published SHA-256, then keeps the model in origin-private browser storage (OPFS). Interrupted downloads can be resumed. An installed copy can be loaded after reload without selecting the source file again. A direct local-file load is also available when browser storage is unsupported or too full for a second copy; it requires reselection after reload. Downloading and GPU loading each require an explicit action.
4. Load the installed model in a WebGPU-capable browser, then use the optional constrained draft from Clinical view. Runtime files are same-origin and cached on demand. The model may organize already recorded finding IDs and reference IDs; it cannot add diagnoses, prescriptions, missing facts, URLs, or a new disposition.

The catalog pins revision `077ef7b1dcf9f25bc846966d45fbe7f9264a3ddc`, exactly **4,692,606,976 bytes**, and SHA-256 `559f7104cf562b26d201019879ab3f122b5566817915bdb3b86099c3e6f4d793`, obtained from the [public publisher metadata](https://huggingface.co/api/models/litert-community/medgemma-2-e4b-it-litert-lm?blobs=true) on 3 December 2026. The Tensor G6 variant is a different artifact and is not accepted by this catalog.

**No MedGemma weights were downloaded and no model inference was performed during this implementation.** Public metadata and an unauthenticated access check were verified; the latter returned `401 GatedRepo`. The adapter, installer and validation boundary are code capabilities, not evidence of successful authenticated transfer, real-device loading, clinical benefit or measured inference performance. The explicit mock adapter is for tests and never substitutes silently for the real model.

Model weights and tokens are excluded from Git. The app does not accept provider terms, register an account, automatically update weights, or silently initialize the GPU. Browser storage can be evicted, so retain a legitimately acquired source file when offline recovery matters. The reference app remains useful independently of model installation.

## Verification

```sh
npm test                 # Safety, schema, injection, inference contract, signatures
npm run test:provision   # Python 3.8+: download integrity and credential boundaries
npm run build            # Ingest, prepare optional runtime, typecheck, build, offline manifest
npm run evaluate         # Authored-fixture policy checks; no clinical performance claim
npm run bench            # Build-host reference-engine timing
python scripts/compare-storage.py
npx playwright install chromium
npm run test:browser      # Production UI and installer: offline reload, OPFS, resume, corruption
```

Measured results and their limitations live in [evaluation/results](evaluation/results) and [the evaluation notes](docs/evaluation.md). Passing fixtures is evidence about implementation behavior. It is not evidence that an unreviewed medical system is safe.

## Documentation

- [Technical specification and architecture](docs/TECHNICAL_SPEC.md)
- [Offline installation, distribution and deployment](docs/offline-and-deployment.md)
- [MedGemma installation and provisioning](docs/model-installation.md)
- [MedGemma and browser-runtime research](docs/research/model-and-runtime.md)
- [Knowledge design, sources and licensing](docs/research/knowledge-and-licensing.md)
- [Clinical safety boundary](docs/clinical-safety.md)
- [Risk register](docs/risk-register.md)
- [Clinical validation roadmap](docs/validation-roadmap.md)
- [UX decisions and untested assumptions](docs/ux.md)
- [Original project brief](docs/PROJECT_BRIEF.md)
- [Third-party notices and project licensing status](NOTICE.md)

## Research question

Can a compact, source-governed hybrid improve narrowly defined assessment and handoff tasks over a larger general model or a simpler reference tool? This repository makes that question executable. It does not claim the answer is already yes, nor that eight records represent a meaningful percentage of primary-care knowledge.
