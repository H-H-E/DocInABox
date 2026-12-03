# Technical specification

Version 0.1.0 · 3 December 2026 · synthetic software research only.

## 1. Objective and scope

The long-term objective is accessible, offline clinical decision support for supervised use where connectivity, electricity, hardware, and professional resources are limited. This release establishes a reproducible engineering substrate and a deliberately narrow source pack. It does not attempt to replace the content governance, representative data, real-device studies, and clinical oversight needed to justify deployment.

The first task is a structured handoff from an invented case. Interview mode presents one plain-language question at a time. Clinical view exposes all recorded states and their limitations. Reference mode offers original educational summaries without running a neural model. Device view describes storage, cache readiness, and the optional model explicitly.

There is no app registration, patient database, remote inference, billing flow, prescription generator, diagnostic confidence meter, or hidden telemetry. Optional initial model acquisition through the gated provider uses an authorized individual's read token; subsequent inference uses the installed local file. No real patient information is appropriate for the prototype.

## 2. Architecture

```mermaid
flowchart TD
  UI["Interview and clinical views"] --> History["Explicit structured findings"]
  History --> Rules["Independent safety rules"]
  History --> Retrieve["Local source-linked retrieval"]
  Rules --> Control["Interview controller"]
  Retrieve --> Control
  Control --> Question["Next question or handoff"]
  Question --> UI
  Rules --> Handoff["Deterministic handoff"]
  Retrieve --> Handoff
  History --> Worker["Optional local model worker"]
  Retrieve --> Worker
  Worker --> Validate["Strict identifier validation"]
  Validate --> Draft["Separate research draft"]
```

The independent rules engine has no model dependency. A failed model cannot prevent reference retrieval, block the emergency notice, erase unknowns, or change disposition. The model output has no executable tool surface. The UI renders escaped text; it does not execute model-generated HTML, JavaScript, SQL, medical calculations, or links.

### Module boundaries

| Module | Responsibility | Inputs and invariants |
|---|---|---|
| `core/types.ts`, `schema.ts` | Data contracts and validation | Unknown fields in imported sessions and model schemas fail closed. |
| `core/knowledge.ts` | Provenance checks, token normalization, lexical retrieval and feature matching | Only bundled condition/source IDs can appear. Matching counts are not probabilities. |
| `core/safety.ts` | Emergency, population scope, conflicting-history and review checks | Positive or conflicting emergency answers dominate. Missing answers never count as absent. |
| `core/interview.ts` | Immutable session updates, question order and analysis | Safety/context questions precede heuristic discrimination. Uncertain answers are recorded once rather than repeatedly demanded. |
| `core/handoff.ts` | Transparent text report | Includes recorded states, source versions, limitations, and resource constraints. |
| `core/storage.ts` | Optional local synthetic-session storage | Explicit save, schema validation on restore, no upload, no encryption claim. |
| `core/integrity.ts` | Signed pack verification | Trusted key supplied independently; size, hash, signature, version and pack identity verified before parsing/acceptance. |
| `inference/` | Pinned checkpoint catalog, verified OPFS installation, worker lifecycle and constrained local inference | Provider token stays in memory for explicit acquisition only. No remote inference, implicit mock, unsupported citation, or generated disposition. |
| `ui/` | Interview, clinical, reference, device views | Escaped interpolation, visible research status, labels, focus management, responsive touch controls. |
| `scripts/build-offline.mjs` | Reproducible app asset manifest and service worker | Cache only approved static GET resources; no session POST requests or user data caching. |

## 3. Technology choice and evidence

TypeScript with Vite and native DOM components was selected for a small static deliverable, few moving parts, and isolated testable domain functions. A framework is not required for four views and one local session. Zod validates external and model-facing contracts. IndexedDB supplies an explicit saved-session store; the compact reference pack is bundled JSON and does not require a database engine at runtime.

The representation experiment in `scripts/compare-storage.py` preserves all knowledge fields in both compact JSON and a SQLite JSON-plus-FTS5 representation. With eight records, JSON uses fewer bytes and has less startup machinery. Exact measurements, host information and limits are recorded in `evaluation/results/storage-comparison.json`. The lexical and FTS query semantics differ, and the microbenchmark is not evidence that lexical search scales better or retrieves better on a larger medical corpus.

