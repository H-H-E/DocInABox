# Model and browser runtime evidence

Evidence checked: 3 December 2026. This is a research prototype, not a clinically validated device. The observations below describe upstream documentation and this project's engineering choices separately. No MedGemma inference or physical-device benchmark was completed during this implementation.

## Decision

Use the deterministic reference/interview path as the default. Add MedGemma 2 E4B as an optional, worker-isolated LiteRT-LM adapter with a verified local installation. The user can download the pinned checkpoint or import its official file into origin-private browser storage. Keep installation, model loading, generation, and failure completely outside the emergency rules engine. Do not require a language model, account, remote API, embedding model, or medical record upload to use the basic application.

This is a provisional engineering choice based on an explicit upstream browser path and artifact availability. It is **not** a claim that LiteRT-LM is the fastest runtime: comparable target-device measurements are still absent. Preserve the adapter boundary so the winner of an eventual controlled comparison can replace it.

## What was verified

| Question | Observation | Evidence |
| --- | --- | --- |
| Does MedGemma 2 E4B exist? | Yes. Google's current MedGemma pages were updated on 3 December 2026. Search snippets initially still described 1.5; the live model card describes 2.0.0. | [R1], [R2] |
| Is E4B a conventional 4-billion-total-parameter model? | No. The card distinguishes approximately 8 billion total parameters, including per-layer embeddings, from 4.5 billion effective parameters. | [R2] |
| Is there an official browser route? | Yes. Google's MedGemma 2 LiteRT-LM guide includes an **early-preview WebGPU JavaScript** example for this specific model. This is stronger evidence than merely recognizing a compatible base architecture. | [R3] |
| Is there a preconverted checkpoint? | The generic artifact is `medgemma-2-e4b-it.litertlm`, exactly 4,692,606,976 bytes, in `litert-community/medgemma-2-e4b-it-litert-lm`. A separate Google Tensor G6 artifact is 6,095,038,704 bytes. | [R4], [R19] |
| Is an immutable identity available? | Yes. Revision `077ef7b1dcf9f25bc846966d45fbe7f9264a3ddc`; generic payload SHA-256 `559f7104cf562b26d201019879ab3f122b5566817915bdb3b86099c3e6f4d793`. Both were read from the public model API on 3 December 2026. | [R19] |
| Can it be downloaded anonymously? | No. The API reports `gated: "auto"`; an unauthenticated HEAD to the pinned file returned `401 GatedRepo`. Access requires an authorized individual account and authentication. The app does not accept the terms for users. | [R19], [R20]; HTTP probe |
| Does the provider permit browser fetches? | The pinned URL's OPTIONS response allowed the supplied localhost Origin and GET with `authorization,range`. A separate public file's one-byte ranged GET returned `206` from `us.aws.cdn.hf.co` with wildcard CORS and exposed response headers. The authenticated MedGemma CDN path remains untested. | HTTP probes; [R22] |
| Which runtime version? | The model-specific guide requires LiteRT-LM 0.20.1 or newer. `npm view @litert-lm/core version --json` returned `0.20.1` during this work. Pin the package and lockfile used for a release. | [R3], [R5] |
| Does this project prove execution? | No. The authenticated model download and a compatible physical GPU were not available for an inference run. Runtime integration must not be presented as a successfully executed model. | Implementation record |

The model card reports new tool-use and grounding capabilities, but also warns that grounding can still fail, converted weights need separate validation, and outputs are preliminary. Its evaluations are primarily English. General multilingual capability therefore does not establish reliable clinical performance in a target language. [R2]

## Memory is the real accessibility constraint

The upstream deployment table estimates roughly 4–5 GB inference memory for mixed-precision E4B and recommends 12 GB or more total hardware memory. The full-precision E4B reference is approximately 18 GB inference memory with 24 GB or more recommended hardware memory. [R6]

The LiteRT-LM guide additionally recommends at least 8 GB dedicated VRAM for discrete GPUs, a short context rather than the architecture's maximum, and an 8,192-token initial configuration. It describes mixed INT4/INT8 post-training quantization. [R3]

Do not interpret these as a browser memory guarantee. GPU driver allocations, shader compilation, temporary buffers, the host browser, and an operating system all consume memory. A 4 GB GPU or inexpensive 4–6 GB phone should start in reference mode. An 8 GB laptop also needs direct measurement before model enablement. Raspberry Pi-class operation is a reference-mode target until a specific browser/board combination is measured.

Recommended product tiers are design proposals, not measured minimum requirements:

