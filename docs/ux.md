# UX design and validation plan

## Scope and evidence

DocInABox is an unvalidated research prototype for synthetic cases. The interface demonstrates a proposed workflow for interviews, evidence review, and handoffs. No real-user interviews, usability study, clinician sign-off, or clinical validation were performed during this implementation. Design decisions below are hypotheses, informed by the supplied product brief and the implemented system's limitations.

The intended future audiences are a person providing a structured history and a healthcare worker reviewing that history. The present audience is a researcher or evaluator using invented patients. The goal is to gather explicit findings, preserve uncertainty, and inspect a portable handoff without requiring a model, account, or network connection after installation.

When an evaluator can inspect exactly how findings affect the handoff, the project gains reproducible evidence about whether its architecture is useful. There are no conversion goals, engagement loops, or patient data collection incentives.

## Information architecture

Four task-focused workspaces share one synthetic session:

1. **Interview:** one question at a time; warning signs first; four explicit responses; transparent recorded history.
2. **Clinical view:** deterministic safety result, source-linked reference considerations, editable structured history, editable and exportable handoff.
3. **Reference:** local search, complete teaching records, source register, version and review status.
4. **Device:** cache and storage status, optional model file/checksum loading, save/restore/delete, installation explanation and local benchmark.

The interface uses native form controls, semantic headings, labels, buttons, and disclosure widgets. No custom mouse-only control is required. Source links disclose that the original sources require connectivity, while summaries remain local.

## Key design decisions

- A persistent synthetic-only notice identifies intended use before the first question.
- The first screen is a working interview, not a chatbot or marketing landing page.
- Unknown, unreported, absent, and conflicting are distinct. The UI never turns omission into absence.
- A triggered emergency rule interrupts interview progression. The worker can inspect and correct recorded answers, while model outputs cannot downgrade the deterministic result.
- Patient interview screens do not display lists of conditions or probabilities.
- Worker-facing cards are labeled reference considerations. Ordering is a transparent overlap heuristic and not diagnostic confidence.
- The handoff is generated without the model, can be edited explicitly, and downloads only on a user action.
- Model loading is optional, user initiated, and honest about its file, browser, and memory requirements. Reference mode remains usable after initialization failure.
- Saving synthetic history is optional. The device view says it is stored locally without application-level encryption and may be evicted by the browser.
- The source record and safety limitations are reachable from the same workspace as the finding they contextualize.
- No analytics, remote fonts, advertising, background patient uploads, or invisible sharing are introduced.

## Visual and responsive behavior

The visual direction is a quiet instrument panel: light paper surfaces, dark teal text, restrained status accents, and clear typographic hierarchy. Orange is reserved for cautions and emergency states. Color is accompanied by text and symbols.

The interview has a central question area and a supporting session record on larger screens. On narrow screens, the question comes before the record. Reference records collapse from two columns to one. Worker panels become a linear sequence on phones. Primary answers have large touch targets, and native keyboard focus is preserved across input-driven updates. Motion is limited to short status changes and is disabled for reduced-motion preferences.

The Arabic interface is explicitly a draft. It includes translated navigation and response labels plus RTL question text; clinical explanations and reference records remain English. This is not evidence of multilingual clinical equivalence. Clinical translation and culturally appropriate testing are separate validation gates.

## States and recovery

- Empty history: explicit blank practice case, with selectable synthetic fixtures.
- Uncertain answer: preserved as unknown; no reassuring conclusion.
- Conflicting answer: visible in the record and editable in the worker view.
- Emergency: persistent escalation example, paused interview, reviewable handoff.
- Missing condition: search explains the pack is incomplete; absence implies nothing about disease likelihood.
- Storage denied: actions show failure; active memory-only session remains usable.
- Model unavailable or load failure: visible status; reference workflow remains available.
- Offline: a visible network label; linked original documents may be unavailable.
- Delete saved data: explicit action removes persisted practice data; the current unsaved tab is described separately.

## Required evaluation before any clinical use

A usability study should recruit the actual intended audiences and test comprehension without coaching. Suggested synthetic tasks:

1. Distinguish unknown from absent and explain its consequence.
2. Recognize an emergency interruption and identify the intended next action.
3. Correct a conflicting finding and identify changes in the handoff.
4. Find the original source and identify that the record is unreviewed.
5. Export a handoff and explain which statements came from structured answers.
6. Complete the reference workflow offline after installation.
7. Recover from missing WebGPU, model failure, or unavailable storage.
8. Delete saved practice information and explain what remains in memory.

Measure task completion, incorrect assumptions, moderator interventions, navigation reversals, answer-edit errors, and whether participants mistakenly believe the tool is validated or that no rule trigger means safety. Segment results by device, language, familiarity with healthcare, and accessibility needs. These are a proposed study plan, not measured outcomes.

Primary success criterion: accurate understanding and transport of recorded findings. Guardrails: zero hidden uploads, no fabricated citations, no display of unsupported confidence, and no suggestion that the prototype replaces professional assessment.