SQLite WASM/OPFS becomes a candidate when measured corpus size, query complexity, or update needs justify it. It is not added to make an eight-record pack appear more sophisticated. A tiny symptom matrix is useful as an index, but cannot replace citations, qualifiers, referral requirements, examinations or tests. A Bayesian network is inappropriate until reviewed priors and conditional probabilities exist. An embedding model brings download, memory and multilingual validation costs that cannot be justified by this seed corpus. See the representation and licensing analysis for the larger-corpus experiment design.

The runtime decision is more specific: the verified MedGemma 2 E4B checkpoint has an official LiteRT-LM browser path. Architecture support in Transformers.js, WebLLM or ONNX Runtime Web does not establish that the same checkpoint will execute correctly. The chosen adapter pins `@litert-lm/core@0.20.1`, loads same-origin runtime assets, and accepts a verified installed local file. The catalog pins the generic checkpoint's repository revision, exact byte length and payload SHA-256 from the public provider API. Runtime alternatives, native measurements, model terms and browser caveats are documented separately with primary sources. No runtime was chosen on invented device performance.

## 4. Data and schema

### Finding semantics

| State | Meaning | Consequence |
|---|---|---|
| `present` | The respondent explicitly affirms the finding. | May trigger a rule or support a reference match. |
| `absent` | The respondent explicitly denies the finding. | Recorded as absent; not assumed to exclude a disease. |
| `unknown` | The respondent was asked but cannot answer. | Remains unresolved; blocks complete safety information. |
| `conflict` | Accounts or observations disagree. | Preserved, with conservative escalation for emergency findings. |
| `unreported` | No answer has been recorded. | No negative evidence; appears as missing in the handoff. |

A Session contains a generated case ID, timestamps, locale, resource setting, a bounded synthetic free-text concern, notes, and structured findings with origin metadata. It is explicitly marked `synthetic: true`. There is no name, date of birth, contact identifier or clinical-record linkage. This is not a de-identification guarantee: users can type identifying information into any text field, which is why real data is disallowed.

A KnowledgePack contains schema version, stable identity, semantic version, generation date, scope, rights statement, review state, source records and condition records. Each condition preserves names/synonyms, summary, typical/atypical presentations, onset, risk factors, supporting/contrary finding IDs, alternatives, warning signs, examination needs, tests, referral, geographic qualifiers and source/evidence metadata. Empty values stay explicitly unspecified; missing epidemiology is not completed by a model.

No negative likelihood ratios exist in the seed pack. Its contrary-finding arrays are empty rather than improvised. Direct conflicts in the collected history are still detected. Measurements such as vital signs are not accepted in this release, so physiological plausibility checks are not claimed. Adding measurements requires units, acceptable ranges, device provenance, error handling, source review and dedicated tests.

### Ingestion and provenance

1. A human author writes short original factual summaries, retaining source URLs, dates, rights notes and uncertainty.
2. The ingestion script checks identifiers, provenance references, permitted schema state and the 10 MB budget.
3. The application applies strict Zod validation and cross-reference checks.
4. Compilation produces deterministic minified JSON, gzip, a SHA-256 manifest and measured size report.
5. Source changes are reviewed as code/content diffs. A changed source date does not mark an authored record clinically approved.
6. A future release board signs reviewed packs with an operational key. The supplied signing/verifying primitives do not create that governance, and the app does not automatically activate external packs.

## 5. Interview and reasoning

The initial six warning-sign questions and four population-scope questions are mandatory. Any explicitly present or conflicting emergency signal interrupts interview progression. Population exclusions, direct contradictions, selected review findings, and relevant exposure with fever require human assessment. The clinical view always permits correcting the recorded history; changing a report is an explicit user action, not a model inference.

After safety/context collection, remaining questions are ordered using disagreement among matched records. If `p` is the fraction of candidate records listing a finding, the priority is `4p(1-p)` with a tiny deterministic coverage tie-breaker. Here `p` is a count over a finite reference set. It is not a disease prior, a response probability or an expected-information-gain estimate.