| Tier | Behavior | Promotion criterion |
| --- | --- | --- |
| Reference | Structured intake, local evidence, safety screening, synthetic simulation, portable handoff | Normal browser, successful app/knowledge cache installation |
| Optional model | Reference path plus locally loaded text synthesis | WebGPU adapter obtained, enough storage, exact approved artifact, successful smoke test and workload benchmark |
| Native research | Same cases evaluated through native LiteRT-LM for comparison | Separately provisioned native runner; not described as browser-only operation |

If loading fails or the GPU disappears, keep the reference interface usable, release the worker, report the actual error, and preserve the structured interview in memory. Never make the emergency banner await model readiness.

## Integration contract

The Web API accepts a local `File`/`Blob` or `ReadableStream`, not only a remote URL. It exposes conversation creation, streaming, cancellation, resource deletion, and runtime benchmarking information. `loadLiteRtLm()` accepts a directory containing self-hosted runtime binaries. [R7]

Recommended constraints for this application's adapter:

1. Load JS and WASM from the same origin. Do not leave a CDN URL inside an otherwise offline application.
2. Install the known official checkpoint into OPFS by explicit download or local import, then load its verified local file. Where persistent storage is unavailable, allow a direct official-file load with the same pinned checks and require reselection after reload. The download token exists only in memory for the active provider request. Do not embed Hugging Face credentials in source, manifests, persistent browser storage or exports.
3. Verify the exact byte length and SHA-256 against the publisher-derived, revision-pinned catalog before completing installation. Equality to a trusted app catalog is distinct from a separately signed publisher attestation, clinical validation or an update trust policy. Production packs still need an independently governed signing key, revocation policy, and signed manifest.
4. Start with a small prompt budget and bounded output. Treat context exhaustion and timeouts as ordinary failures with abstention.
5. Keep model output in a draft-only channel. Parse a strict schema, reject unknown condition/source identifiers, and require the clinician to verify every assertion against retrieved evidence.
6. Never execute model-generated Python, SQL, URLs, or native tool calls. This prototype has no need for such powers. Normal app code selects the approved local evidence and performs calculations.
7. Never turn an unreported symptom into an absent symptom. Keep the structured history as the source of truth.
8. Generate a fresh, bounded request for each synthesis. Do not accumulate hidden model reasoning into the patient history.

A failed schema or citation check should discard the whole draft, display the deterministic report, and record a failure reason without retaining patient text in telemetry. These controls reduce the model's authority; they do not demonstrate clinical safety.

Implemented scope: an installation worker streams the pinned file into OPFS with bounded writes and hashing, retains resumable partial downloads, and writes its completed marker only after full byte-count and digest verification. A local official-file import uses the same checks. Resume requires a matching HTTP byte range; a partial file cannot be loaded as an installed model. A provisioner can instead run `npm run provision:model` to prepare the verified artifact and manifest under ignored `public/models/` for explicit same-origin installation. See [the setup guide](../model-installation.md).

The optional inference adapter runs in a separate dedicated worker. It hashes the installed local file in 4 MiB slices before loading, uses the installed 0.20.1 API with an 8K context and a 768-token generation cap, and terminates on failure or timeout. The model may only reorder the complete list of reported finding identifiers and select existing source identifiers. It cannot supply prose, alter answer states, silently omit answers, add diagnoses, or alter the independent safety result. Free-text patient notes are excluded. `validated` on a draft means structural validation, not clinical validation. The explicit mock is for tests and is never the default adapter.

The runtime's eight shipped JS/WASM files total approximately 126 MB uncompressed. They are optional model assets, separate from the lightweight reference installation. Initializing the optional model online must cache the selected runtime variant before attempting that model offline. The installed OPFS copy can be selected by the app after reload without asking the user to reselect the original file. Downloading and GPU loading each remain explicit actions. Test the selected variant on the intended browser; do not infer readiness from installing the reference app or model bytes alone.

The production worker uses Vite's classic IIFE output so LiteRT loads its runtime with `importScripts`, without requiring JavaScript `unsafe-eval` in the deployment CSP. Development uses a module worker and the upstream loader's module fallback. An Emscripten `Module.locateFile` hook resolves companion WASM files under the app's own runtime directory, including deployments below a URL subdirectory. Do not switch production worker output to ESM without retesting this loader boundary.

## What the published performance numbers mean

The quantized model card's measurement setup uses warm caches, 1,024 prompt tokens, 256 generated tokens, a 4,096-token context, and the median of five runs. It reports, for example, 17.2 decode tokens/second on an S26 Ultra GPU and 58.1 on a MacBook Pro M5 GPU. Those figures are **upstream native results**, not this project's measurements or browser guarantees. Some reported memory fields primarily measure host CPU memory; they must not be mistaken for the complete weight-plus-GPU footprint. [R8]

This repository must retain separate labels for:

