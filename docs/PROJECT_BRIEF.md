# Project: An Offline-First Medical Intelligence System

Act as an expert medical AI researcher, clinical informatician, computational epidemiologist, edge-computing engineer, and full-stack software architect.

Design and prototype the most capable offline-first medical assessment and clinical decision-support system possible using Google's newly released MedGemma 2 E4B and a compact, locally stored medical knowledge database.

The ultimate objective is to make medical intelligence accessible in geographically isolated, economically disadvantaged, disaster-affected, and medically underserved communities, without requiring continuous internet access, expensive hardware, cloud inference, or recurring API costs.

The system should be engineered for eventual clinical validation and supervised deployment, not presented as an already validated autonomous physician.

## 1. Research the technological frontier

Investigate the latest available versions of:

- MedGemma 2 E4B and its official quantized checkpoints.
- LiteRT-LM and LiteRT-LM.js.
- WebGPU and WebAssembly.
- Transformers.js, ONNX Runtime Web, and WebLLM.
- Browser-based inference on inexpensive Android devices.
- SQLite WASM, OPFS, IndexedDB, and local full-text retrieval.
- Compact embedding models and lightweight semantic search.

Verify actual compatibility, licensing, model availability, memory requirements, quantization quality, and performance.

Do not confuse architectural compatibility with demonstrated runtime compatibility. If an appropriate browser checkpoint does not yet exist, investigate how to convert one.

Select the best architecture based on measured performance rather than popularity.

## 2. Establish strict design constraints

The system should:

- Operate entirely offline after initial installation.
- Require no account, server, API key, or subscription.
- Run primarily inside a browser as an installable progressive web application.
- Target inexpensive Android phones, older laptops, tablets, and Raspberry Pi-class hardware.
- Keep sensitive patient information on the device.
- Support installation through removable storage or local device-to-device distribution.
- Provide a useful non-LLM reference mode when hardware cannot run MedGemma.
- Prioritize text-based medical assessment initially.
- Support multilingual interactions, including languages with limited medical training data.
- Remain usable in environments with intermittent electricity and unreliable connectivity.

Minimize the total computational and storage requirements without sacrificing clinically important information.

## 3. Design a compressed medical knowledge database

Investigate how much useful medical knowledge can be represented in a database occupying less than 10 MB, excluding the model weights.

Use authoritative, appropriately licensed sources such as WHO clinical guidance, national clinical guidelines, public medical ontologies, and evidence-based primary care protocols.

Compare several database representations:

- Structured JSON and compressed binary formats.
- SQLite with full-text search.
- Compact medical knowledge graphs.
- Sparse symptom-condition matrices.
- Bayesian diagnostic networks where reliable probability data exists.
- Hybrid lexical and semantic retrieval.

Represent each condition using structured fields such as:

- Condition identifier and synonyms.
- Typical and atypical presentations.
- Symptom onset and progression.
- Relevant demographic and epidemiological factors.
- Associated risk factors.
- Supporting and contradictory findings.
- Important alternative explanations.
- Emergency warning signs.
- Relevant clinical examinations.
- Diagnostic criteria and confirmatory tests.
- Referral requirements.
- Geographic prevalence, where reliably documented.
- Source, publication date, evidence quality, and guideline version.

Investigate whether 80% of useful primary-care knowledge can be encoded using a surprisingly small number of structured records.

Do not invent epidemiological probabilities or fill missing clinical information with model-generated facts.

## 4. Develop a neuro-symbolic diagnostic architecture

Do not simply connect MedGemma to a vector database and call it medical RAG.

Develop a system in which neural inference, deterministic reasoning, and structured medical evidence complement and constrain one another.

The proposed pipeline should include:

1. Structured patient history collection.
2. Symptom extraction and medical terminology normalization.
3. Independent emergency warning-sign screening.
4. Retrieval of relevant medical conditions and guidelines.
5. Generation of candidate differential diagnoses for clinician review.
6. Comparison of supporting and contradictory findings.
7. Identification of missing clinically relevant information.
8. Selection of the most informative follow-up question.
9. Evidence-grounded synthesis.
10. Uncertainty estimation and abstention.
11. Appropriate escalation and referral guidance.
12. Generation of a portable clinical handoff report.

MedGemma must not be the sole authority for emergency detection, clinical facts, or disposition decisions.

Compare this architecture against a standalone MedGemma baseline.

## 5. Optimize the diagnostic interview

Design an adaptive medical interview that asks the fewest questions necessary to gather useful clinical information safely.

Investigate methods inspired by:

- Bayesian experimental design.
- Expected information gain.
- Active learning.
- Sequential decision theory.
- Adaptive decision trees.
- Computational differential diagnosis.
- Cost-sensitive classification.

A follow-up question should be selected according to its expected ability to reduce clinically relevant uncertainty, identify dangerous presentations, or improve the quality of the eventual clinical handoff.

Distinguish between an unreported symptom, an explicitly absent symptom, an unknown finding, and contradictory patient information.

Do not treat missing information as negative evidence.

Compare the adaptive interview against conventional symptom questionnaires using simulated clinical cases.

## 6. Build a medically responsible safety architecture