This heuristic is a testable starting point. A Bayesian expected-information-gain policy needs independently validated conditional distributions, meaningful costs for missed emergencies, calibrated posterior estimates, and a justified stopping threshold. None are inferred from model confidence. The first release permits handoff at any point and does not falsely label a short interview clinically sufficient. When all questions have been answered, unresolved answers remain unresolved.

Text normalization handles Unicode and case before lexical matching. Free-text concerns are search cues and unassessed notes, not an autonomous symptom-extraction or emergency-detection channel. A future extraction model must produce proposals that a user explicitly confirms; it must not silently write history states.

The candidate score is a transparent combination of affirmative feature count and bounded lexical overlap. It is not calibrated, and the eight-record set is far too narrow to support diagnosis. Patient view does not expose a frightening ranked disease list; clinical view shows source-linked research considerations with supporting and missing information. No dangerous condition is excluded using prevalence.

## 6. Optional neural integration

The catalog accepts `medgemma-2-e4b-it.litertlm` at revision `077ef7b1dcf9f25bc846966d45fbe7f9264a3ddc`: exactly 4,692,606,976 bytes with SHA-256 `559f7104cf562b26d201019879ab3f122b5566817915bdb3b86099c3e6f4d793`. These values came from the [public model API](https://huggingface.co/api/models/litert-community/medgemma-2-e4b-it-litert-lm?blobs=true) on 3 December 2026. The installer does not accept arbitrary checkpoints through a user-entered checksum.

An installation worker streams an explicit provider download or official-file import into OPFS, with bounded memory use and full length/digest checks before recording a completed installation. Partial downloads remain unusable until complete. Resume validates the HTTP range before appending, and no token is saved with partial state. The provider requires individual account access while gated; the token exists only in memory for the active acquisition request. A provisioner can also use `npm run provision:model` to prepare an ignored, verified same-origin model and manifest. Downloading and loading into the GPU are separate user actions; neither occurs automatically at startup. See [model installation](model-installation.md).

MedGemma inference runs in a dedicated worker so the UI and deterministic rules remain responsive. The installed local file is hashed in bounded chunks before loading. Where persistent storage is unavailable, Device permits a direct official-file load with the same fixed size and digest checks; that fallback requires file reselection after reload. No model weights are committed to Git or silently fetched. The checksum proves equality to the publisher-derived artifact pinned by this app release; it is not clinical validation, a signed publisher attestation, or proof that a particular GPU can run the model.

The model prompt contains structured synthetic findings, allowed identifiers and bounded source information. Raw complaint and notes are excluded, so they cannot introduce instructions. The output schema accepts only organization of known finding identifiers, allowed reference identifiers and an explicit abstention field. Additional prose, tools, diagnoses, prescriptions, made-up citations, dropped findings or missing required safety references cause rejection. All user-visible prose and finding states are rendered from local records after validation.

The initialization/generation deadlines and worker teardown protect reference usability. Out-of-memory and unsupported runtime errors are failures with an intact fallback, not occasions to substitute a mock. An explicit mock exists only for tests. A session revision guard discards any draft that finishes after the user changes cases or findings.

This deliberately constrained neural role may provide no useful advantage over a deterministic handoff. That is an open empirical question. The adapter remains optional until a controlled comparison demonstrates benefit. A larger role, including candidate reordering or proposed follow-up questions, requires separate evaluation and must never modify the independent safety result.

## 7. Offline operation and distribution

The production service worker installs a versioned app shell and validates actual asset bytes against generated hashes. Once installation succeeds it controls the app and serves the cached reference workspace offline. Runtime WASM variants are excluded from the initial shell; only a requested variant is cached after integrity verification. Model weights are stored separately in OPFS and are not copied into the reference Cache Storage. A completed local installation can be loaded after reload without selecting the original file again.

The CSP permits same-origin app/runtime resources, required local worker/WebAssembly behavior, and explicit Hugging Face/CDN connections for initial model acquisition. Provider requests carry file-access authentication, not session findings, clinical notes, prompts or outputs. Inference remains local. A same-origin provisioned model avoids browser provider authentication, subject to model distribution rights. The current host configuration and [Hugging Face's published host list](https://huggingface.co/.well-known/meta.json) must remain consistent.

Service workers require HTTPS or localhost. A USB file copy alone is not an installable offline PWA. A provisioner can distribute a built directory, serve it on localhost or a trusted HTTPS origin, install it once, and verify disconnected operation. A local LAN HTTP address does not satisfy the secure-context requirement. The deployment guide distinguishes local static bootstrap from any remote server or inference dependency.

Browser storage can be evicted; there is no guarantee of retention when device storage is exhausted. Explicit save/restore and exports provide recovery for synthetic data; retain a legitimately acquired source file for model recovery. Unloading inference, deleting the OPFS model and deleting a saved practice case are separate operations. Reports remain plain text and source links need connectivity to open originals. No app update should be interpreted as clinical approval.

## 8. Resource settings and languages

The implemented settings are urban primary care, rural community, humanitarian field clinic, and no laboratory access. They contextualize the handoff; they do not change warning-sign thresholds or lower recommended urgency. Actual availability of a test or referral destination has not been verified. There is no invented local prevalence.

Regional packs need separate evidence, a maintained referral directory, language review, appropriate permissions, regional approval and an expiration policy. They are a roadmap item. The architecture supports stable identifiers and replaceable records, but the seed pack is not represented as a globally complete or region-adapted guideline.

English is the primary authoring language. Arabic navigation/question text is an unreviewed draft with RTL presentation. English evidence records remain visible as English. Neither translated labels nor a multilingual foundation model establish safe low-resource-language performance.

## 9. Validation and release criteria

Engineering gates include strict compilation, reproducible ingestion, dangerous-state invariants, prompt/identifier rejection, signature and replay tests, installer corruption/range/failure handling, app startup, mobile overflow, offline reload, local save/restore/delete and browser error monitoring. Actual results are retained with caveats. Public provider metadata and an anonymous `401 GatedRepo` response were verified; a successful authenticated MedGemma transfer and actual GPU inference were not executed during this implementation. Installer code and mock transport tests do not substitute for those missing measurements.

Clinical gates are separate: independent content/rule review; representative licensed cases; preregistered comparisons; adjudicated undertriage and emergency misses; subgroup and language evaluation; cold/warm device measurements; prospective silent study; supervised feasibility; regulatory determination; and controlled rollout with rollback and incident handling. Full definitions and owners are in the risk register and validation roadmap.

The requested A–E ablations remain distinct. This build can execute the deterministic reference arm on authored software fixtures and compare question ordering. Model-only, conventional RAG, structured-model, and complete hybrid clinical comparisons are marked not run. Model absence must not become a perfect score, an assumed clinical benefit, or fabricated latency.

## 10. Hypotheses and next experiments

| Hypothesis | Next falsifiable experiment | Decision consequence |
|---|---|---|
| Independent rules reduce scripted override failures | Adversarial/history-state mutation suite and independent scenario review | Reject any release with a rule-downgrade path. |
| A small curated corpus can serve useful narrow tasks | Define a task denominator with clinicians and measure missing knowledge | Expand only after source and rights review; no unsupported 80% claim. |
| Adaptive questions reduce burden | Compare against a justified fixed questionnaire on blinded, independently reviewed cases | Keep the heuristic only if questions fall without increased omissions. |
| Neural drafts improve handoff quality | Blinded review of deterministic vs constrained-model handoffs with time and error measures | Remove the optional model from the task if it adds no measured benefit. |
| Offline reliability survives real disruptions | Reboot, cache eviction, storage-full, power loss and browser-update tests on target devices | Specify supported hardware/browser combinations from observed results. |
| Quantized E4B is useful on edge devices | Paired full-precision/quantized clinical and device study | Report changes in safety-relevant errors, not only throughput. |

The smallest system with independently demonstrated utility remains the goal. The first release supplies an honest starting point for those demonstrations.