- Unit/integration tests using deterministic fixtures or mocked adapters.
- Actual model results with checkpoint digest, runtime version, prompt, backend, and raw outputs.
- Browser results with browser build, driver, device, and cache state.
- Clinically adjudicated evaluation on held-out cases.

A blank measurement is more informative than a plausible invented number.

## Alternatives examined

| Runtime | Verified capability | Evidence gap for this exact deployment | Decision |
| --- | --- | --- | --- |
| LiteRT-LM Web | Model-specific MedGemma 2 WebGPU example and preconverted artifact | Actual device runs, browser memory, quantized clinical quality | First optional adapter [R3] |
| Transformers.js | Browser WebGPU/WASM, quantized dtypes, Gemma 4 architecture listed | No tested MedGemma 2 browser artifact identified here; Python Transformers support does not prove JS artifact compatibility | Keep as a future controlled comparison [R9] |
| ONNX Runtime Web | WASM/WebGPU execution and external-data model support | Export/operator correctness, memory constraints, tokenizer/template parity | Useful for smaller components, not selected for E4B without an actual export [R10] |
| WebLLM | Browser WebGPU and custom compiled MLC models | Exact E4B compiler support, matching compiled library, converted weights and output parity | Candidate only after successful conversion and measurement [R11] |
| Native LiteRT-LM | Documented CPU/GPU/TPU paths | Native numbers do not establish browser behavior; introduces installation work outside a PWA | Evaluation baseline and possible later deployment option [R6] |

ONNX Runtime's large-model guide describes serialization, ArrayBuffer, and WASM memory limitations. Apply those limits to the documented runtime/backend, not as a claim that every browser inference engine cannot load a model larger than 4 GB. Streaming GPU-focused runtimes use different memory paths. [R10]

## Conversion contingency

A preconverted model is available, so conversion is not needed merely to begin a local-file experiment. For a fine-tuned checkpoint, Google links a pipeline through `litert-torch` and `litert-quantizer`, including SFT, GRPO, and test/serve notebooks. [R3]

Before accepting a custom export, freeze the original checkpoint revision and license, tokenizer, chat template, quantization recipe, calibration data, converter version, and output digest. Compare the exported artifact to the BF16 baseline on identical held-out prompts. Include extraction, negation, rare dangerous presentations, grounding errors, multilingual failures, abstention, and emergency-routing invariance. A successful compiler exit or single fluent response is insufficient. This conversion and quality comparison remain unexecuted work.

## Storage and compact retrieval

Use structured JSON and deterministic lexical retrieval for the small shipped corpus. This minimizes runtime dependencies and makes every record reviewable in a diff. A SQLite FTS5 build is a useful measured comparison as the corpus grows; add it only if retrieval tests justify the additional engine and operational complexity.

SQLite's official browser documentation describes several persistence backends, with different concurrency and cross-origin-isolation requirements. Do not assume every OPFS-backed VFS works in every browser or private browsing mode. [R12] OPFS is origin-private storage and requires a secure context; it is not a user-visible portable directory. [R13] Browser storage can be quota-limited or evicted, and persistence requests can be denied. [R14]

Consequently, installation should check available storage and request persistence, while still exposing a verified export/import route. Offline reload must be tested after terminating the browser, not just after disconnecting one open tab. A removable-drive distribution must include a local-server or packaged-app launch route: a copied folder opened with `file://` is not equivalent to an installed PWA.

Embedding search is optional. MiniLM offers 384-dimensional sentence embeddings and an Apache-2.0 model license, but it is English-oriented, not a medically validated encoder. [R15] LiteRT-LM now documents EmbeddingGemma 2 in its browser API, including task-specific prefixes. [R16] Neither should be included by default without a measured gain in clinically relevant recall and acceptable storage/latency.

Illustrative storage arithmetic, not a medical-coverage estimate: 1,000 records at 4 KB each use about 4 MB before indexing. A 384-dimensional float32 vector per record adds about 1.54 MB. The encoder weights are additional and are **not** covered by that vector calculation. Source passages, translations, indexes, provenance, signatures, and version history all need their own budget. A compact corpus does not establish the brief's proposed 80% primary-care coverage.

## Licensing and deployment boundary

The model is governed by HAI-DEF, rather than the Apache license of runtime and recipe source code. Redistribution has specific conditions, including passing on terms/restrictions, notices, and applicable regulatory requirements. Downloading through the gated publisher requires acceptance by the individual account. The source repository does not bundle model weights or accept terms on a user's behalf. A locally provisioned build does not remove redistribution obligations. [R17], [R20]