Create a safety layer that operates independently of the language model.

Include:

- Deterministic, clinically reviewed emergency escalation rules.
- Conservative handling of incomplete histories.
- Identification of conditions requiring physical examinations or laboratory testing.
- Special handling of children, pregnancy, immunocompromised patients, and other higher-risk populations.
- Explicit recognition of the system's diagnostic limitations.
- Protection against fabricated citations and unsupported recommendations.
- Protection against prompt injection through patient input and retrieved documents.
- Detection of contradictory or physiologically implausible information.
- Conservative abstention when evidence is inadequate.
- Clear separation between research outputs, clinician-facing hypotheses, and patient-facing guidance.

Never allow the system to confidently exclude a dangerous condition solely because its statistical prevalence is low.

Do not enable autonomous prescriptions, definitive diagnoses, or unvalidated treatment recommendations.

Investigate applicable medical-device regulations, MedGemma's permitted-use requirements, and the clinical validation necessary before real-world deployment.

## 7. Design for different resource environments

Support configurable environments including:

- Urban primary care.
- Rural communities.
- Remote community health workers.
- Humanitarian field clinics.
- Regions without readily accessible laboratory testing.
- Disaster-response environments.

The system should distinguish between the ideal clinical investigation and what is actually available locally.

Resource limitations must never be used as justification for falsely reassuring a patient.

Investigate compact regional knowledge packs that incorporate local disease prevalence, languages, referral resources, and clinical protocols.

## 8. Engineer an efficient browser application

Design a lightweight, maintainable web application using the most appropriate current technologies.

Consider:

- TypeScript.
- Vite.
- WebGPU inference.
- Web Workers.
- Service Workers.
- OPFS or IndexedDB.
- SQLite WASM.
- Zod or equivalent structured-output validation.
- Incrementally downloaded and locally cached model weights.
- Cryptographic verification of model and knowledge-base files.
- Versioned and signed medical knowledge updates.

Separate the inference engine, knowledge engine, clinical rules engine, interview controller, safety validator, and interface into independently testable modules.

Ensure emergency guidance and reference functionality remain available when the model fails to initialize or the device runs out of memory.

## 9. Design the user experience

Create two interfaces.

Patient mode:

- Simple language.
- One question at a time.
- Large, accessible controls.
- Multilingual support.
- Clear next-step guidance.
- Transparent uncertainty.
- No overwhelming lists of frightening diseases.

Healthcare worker mode:

- Structured clinical history.
- Evidence-linked differential considerations.
- Supporting and contradictory findings.
- Missing information.
- Relevant investigations.
- Source citations.
- Editable and exportable clinical summaries.

The interface should feel like an exceptionally well-designed medical instrument, not a generic chatbot.

## 10. Establish a rigorous evaluation framework

Evaluate the system using appropriately licensed clinical vignettes, public medical reasoning benchmarks, independently reviewed synthetic cases, and eventually supervised clinical studies.

Measure:

- Differential diagnosis top-k accuracy.
- Emergency detection sensitivity and specificity.
- Dangerous false-negative rates.
- Undertriage and overtriage rates.
- Diagnostic calibration where valid probability estimates are available.
- Hallucination frequency.
- Citation correctness.
- Appropriate abstention.
- Number of questions required per case.
- Performance across demographic groups and languages.
- Performance degradation under quantization.
- Peak RAM and GPU memory usage.
- Model initialization time.
- Time to first token.
- Inference latency.
- Energy consumption.
- Offline reliability.

Run ablation studies comparing:

A. MedGemma alone.

B. Deterministic medical database alone.

C. MedGemma with conventional RAG.

D. MedGemma with structured medical reasoning.

E. The complete neuro-symbolic system with adaptive interviewing and independent safety validation.

The system must demonstrate measurable improvement over simpler alternatives. Complexity without measurable benefit should be eliminated.

Never confuse benchmark performance with demonstrated clinical safety.

## 11. Produce a working research prototype

Go beyond conceptual recommendations.

Deliver:

- A comprehensive technical specification.
- System architecture diagrams.
- A justified technology stack.
- A database schema.
- A reproducible medical knowledge ingestion pipeline.
- A small, properly sourced example knowledge database.
- A functioning offline-first PWA.
- Actual MedGemma integration wherever technically feasible.
- A simulated clinical interview environment using clearly labeled synthetic patients.
- An automated evaluation suite.
- Device performance benchmarks.
- A documented clinical risk register.
- A staged roadmap toward supervised clinical validation.

If actual model execution is unavailable, implement the remaining architecture and a clearly labeled mock inference adapter. Never fabricate successful model execution or clinical evaluation results.

## 12. Investigate the fundamental research question

How much useful clinical intelligence can be compressed into a few gigabytes of neural weights and a few megabytes of structured medical knowledge?

Determine whether a carefully engineered hybrid system can outperform a substantially larger general-purpose language model on narrowly defined primary-care assessment tasks while requiring no internet connection.

Treat every architectural decision as a testable hypothesis.

Optimize for accessibility, reliability, interpretability, computational efficiency, and patient safety.

Build the smallest system that delivers the greatest independently verifiable clinical utility.