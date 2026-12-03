# Compact knowledge: content, evidence, and redistribution

Research date: 2026-12-03. The seed pack contains eight original educational summaries, not a compressed medical textbook or a clinician-approved protocol. All records retain `reviewStatus: unreviewed`.

## Source policy

Clinical facts should enter through a human-curated, auditable pipeline. A model may assist with candidate extraction, but must not create missing diagnostic criteria, probabilities, contraindications, geographic prevalence, or evidence grades.

The initial dataset uses short, independently authored factual summaries with links to primary public-health pages. It excludes copied figures, images, logos, treatment algorithms, medication doses, and long passages. The source text is not redistributed as a complete offline guideline.

| Source family | Verified rights information | Initial decision |
|---|---|---|
| CDC agency content | [CDC reuse policy](https://www.cdc.gov/other/agencymaterials.html) says most material is public domain but identifies third-party and international exceptions. It requests attribution, no implied endorsement, unchanged substantive content when reused, and notice that originals are free. | Use original factual summaries and source links; preserve caveats. Do not claim the summaries are CDC-published guidance or that CDC reviewed them. Do not bundle art or protected materials. Review redistribution rights for intended countries before deployment. |
| WHO publications | [WHO copyright policy](https://www.who.int/about/policies/publishing/copyright) commonly uses CC BY-NC-SA 3.0 IGO; the actual publication notice controls. Commercial uses can require permission, and adapted or translated works have attribution and disclaimer obligations. | Do not silently add WHO text to a permissively licensed software corpus. Future WHO-derived packs need distinct rights metadata and compatible terms. |
| MedlinePlus / NLM | [NLM content-use guidance](https://medlineplus.gov/about/using/usingcontent/) separates public-domain health-topic summaries and medical-test information from licensed A.D.A.M. encyclopedia content, drug monographs, and many images. | A possible future source after page-level verification; do not scrape the entire domain under one license. |
| AHA / American Red Cross | [2024 first-aid guideline](https://cpr.heart.org/en/resuscitation-science/2024-first-aid-guidelines) is a primary professional reference. No open redistribution grant is asserted here. | Link citation supports the general need for emergency response to severe bleeding. No source algorithm, table, figure, medication advice, or guideline text is bundled. |
| SNOMED CT | [SNOMED licensing](https://www.snomed.org/licensing) distinguishes territories and deployment modes. Browser/mobile distribution can involve additional permissions. | Not bundled. Use project-local identifiers until a suitable terminology license and geographic distribution plan are in place. |

Software licensing does not relicense source publications or model weights. A source URL is evidence provenance, not a license grant. The README and interface should acknowledge CDC and state that the independent project is not endorsed by CDC, HHS, the U.S. Government, AHA, or the American Red Cross.

## Source register for the seed pack

Every source was opened on 2026-12-03. Dates below are the dates observed on the page, not the dates our summaries were clinically reviewed. The schema's `published` field stores an observed page date for compatibility; a production schema should split `firstPublished`, `lastUpdated`, `sourceReviewed`, `retrievedAt`, and `localClinicalReview`.

| ID | Primary source | Observed date / precision |
|---|---|---|
| `cdc-flu` | [Signs and Symptoms of Flu](https://www.cdc.gov/flu/signs-symptoms/index.html) | Heading date 2024-08-26. |
| `cdc-norovirus` | [About Norovirus](https://www.cdc.gov/norovirus/about/) | Heading date 2024-04-24. |
| `cdc-pneumococcal` | [Pneumococcal Disease Symptoms and Complications](https://www.cdc.gov/pneumococcal/signs-symptoms/) | Heading date 2026-02-25. |
| `cdc-uti` | [Urinary Tract Infection Basics](https://www.cdc.gov/uti/about/) | Heading date 2026-09-22. |
| `cdc-dengue` | [Symptoms of Dengue and Testing](https://www.cdc.gov/dengue/signs-symptoms/) | Updated 2026-10-19; source review shown as 2025-05-22. |
| `cdc-malaria` | [Symptoms of Malaria](https://www.cdc.gov/malaria/symptoms/) | Heading and source review 2026-11-30; a separate update field shows an earlier date. |
| `cdc-malaria-diagnosis` | [Clinical Testing and Diagnosis for Malaria](https://www.cdc.gov/malaria/hcp/diagnosis-testing/) | Main heading 2024-03-20; an embedded related item is dated 2026-09-04. |
| `cdc-sepsis` | [About Sepsis](https://www.cdc.gov/sepsis/about/) | Heading date 2026-08-17. |
| `cdc-stroke` | [Signs and Symptoms of Stroke](https://www.cdc.gov/stroke/signs-symptoms/) | Heading date 2026-05-19. |
| `aha-first-aid` | [AHA / Red Cross First Aid](https://cpr.heart.org/en/resuscitation-science/2024-first-aid-guidelines) | 2024 edition; exact publication day not verified. |
| `cdc-maternal-warning-signs` | [Urgent Maternal Warning Signs and Symptoms](https://www.cdc.gov/hearher/maternal-warning-signs/) | Heading date 2024-05-15. The page credits the Alliance for Innovation on Maternal Health for its warning-sign list; only a link and an original scope question are included. |

## What the eight records do and do not encode

The topics are influenza-like illness, a norovirus gastroenteritis example, a pneumococcal pneumonia example, urinary infection consideration, dengue, malaria, sepsis warnings, and stroke warnings. This selection exercises overlapping symptoms, exposure history, a laboratory-dependent condition, and time-critical escalation. It does not represent a prevalence-weighted primary-care sample.

No treatment recommendations or symptom likelihoods are supplied. `supporting` stores question IDs useful for educational retrieval, not validated diagnostic associations with weights. `contradicting` is empty because the seed sources do not justify turning a symptom's absence into an exclusion rule. `atypical` and other empty fields mean information was not entered; they do not mean atypical presentations do not occur.

The `pneumonia` record explicitly limits its source to pneumococcal disease. Its presence does not identify a bacterial cause. `travel_exposure` combines two exposure questions for demonstration; a clinical schema must distinguish country/region, residence, specific travel dates, mosquito exposure, prophylaxis, and the disease-specific epidemiological context.

## Minimal schema and production extensions

The TypeScript schema in `src/core/types.ts` covers IDs, synonyms, summaries, presentation, onset, risk factors, supporting/contradictory finding IDs, alternatives, warnings, examinations, tests, referral, geography, sources, evidence description, version, and review status. Questions carry a stable ID, English and Arabic text, group, explanation, and sources.

A clinically governed pack should additionally include:

- Assertion-level source mapping rather than only record-level citations.
- Source section/locator, extraction method, original-versus-paraphrased status, and content hash.
- Applicable population, exclusions, setting, evidence certainty, strength of recommendation, and explicit unknowns.
- Reviewer credentials, independent review date, approval signature, review deadline, and superseding version.
- Separate language-pack provenance, bilingual review, and jurisdiction-specific referral resources.
- Machine-readable license identity and the license text required for each redistributed artifact.

Do not label a source “high-quality evidence” merely because its publisher is authoritative. A patient-information page may support a symptom statement while not providing diagnostic sensitivity, likelihood ratios, or an intervention effect size.

## Representation tradeoffs

| Representation | Benefit for this task | Cost or limit | Decision |
|---|---|---|---|
| Structured JSON, compressed for transport | Easy review, deterministic builds, simple schema validation, useful for tiny packs. | Repeated keys; no transactional query engine; parsing requires memory. | Appropriate seed format. Measure compressed and uncompressed size separately. |
| SQLite with full-text index | Structured joins, mature query semantics, text retrieval across a larger corpus. | WASM/runtime and index overhead; OPFS support and concurrency require device tests. | Candidate for larger packs, not a justified dependency for eight records. |
| Sparse symptom-condition matrix | Compact relation storage and explainable matching. | A binary edge is not a probability; correlations and exclusion context are lost. | Useful derived index, with provenance back to full records. |
| Knowledge graph | Represents typed relations and provenance without repeating whole documents. | Ontology upkeep, semantic ambiguity, and complex queries can outweigh savings. | Add only for a measured reasoning or curation benefit. |
| Bayesian network | Can model uncertainty when probabilities and dependencies are defensible. | Reliable population-specific parameters are generally not supplied by these pages. | Do not fill parameters from model guesses. Not implemented. |
| Lexical plus semantic retrieval | Synonyms and embeddings may recover wording variants. | Embedding weights, storage, RAM, false matches, and language validation add cost. | Compare against lexical retrieval before adopting. |

The size question is much easier than the coverage question. As arithmetic, 1,000 records averaging 4 KiB occupy about 3.9 MiB before indexes; this is a hypothetical capacity calculation, not a measured clinical corpus. A 384-dimensional float32 embedding for each of those records adds about 1.46 MiB before indexing, excluding the embedding model. Compression can shrink repeated structure but cannot prove that omitted information is unimportant.

“80% of useful primary-care knowledge” has no operational meaning until “useful,” the case distribution, acceptable omissions, and required actions are defined. Measure coverage against independently sampled tasks and adjudicated outcomes. Counting conditions or compressing a source file cannot establish that percentage.

## Reproducible ingestion contract

1. Curate a source manifest with page-level rights and version metadata. Fetching documents is a separate explicit build step, not an action triggered by patient input.
2. Write independent structured records. Keep unknown fields explicit. Do not auto-complete clinical gaps.
3. Validate schema, unique IDs, source existence, permitted URL schemes, reference integrity, field lengths, and the pack-size ceiling.
4. Produce canonical JSON, a deterministic search index, and a manifest with byte sizes and cryptographic digests. Re-running from the same inputs should reproduce the same files.
5. Review the diff, medical meaning, and source terms. A checksum proves bytes match a manifest, not that the manifest is clinically correct or trusted.
6. For deployment packs, sign the manifest using an offline release key, distribute the corresponding trusted verification key, and activate the pack atomically after verification. Public examples with no clinical sign-off must stay labeled unreviewed.
7. Retain the previous pack for rollback. Establish an update and expiry process that works in communities with intermittent access.

The prototype implements a small authored pack, its build-time validation, and cryptographic signing/verification primitives with tests. It does not yet provide reviewed clinical release keys, an approved publisher trust root, or a user interface for activating a verified clinical pack. Full automated source ingestion, clinical approvals, operational signing governance, expiry governance, and a multilingual regional corpus remain future work. The project should not claim these are complete because extension points or metadata fields exist.