Direct browser installation uses a read token belonging to an account that already has access. Fine-grained tokens can limit access to this repository; read tokens cannot accept gated access terms on the user's behalf. The token is supplied only to the provider download request and is not persisted. The app CSP permits explicit Hugging Face file-download origins in addition to same-origin assets; no clinical data is transmitted by this path and there is no remote inference endpoint. Hugging Face's documented CDN hosts and machine-readable host list must be reviewed when updating the allowlist. [R21], [R22]

HAI-DEF's prohibited-use policy includes restrictions concerning unlicensed professional practice, misleading medical expertise, sensitive-data rights, and automated decisions affecting well-being. [R18] The source code therefore cannot be presented as permission for unsupervised clinical use. Obtain a deployment-specific review of intended use, licenses, regulatory status, and clinical evidence before distributing a model-enabled medical product.

## Required measurements before a hardware claim

Run the same frozen synthetic workload on each proposed phone/laptop with cold and warm starts. Save runtime/browser/device identifiers, checkpoint digest, total file bytes, initialization time, time to first token, output token count, total duration, cancellation behavior, and failure rate. Measure peak host and GPU memory with platform tooling and state which memory measure was used. For energy, use a suitable external meter or validated device telemetry; duration alone is not joules.

Repeat in airplane mode after restart, under low storage, after interrupted model copy, and after a simulated worker crash. Record failures as results. No browser benchmark, lower-end Android benchmark, Raspberry Pi benchmark, energy measurement, or MedGemma clinical-quality result is claimed by the current prototype.

## Primary source register

All links were checked on 3 December 2026. Upstream pages may change after this date; pin and archive the source versions before a regulated release.

- [R1] Google, [MedGemma overview](https://developers.google.com/health-ai-developer-foundations/medgemma).
- [R2] Google, [MedGemma 2 model card](https://developers.google.com/health-ai-developer-foundations/medgemma/model-card).
- [R3] Google AI Edge, [MedGemma 2 in LiteRT-LM](https://developers.google.com/edge/litert-lm/models/medgemma-2).
- [R4] LiteRT Community, [MedGemma 2 E4B artifact listing](https://huggingface.co/litert-community/medgemma-2-e4b-it-litert-lm/tree/main).
- [R5] Google AI Edge, [`@litert-lm/core` package](https://www.npmjs.com/package/@litert-lm/core); registry version checked with npm.
- [R6] Google, [Get started with MedGemma 2](https://developers.google.com/health-ai-developer-foundations/medgemma/get-started).
- [R7] Google AI Edge, [LiteRT-LM Web API](https://developers.google.com/edge/litert-lm/js).
- [R8] LiteRT Community, [Quantized MedGemma 2 E4B card and native benchmarks](https://huggingface.co/litert-community/medgemma-2-e4b-it-litert-lm).
- [R9] Hugging Face, [Transformers.js repository](https://github.com/huggingface/transformers.js), [WebGPU guide](https://huggingface.co/docs/transformers.js/guides/webgpu), and [quantized dtypes](https://huggingface.co/docs/transformers.js/guides/dtypes).
- [R10] Microsoft ONNX Runtime, [Web documentation](https://onnxruntime.ai/docs/tutorials/web/) and [large models](https://onnxruntime.ai/docs/tutorials/web/large-models.html).
- [R11] MLC AI, [WebLLM custom models](https://webllm.mlc.ai/docs/developer/add_models.html) and [advanced usage](https://webllm.mlc.ai/docs/user/advanced_usage.html).
- [R12] SQLite, [WASM persistence options](https://sqlite.org/wasm/doc/trunk/persistence.md).
- [R13] Mozilla MDN, [Origin private file system](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system).
- [R14] Mozilla MDN, [Storage quotas and eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria).
- [R15] Sentence Transformers, [all-MiniLM-L6-v2 model card](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2).
- [R16] Google AI Edge, [Embedding models](https://developers.google.com/edge/litert-lm/embedding_models).
- [R17] Google, [HAI-DEF terms](https://developers.google.com/health-ai-developer-foundations/terms).
- [R18] Google, [HAI-DEF prohibited-use policy](https://developers.google.com/health-ai-developer-foundations/prohibited-use-policy).
- [R19] Hugging Face, [public model metadata with LFS size and checksum](https://huggingface.co/api/models/litert-community/medgemma-2-e4b-it-litert-lm?blobs=true); revision `077ef7b1dcf9f25bc846966d45fbe7f9264a3ddc`, checked 3 December 2026.
- [R20] Hugging Face, [gated model access](https://huggingface.co/docs/hub/models-gated).
- [R21] Hugging Face, [User Access Tokens](https://huggingface.co/docs/hub/security-tokens).
- [R22] Hugging Face, [download redirects and host allowlists](https://huggingface.co/docs/hub/models-downloading) and [machine-readable host list](https://huggingface.co/.well-known/meta.json).
