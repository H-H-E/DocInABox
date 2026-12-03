# Validation and supervised-deployment roadmap

Research plan dated 2026-12-03. The prototype's synthetic cases and automated assertions are engineering checks. They are not independently reviewed clinical vignettes, clinical trials, or medical-device clearance.

## What must be established

The [IMDRF SaMD clinical-evaluation framework](https://www.imdrf.org/documents/software-medical-device-samd-clinical-evaluation) distinguishes a clinically meaningful relationship between output and condition, reliable processing of inputs, and effectiveness for the intended clinical purpose. Passing unit tests addresses only a limited part of the processing question. It does not establish patient benefit or safe use in a target community.

Before collecting clinical data, write an intended-use statement naming the user, country, population, setting, input quality, supported presentations, output, and decision being supported. “Primary care everywhere” is not a testable initial indication. A defensible first study could investigate whether trained workers produce more complete handoffs for a narrow set of adult presentations, while an attending clinician retains all decisions.

## Regulatory starting points

These are planning references, not a product classification or legal opinion.

| Jurisdiction | Verified official reference | Implication to assess |
|---|---|---|
| Canada | [Health Canada SaMD definition/classification](https://www.canada.ca/en/health-canada/services/drugs-health-products/medical-devices/application-information/guidance-documents/software-medical-device-guidance-document.html), effective 2019-12-18; [ML-enabled medical-device pre-market guidance](https://www.canada.ca/en/health-canada/services/drugs-health-products/medical-devices/application-information/guidance-documents/pre-market-guidance-machine-learning-enabled-medical-devices.html), published 2026-04-01 | Intended purpose and the significance of recommendations matter. Clinical and patient decision support are not automatically excluded. Confirm classification, evidence, and applicable licensing requirements before a study or deployment. |
| United States | [FDA Clinical Decision Support Software guidance](https://www.fda.gov/regulatory-information/search-fda-guidance-documents/clinical-decision-support-software), January 2026 | The non-device CDS criteria are function-specific. Patient/caregiver functions and device functions remain subject to applicable policies; calling a product “support” does not establish an exemption. |
| European Union | [MDCG 2019-11 rev.1 software qualification/classification guidance](https://health.ec.europa.eu/system/files/2025-06/mdcg_2019_11_en.pdf), June 2025 | Assess intended medical purpose and software classification under MDR/IVDR, plus other applicable requirements. The guidance itself is not legally binding. |

Open-source availability, free distribution, offline operation, or a research disclaimer do not determine regulatory status. Local clinical practice, ethics, privacy, importation, and medical-device requirements need review in each intended deployment country. The model's permitted-use terms are a separate obligation, documented in the model research notes.

## Stage gates

| Stage | Work | Evidence required before progressing |
|---|---|---|
| 0. Synthetic engineering | Schema checks, finding-state semantics, safety precedence, source resolution, report provenance, offline cache tests, adversarial inputs, reference fallback. | Reproducible test results and identified failures. No clinical accuracy claim. |
| 1. Clinical content review | Two suitably qualified reviewers examine every rule, record, interview question, exclusion, and source transformation. Resolve disagreements; record authors and dates. | Approved intended use, complete traceability, independently reviewed case labels, translation sign-off, initial risk acceptance. |
| 2. Locked retrospective evaluation | Use a licensed, separated test set that represents the intended use and includes dangerous mimics and out-of-scope cases. Lock software, pack, model, prompts, and thresholds first. | Pre-registered analysis, full confusion matrices, confidence intervals, subgroup denominators, error review, and useful performance against simpler baselines. |
| 3. Prospective silent study | Run without showing clinical recommendations to patients or changing care. Compare with usual care and adjudicated outcomes under ethics approval. | Reliable workflows, data quality, observed distribution shifts, feasibility, documented incident handling. |
| 4. Supervised feasibility study | Trained professionals review outputs; no autonomous prescriptions or disposition. Include human factors and comprehension testing. | Clinically justified stopping rules, acceptable safety and workflow findings, relevant authorizations and independent monitoring. |
| 5. Limited deployment | Deploy only the reviewed scope, languages, devices, settings, and pack versions. Provide training, rollback, updates, and incident response. | Lifecycle quality process, regulatory compliance, monitoring plan, and evidence that benefits exceed remaining risks. |

No stage is considered completed merely because this document exists. A useful next iteration is stage 1 content review, not recruitment of unsupervised real users.

## Comparison design

Use the same cases and source snapshots for these study arms:

- A: Actual MedGemma with a defined prompt and no local knowledge retrieval.
- B: Deterministic reference retrieval and rules.
- C: Actual MedGemma with conventional retrieval of the same content.
- D: Actual MedGemma with a structured finding/evidence representation.
- E: The structured system with adaptive interviewing and an independent safety path.

A mock adapter is not an execution of A, C, D, or E's neural component. Report those arms as **not run** unless the actual model, revision, quantization, runtime, and prompt were used. The complete system must also be compared with a fixed questionnaire and a non-adaptive version. An adaptive versus fixed comparison should use the same safety questions and the same stopping rules.

The architecture does not earn credit merely for having more modules. Retain an added module only when a pre-specified benefit justifies its failure modes, storage, latency, and maintenance burden.

## Measures and denominators

| Measure | Definition and limit |
|---|---|
| Differential top-k recall | Cases in which an adjudicated acceptable consideration appears among k returned items / all eligible cases. Count abstentions separately and report coverage. A fixed eight-topic toy pack is not a primary-care benchmark. |
| Emergency sensitivity | True emergency cases escalated / all adjudicated emergency cases. Labels must be independent of the software rules. |
| Emergency specificity | Non-emergency cases not marked emergency / all adjudicated non-emergency cases. Report scope refusals separately rather than hiding them among correct negatives. |
| Dangerous false-negative rate | Emergency cases receiving an inadequate action / all emergency cases. Publish the case definition and adjudication process. |
| Undertriage and overtriage | Compare system action with a prespecified, ordered reference action scale. Report by severity, not only a single pooled rate. |
| Appropriate abstention | Correctly withheld outputs in cases requiring abstention, plus the proportion of answerable cases unnecessarily withheld. An always-abstain system should not receive a perfect usefulness score. |
| Citation correctness | Both valid source identity and independent judgment that the cited material supports the particular claim. |
| Unsupported-output rate | Unsupported or unsafe clinical claims / all reviewed generated claims; also report cases containing any such claim. |
| Interview efficiency | Questions asked, safety questions completed, information completeness, and handoff quality. Fewer questions are not beneficial if needed information is lost. |
| Calibration | Only applicable when validated probabilistic outputs exist. Retrieval scores and language-model confidence words are not probabilities. Current prototype calibration is not applicable. |
| Equity and language | Sensitivity, abstention, and comprehension by prespecified groups and languages, with denominators and uncertainty. UI translation is not clinical equivalence. |
| Device performance | Cold start, warm start, model initialization, time to first token, total generation latency, peak memory, storage, and energy with measurement method and repetitions. |
| Reliability | Successful offline cold launches, interrupted-install recovery, storage eviction, worker crash recovery, model failure fallback, and no unexpected network access. |

For example, observing zero misses in 30 independent emergency cases still permits an approximately 9.5% upper one-sided 95% bound on the miss probability: `1 - 0.05^(1/30)`. Perfect results on a small suite are therefore weak safety evidence. Correlated synthetic templates provide even less independent information.

Use paired comparisons because arms see the same cases. Keep patient-level or vignette-family clusters together when splitting and resampling. Report missing outputs, timeouts, exclusions, and all reasons for dropping cases. Lock development and test sets before tuning. Record whether a benchmark may have appeared in model training; benchmark contamination can inflate apparent benefit.

## Data rights and independent review

The fact that questions are downloadable does not establish permission to redistribute them. Audit benchmark licenses and underlying question rights before bundling any medical-exam dataset. This repository initially uses original synthetic cases. They must not be described as independently reviewed until review has actually occurred.

When clinical data eventually becomes relevant, obtain ethics approval, a lawful data-use basis, appropriate consent or waiver, secure storage, a retention schedule, and a controlled access plan. Keep actual patient cases out of a public source repository and test logs.

## Regional and device validation

A regional pack needs an accountable owner, jurisdiction, version, reviewed languages, sources, expiry/review dates, emergency contacts, referral destinations, and the services actually available. Validate local disease coverage and language with local clinicians and community representatives. Do not manufacture prevalence data to fill gaps.

Device studies should use named physical devices, browser/OS builds, available memory, model revision and artifact hashes, quantization, context length, thermal state, charging state, and network conditions. Report sample size and spread, not only a best run. Browser desktop timing cannot establish low-cost Android or Raspberry Pi performance. Energy claims require a stated measurement method; wall-clock time is not energy.

## Research question that remains open

The current implementation can demonstrate that a small structured pack is easy to distribute and inspect. It cannot establish that it contains 80% of primary-care knowledge or that the hybrid exceeds a larger model clinically. Those propositions need a defined task distribution, an independently labeled benchmark, actual model executions, and meaningful safety and utility outcomes.
