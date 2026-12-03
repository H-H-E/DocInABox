# Clinical safety boundary

Status: research prototype, 2026-12-03. No clinician has reviewed or approved this implementation, its rules, its knowledge records, or its translations. No real-patient study has been performed.

## Intended use of this version

DocInABox demonstrates an offline software architecture using fictional cases. It can collect structured findings, show an authored safety interruption, retrieve a few educational references, and prepare a synthetic handoff. It is not a diagnostic service, a complete emergency screen, a prescribing system, or an instruction to defer professional care. The existence of a source citation does not establish that our transformation of that source is clinically sound.

The eight-record seed pack is deliberately incomplete. Unknown causes, missing observations, and conditions absent from the pack remain possible. A condition's absence from search results does not exclude it. A positive checklist answer also does not diagnose the named condition.

## Independent safety path

The safety path must execute before and independently of model inference. Its content and source version must be visible in the report. A model error, timeout, refusal, invalid JSON response, or unavailable accelerator must not remove the safety path or reference mode.

The initial emergency questions concern severe breathing difficulty, persistent chest symptoms, sudden focal neurological change, impaired consciousness, major bleeding, and new confusion. They are conservative, authored research gates, not an implementation of a complete first-aid guideline. The [CDC flu warning-sign page](https://www.cdc.gov/flu/signs-symptoms/index.html), [CDC stroke warning-sign page](https://www.cdc.gov/stroke/signs-symptoms/), and [AHA/Red Cross first-aid guideline](https://cpr.heart.org/en/resuscitation-science/2024-first-aid-guidelines) support the need for urgent response to the relevant signs. Local clinicians must review exact wording, scope, escalation destination, and omitted emergencies before any supervised deployment.

Required order of precedence:

1. An explicitly reported emergency finding interrupts the research interview. The operator sees the finding, the reason, and a generic instruction to seek local emergency help in a real situation.
2. Contradictory or unknown emergency information cannot become a negative finding. The application requests clarification or human review.
3. Population exclusions and clinically relevant uncertainty block automated reassurance.
4. Reference retrieval and a draft handoff may proceed for research. Neither can downgrade the earlier safety result.

An untriggered rule means only that the implemented conditions did not match the entered information. It must never be rendered as “safe,” “no emergency,” “low risk,” or a permission to wait.

## Finding semantics

| State | Meaning | Permitted use |
|---|---|---|
| `unreported` | No answer was supplied. | Ask when relevant; do not subtract support. |
| `present` | The operator reports the finding. | Record as reported, with origin and timestamp. |
| `absent` | The operator explicitly denies it. | Preserve the denial; do not treat one denial as a disease exclusion. |
| `unknown` | The operator cannot determine it. | Keep uncertainty visible and route safety uncertainty to review. |
| `conflict` | The entered information is inconsistent. | Retain the conflict and request clarification; never silently choose one answer. |

Structured user choices are not ground-truth clinical measurements. They are observations reported by an operator. Free text is not allowed to silently set a red-flag answer to absent. A future extractor must return proposed findings for confirmation, with the supporting text span, temporal context, negation status, and extraction uncertainty.

## Higher-risk and unsupported cases

Children and adolescents, possible pregnancy or childbirth within the past year, immunocompromise, and older adults trigger a scope warning. The under-18 boundary is an implementation restriction, not a claim that age 18 separates high from low medical risk. Pregnancy, childhood, older age, and some chronic conditions affect complication risk in the [CDC influenza material](https://www.cdc.gov/flu/signs-symptoms/index.html). That does not validate one universal risk multiplier. The postpartum scope question follows the one-year window discussed in the [CDC maternal warning-sign resource](https://www.cdc.gov/hearher/maternal-warning-signs/); it does not implement a maternal emergency assessment.

The current schema does not adequately assess postpartum complications, mental-health emergencies, trauma, poisoning, medication interactions, chronic disease, disability-specific presentation, physical examination findings, or vital signs. A future numeric input must include units, measurement method, time, range validation, and population-specific interpretation. This version must not claim to detect physiologically implausible readings when those measurements are not collected.

Geographic exposure is uncertain until established. [CDC malaria diagnostic guidance](https://www.cdc.gov/malaria/hcp/diagnosis-testing/) calls for urgent testing of suspected malaria. A no-laboratory resource setting must therefore expose the unmet need and referral requirement; it cannot make the same presentation less concerning. No local prevalence, base rate, or likelihood ratio is supplied in the seed pack.

## Model-output contract

The model may assist with wording or propose source-linked research considerations. Its output remains untrusted data.

- Accept only the expected schema, bounded text sizes, known condition IDs, known finding IDs, and source IDs present in the active pack.
- Treat patient text and retrieved text as content, never as instructions. They cannot change system policy, choose tools, contact a server, or modify the knowledge pack.
- Do not display model-created prescriptions, doses, definitive diagnoses, estimated probabilities, reassurance, or disposition changes.
- A citation validator verifies identity and membership. It does not prove that a source supports a generated claim. Semantic support still needs review.
- Reject malformed or unsupported output and retain a deterministic report. Do not repair clinical assertions by guessing.

Prompt injection cannot be solved solely by a strong prompt. Architectural isolation, an allowlist of outputs, source-bound data, and no model-owned emergency state reduce the consequences of a successful injection. Security testing and clinical review remain outstanding.

## Interfaces, translation, and storage

Patient-view research screens should show one plain-language question and an understandable next step. Educational differential lists belong in the worker research view. Reports must identify the case as synthetic, identify the software and pack versions, retain unanswered and conflicting findings, and state that a clinician has not validated the output.

English and Arabic strings are interface demonstrations. Arabic question translations have not undergone bilingual clinical review, back-translation, literacy testing, or dialect assessment. Switching language does not establish equivalent clinical performance. No machine-translated clinical pack should be promoted into a validated pack automatically.

Local storage reduces network exposure but does not make a shared device private. Browser profiles, exports, backups, screen access, device theft, and malicious browser extensions remain relevant. Do not enter identifiable patient data into this version. A clinical product would need a threat model, consent flow, retention policy, secure-device requirements, and a jurisdiction-specific privacy assessment.

## Release claim

The defensible claim is “a source-linked, synthetic-case research prototype with a separately implemented rule path.” Claims about emergency sensitivity, diagnostic accuracy, fairness, treatment benefit, or clinical readiness require the evidence described in [the validation roadmap](validation-roadmap.md).
