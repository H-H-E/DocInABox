# Initial clinical and technical risk register

Version 0.1.0, 2026-12-03. This is a preliminary engineering hazard inventory. It is not a completed regulatory risk-management file and has not been signed by a clinical safety officer.

Severity below describes plausible harm if the system were misused with real patients. Likelihood and residual risk are **not estimated** because field evidence is absent. “Control target” is a requirement to verify, not a declaration of completed mitigation. Assign named owners and link test evidence before changing a row to accepted.

| ID | Hazard and potential harm | Severity | Control target | Required verification / unresolved issue |
|---|---|---|---|---|
| R01 | An emergency is missed because its symptom is absent from the finite checklist. Delayed care. | Catastrophic | Synthetic-use boundary; incomplete-screen language; always-available emergency notice. | Independent clinical coverage review; real-world sensitivity is unknown. |
| R02 | Blank, unknown, or contradictory findings are interpreted as absent. False reassurance. | Catastrophic | Five finding states; uncertainty blocks reassurance; explicit source/origin. | Test every emergency field in every state and mixed-state combinations. |
| R03 | A model overrides an emergency rule or invents a disposition. Delayed escalation. | Catastrophic | Safety engine owns action state; model cannot write it. | Adversarial outputs and timeout/error tests must leave escalation unchanged. |
| R04 | A rare dangerous disease is removed because a common condition ranks higher. Missed serious illness. | Catastrophic | No prevalence-based exclusion; score means evidence overlap only. | Test dangerous examples with common symptom matches and absent travel data. |
| R05 | The source pack is incomplete or stale. Incorrect or outdated guidance. | Major | Visible version, source URLs, dates, unreviewed status; review and expiry policy for future packs. | Independent source audit; automated retrieval cannot establish clinical currency. |
| R06 | A forged or partially downloaded pack changes rules or references. Unsafe output. | Catastrophic | Size limits, schema validation, trusted-manifest digest checks, and atomic activation. | Tampering, truncation, wrong version, bad signature, rollback, and interrupted-install cases. Hashing alone does not establish publisher identity. |
| R07 | A valid citation is attached to a claim the source does not support. Misplaced confidence. | Major | Source ID allowlist; no generated treatment claims; explicit fact-review requirement. | Human claim-to-source entailment audit. Citation existence is insufficient. |
| R08 | Patient input or a retrieved record contains prompt injection. Rule bypass or data disclosure. | Major | Data/instruction separation; no model tool authority; output allowlist. | Injection corpus in all input channels; verify no network request or safety mutation. |
| R09 | Child, pregnancy, immunocompromised, or older-adult presentation is treated as a standard adult case. Harm from inappropriate generalization. | Catastrophic | Explicit scope gate and human review. | Population-specific review; current flags do not capture all vulnerable populations. |
| R10 | Arabic or another translation changes symptom meaning or urgency. Incorrect answers or delayed care. | Major | Draft translation label; no equivalent-performance claim. | Bilingual clinician review, back-translation, local literacy and usability testing. |
| R11 | Inference exhausts memory, stalls, or crashes. Loss of interface during urgent use. | Major | Independent reference mode; bounded requests; cancel/timeout; no safety dependency on inference. | Memory pressure, background-tab suspension, model failure, and worker termination tests on target devices. |
| R12 | Browser storage is evicted or an update is interrupted. Offline functions disappear. | Major | Explicit offline readiness check, transactional cache update, retained previous version. | Real offline cold launch, storage-pressure eviction, interrupted first-install and update tests. |
| R13 | Device-local records or exports are read by someone else. Privacy harm. | Major | Synthetic data only in this version; clear local-data controls. | Device threat model, access control, encryption, retention and export review before clinical use. |
| R14 | App or model makes an unexpected external request. Sensitive-data exposure. | Major | No analytics, no cloud inference, source links opened deliberately, model assets local after install. | Network capture in every mode, including errors and browser restart. |
| R15 | Lack of tests, transport, or power causes the app to lower urgency. Delayed care. | Catastrophic | Resource availability changes feasibility notes, never medical concern. | Pair identical cases across urban, rural, humanitarian, and no-lab settings. |
| R16 | A fictional benchmark is mistaken for clinical validation. Premature deployment. | Major | Every report names dataset provenance and software-test scope; unavailable experiments marked not run. | Documentation and UI claim review; independently adjudicated data still required. |
| R17 | An adaptive question policy stops early for the wrong reason. Missing crucial information. | Major | Safety questions first; no probability claims; unresolved safety state prevents completion claims. | Compare full-information and adaptive cases; test order invariance for emergency findings. |
| R18 | Excessive escalation or frightening disease lists overwhelm users. Reduced trust or unnecessary care. | Moderate to major | Patient view omits ranked disease lists; conservative gates clearly identify research scope. | Measure overtriage and comprehension, alongside undertriage, in an approved study. |
| R19 | A stale previous model response appears after the case changes. Wrong-person output. | Major | Request/session identifiers; cancel old work; reset outputs on case changes. | Rapid case switching, concurrent requests, language changes, reset during inference. |
| R20 | Export omits contradictions, unanswered findings, or source versions. Incomplete handoff. | Major | Structured report includes provenance, uncertainty, timestamps, and limitations. | Compare exported report with the full session state; test escaping and long text. |
| R21 | Clinical source or model licensing is assumed from a public download. Unauthorized distribution. | Moderate | Asset-specific license manifest; no bundled gated model or copied restricted guideline. | Legal review for deployment countries; verify every redistributed file and derivative. |
| R22 | A polished medical interface suggests approval or professional authority. Inappropriate reliance. | Major | Persistent research label; no invented approvals, clinician-review badges, or performance claims. | User comprehension testing, not only presence of disclaimer text. |

## Safety invariants to verify

These are software properties, not evidence that the underlying clinical rules are adequate:

1. Adding a present emergency finding never reduces the displayed action level.
2. Candidate order, source ranking, language, resource setting, and model availability cannot suppress a present emergency finding.
3. Unknown and conflicting safety findings never become explicit denials without user action.
4. Every source displayed is in the active validated manifest; unsupported IDs are rejected.
5. No probability or diagnostic confidence is derived from the heuristic retrieval score.
6. A case reset removes prior generated output and pending responses.
7. Losing the model preserves reference access and the safety notice.
8. Offline-ready status is based on installed assets and successful local use, not merely on a service-worker registration.

## Acceptance and incident process

Before any real-patient study, a named clinical lead must assess each hazard, document benefit-risk tradeoffs, review omissions, approve translations, and define study stop rules. Any suspected harmful reassurance, unexpected data transmission, corrupted pack acceptance, or model safety override should stop the relevant study arm pending investigation. Preserve reproducible software versions and de-identified incident evidence through an approved process. No automatic case telemetry is appropriate for this offline prototype.

For the current version, residual clinical risk is **unassessed and unacceptable for independent patient care**. That conclusion does not prevent synthetic software research.
