import {
  PACK, QUESTIONS, SCENARIOS, createSession, loadScenario, answerQuestion, analyze,
  renderHandoff, searchConditions, saveSession, restoreSession, deleteSession,
  getOfflineStatus, benchmark,
} from '../core/index';
import type { Answer, Analysis, Condition, Locale, Question, Session } from '../core/types';
import { createLocalModelAdapter } from '../inference/adapter';
import { MEDGEMMA } from '../models/catalog';
import { createModelInstaller, type InstallStatus } from '../models/installer';
import { resolveModelSource } from '../models/source';
import './styles.css';

type View = 'interview' | 'clinical' | 'reference' | 'device';
type OfflineStatus = { ready: boolean; persisted: boolean; usage: number; quota: number };
const icons = {
  arrow: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h14m-5-5 5 5-5 5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m5 12 4 4L19 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  cross: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  question: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M8.5 8a3.5 3.5 0 0 1 7 0c0 2.5-3.5 2.5-3.5 5M12 17v.1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  flag: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 21V4m0 0c5-4 9 4 14 0v10c-5 4-9-4-14 0" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  save: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3v12m-4-4 4 4 4-4M5 16v5h14v-5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m12 3 8 3v6c0 4-5 7-8 9-3-2-8-5-8-9V6l8-3Z" stroke="currentColor" stroke-width="1.5"/><path d="m8 12 3 3 5-6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 5v15M3 4c4-1 7 0 9 2 2-2 5-3 9-2v15c-4-1-7 0-9 2-2-2-5-3-9-2V4Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  device: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2" stroke="currentColor" stroke-width="1.5"/><path d="M10 18h4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  conversation: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 11a8 8 0 0 1-8 8H4l1.5-4A8 8 0 1 1 20 11Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M8 9h8M8 13h5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
};
const escape = (value: unknown): string => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const friendly = (id: string): string => QUESTIONS.find(q => q.id === id)?.shortLabel ?? id.replaceAll('_', ' ');
const bytes = (n: number): string => n > 1e9 ? `${(n / 1e9).toFixed(2)} GB` : n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.round(n / 1e3)} KB`;
const stateName: Record<string, string> = { present: 'Present', absent: 'Absent', unknown: 'Unknown', conflict: 'Conflicting', unreported: 'Unreported' };
const translations = {
  en: { interview: 'Interview', clinical: 'Clinical view', reference: 'Reference', device: 'Device', yes: 'Yes', no: 'No', unsure: 'Not sure', conflict: 'Conflicting information', next: 'Next question', start: 'Start a blank practice case' },
  ar: { interview: 'المقابلة', clinical: 'المراجعة السريرية', reference: 'المراجع', device: 'الجهاز', yes: 'نعم', no: 'لا', unsure: 'غير متأكد', conflict: 'معلومات متعارضة', next: 'السؤال التالي', start: 'بدء حالة تدريبية جديدة' },
};

export function mountApp(root: HTMLElement): void {
  let session: Session = createSession();
  let sessionRevision = 0;
  let view: View = 'interview';
  let selectedQuestion: string | null = null;
  let search = '';
  let report = '';
  let reportEdited = false;
  let toast = '';
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  let offline: OfflineStatus = { ready: false, persisted: false, usage: 0, quota: 0 };
  let benchmarkResult: Record<string, unknown> | null = null;
  let working = '';
  let modelFile: File | null = null;
  let modelOperation: 'download' | 'import' | '' = '';
  let removeModelConfirmation = false;
  let modelSource: 'huggingface' | 'bundled' = 'huggingface';
  let sourceConfigured = false;
  let sourceResolving = false;
  let sourceError = '';
  let installerRenderAt = 0;
  let installerPhase = '';
  let modelDraft = '';
  let pendingInstall: (Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }) | null = null;
  let savedAvailable = false;
  const model = createLocalModelAdapter();
  let installer = createModelInstaller();

  function announce(message: string): void {
    toast = message;
    if (toastTimer) clearTimeout(toastTimer);
    render();
    toastTimer = setTimeout(() => { toast = ''; render(); }, 6500);
  }
  function setSession(next: Session): void {
    sessionRevision += 1;
    session = { ...next, updatedAt: new Date().toISOString() };
    report = '';
    reportEdited = false;
    modelDraft = '';
  }
  function sources(ids: string[]): string {
    return ids.map(id => {
      const source = PACK.sources.find(s => s.id === id);
      return source ? `<a class="source-link" href="${escape(source.url)}" target="_blank" rel="noopener noreferrer">${escape(source.publisher)} · ${escape(source.title)} <span aria-hidden="true">↗</span></a>` : '';
    }).join('');
  }
  function chips(ids: string[], kind = ''): string {
    return ids.length ? ids.map(id => `<span class="chip ${kind}">${escape(friendly(id))}</span>`).join('') : '<span class="muted small">None recorded</span>';
  }
  function safety(a: Analysis, compact = false): string {
    const s = a.safety;
    return `<section class="safety-card ${escape(s.level)} ${compact ? 'compact' : ''}" aria-label="Research safety check" ${s.level === 'emergency' ? 'role="alert"' : ''}>
      <div class="safety-icon">${icons.shield}</div><div><div class="eyebrow">Independent rule check</div><h3>${escape(s.title)}</h3><p>${escape(s.message)}</p>
      ${!compact && s.reasons.length ? `<ul class="plain-list">${s.reasons.map(r => `<li>${escape(r)}</li>`).join('')}</ul>` : ''}
      ${!compact && s.sourceIds.length ? `<div class="source-stack">${sources(s.sourceIds)}</div>` : ''}
      <span class="safety-footnote">Unvalidated research rules. No result establishes safety or excludes illness.</span></div></section>`;
  }
  function scenarioPicker(): string {
    return `<div class="scenario-picker"><label class="eyebrow" for="scenario">Synthetic case</label><div class="input-row"><select id="scenario" aria-label="Load a synthetic case"><option value="">Blank practice case</option>${SCENARIOS.map(s => `<option value="${escape(s.id)}" ${session.scenarioId === s.id ? 'selected' : ''}>${escape(s.title)}</option>`).join('')}</select><button class="icon-button" data-action="new" aria-label="Start a new blank practice case" title="Start a new blank practice case">${icons.cross}</button></div></div>`;
  }
  function observationList(): string {
    const recorded = Object.entries(session.findings).filter(([,f]) => f.state !== 'unreported');
    if (!recorded.length) return '<div class="empty-observations"><span class="empty-ring"></span><p>Your answers will appear here.</p><span class="small muted">Unknown is a useful answer. It never means no.</span></div>';
    return `<ul class="observation-list">${recorded.slice(-7).map(([id, finding]) => `<li><button data-action="edit-question" data-id="${escape(id)}"><span>${escape(friendly(id))}</span><span class="finding-state ${escape(finding.state)}">${escape(stateName[finding.state])}</span></button></li>`).join('')}</ul>${recorded.length > 7 ? `<button class="text-button" data-view="clinical">See all ${recorded.length} answers ${icons.arrow}</button>` : ''}`;
  }
  function interview(a: Analysis): string {
    const locale = translations[session.locale];
    const q: Question | undefined | null = selectedQuestion ? QUESTIONS.find(question => question.id === selectedQuestion) : a.nextQuestion;
    const emergency = a.safety.level === 'emergency';
    const showQuestion = q && !emergency;
    const scenario = SCENARIOS.find(s => s.id === session.scenarioId);
    const progress = Math.min(100, (a.answeredCount / Math.max(1, a.totalQuestions)) * 100);
    return `<div class="workspace-heading"><div><div class="eyebrow">01 / Practice interview</div><h1>One question.<br><span>A clearer picture.</span></h1><p class="lead">Build a structured history, one finding at a time.</p></div><div class="heading-stamp"><span class="stamp-line">LOCAL BY DESIGN</span><span class="stamp-number">01<span> / 04</span></span><span class="stamp-line">RESEARCH PROTOTYPE</span></div></div>
      <div class="interview-layout"><div class="interview-main">
        <div class="case-strip">${scenarioPicker()}<div class="case-description"><span class="tiny-label">PRACTICE CONTEXT</span><p>${escape(scenario?.description ?? 'Use an invented scenario. Do not enter real patient information.')}</p></div></div>
        ${emergency ? safety(a) : ''}
        <section class="question-card" aria-label="Interview question"><div class="question-meta"><span class="section-step">${showQuestion ? q.group === 'emergency' ? '01' : q.group === 'context' ? '02' : '03' : '04'}</span><span>${showQuestion ? q.group === 'emergency' ? 'Warning signs first' : q.group === 'context' ? 'Context matters' : 'Build the history' : 'Review the next step'}</span><span class="question-count">${a.answeredCount} answered</span></div>
        ${showQuestion ? `<div class="question-content" ${session.locale === 'ar' ? 'dir="rtl" lang="ar"' : ''}><div class="eyebrow">${selectedQuestion ? 'Review an answer' : 'Current question'}</div><h2 id="current-question" tabindex="-1">${escape(session.locale === 'ar' ? q.textAr : q.text)}</h2><p class="question-help">${escape(q.explanation)}</p></div>
          <div class="answer-grid" role="group" aria-labelledby="current-question">${([
            ['present', locale.yes, 'This is present', 'check'], ['absent', locale.no, 'Explicitly absent', 'cross'], ['unknown', locale.unsure, 'We do not know', 'question'], ['conflict', locale.conflict, 'Answers disagree', 'flag'],
          ] as const).map(([value,label,hint,icon]) => `<button class="answer-button ${session.findings[q.id]?.state === value ? 'selected' : ''}" data-answer="${value}" data-question="${escape(q.id)}"><span class="answer-symbol">${icons[icon]}</span><span><strong>${escape(label)}</strong><small>${escape(hint)}</small></span><span class="answer-chevron">${icons.arrow}</span></button>`).join('')}</div>
          <div class="question-bottom"><span>${icons.shield} Recorded answers drive the rule check.</span>${selectedQuestion ? '<button class="text-button" data-action="resume">Return to interview</button>' : '<span class="small muted">No probability estimates</span>'}</div>` : `<div class="question-content complete-state"><span class="complete-symbol">${emergency ? icons.flag : icons.book}</span><div class="eyebrow">${emergency ? 'Interview paused' : 'History ready to review'}</div><h2>${emergency ? 'A warning sign takes priority.' : 'Bring the findings together.'}</h2><p>${emergency ? 'This synthetic case has triggered an emergency rule. Further questions do not change that escalation. Review the recorded findings and the handoff.' : 'The available interview questions are complete. This does not establish a diagnosis or rule out illness. The clinical view shows unresolved information and source-linked considerations.'}</p><button class="button primary" data-view="clinical">Review the handoff ${icons.arrow}</button></div>`}
        <progress class="progress-track" aria-label="Interview answers recorded" max="100" value="${progress}"></progress></section>
        ${!emergency && a.answeredCount > 0 ? safety(a, true) : ''}
        <div class="practice-note"><span class="note-number">i</span><p>This is a simulation workspace. The question order and safety rules are research hypotheses, and have not been reviewed for use in patient care.</p></div>
      </div><aside class="session-sidebar"><section class="panel history-panel"><div class="panel-header"><h2>Session record</h2><span class="tiny-tag">SYNTHETIC</span></div><div class="sidebar-stat"><span>${String(a.answeredCount).padStart(2, '0')}</span><p>findings recorded<br><small>in this practice case</small></p></div>${observationList()}<div class="record-footer"><span class="status-dot"></span> Held on this device</div></section>
        <section class="next-panel"><div class="eyebrow">The workflow</div><ol class="workflow-list"><li class="${a.safety.unanswered.length ? 'active' : 'done'}"><span>1</span><div><strong>Check warning signs</strong><small>Independent of the model</small></div></li><li class="${a.safety.unanswered.length ? '' : 'active'}"><span>2</span><div><strong>Gather useful findings</strong><small>Preserve uncertainty</small></div></li><li><span>3</span><div><strong>Prepare the handoff</strong><small>Evidence for human review</small></div></li></ol></section>
        <button class="button outline full-width" data-action="save">${icons.save} Save practice session</button></aside></div>`;
  }
  function clinical(a: Analysis): string {
    const handoff = report || renderHandoff(session, a);
    return `<div class="workspace-heading compact-heading"><div><div class="eyebrow">02 / Healthcare worker workspace</div><h1>Findings, with context.</h1><p class="lead">Inspect the evidence. Keep uncertainty visible.</p></div><button class="button outline" data-action="download">${icons.save} Export handoff</button></div>
      ${safety(a)}
      <div class="clinical-layout"><div><section class="panel"><div class="panel-header"><div><div class="eyebrow">Clinician-facing research output</div><h2>Reference considerations</h2></div><span class="tiny-tag">${a.candidates.length} MATCHES</span></div><p class="section-intro">Lexical and finding overlap with a small teaching pack. This order is not a diagnostic ranking, a calibrated probability, or a complete differential.</p>
      <div class="candidate-list">${a.candidates.length ? a.candidates.map((c,i) => `<article class="candidate"><div class="candidate-heading"><span class="candidate-index">${String(i + 1).padStart(2,'0')}</span><div><h3>${escape(c.condition.name)}</h3><p>${escape(c.condition.summary)}</p></div></div><div class="evidence-grid"><div><span class="tiny-label">SUPPORTING FINDINGS</span><div class="chips">${chips(c.supporting, 'positive')}</div></div><div><span class="tiny-label">CONTRADICTORY FINDINGS</span><div class="chips">${c.contradictory.length ? chips(c.contradictory, 'caution') : '<span class="muted small">No exclusion rules in this seed pack.</span>'}</div></div></div><details class="candidate-details"><summary>Missing information & source evidence</summary><div class="detail-body"><span class="tiny-label">UNRESOLVED FINDINGS</span><div class="chips">${chips(c.missing)}</div><h4>Investigations for professional review</h4><ul>${c.condition.tests.map(t => `<li>${escape(t)}</li>`).join('')}</ul><p>${escape(c.condition.referral)}</p><div class="source-stack">${sources(c.condition.sourceIds)}</div></div></details></article>`).join('') : '<div class="empty-state"><span>' + icons.book + '</span><h3>Start with the findings.</h3><p>Complete some interview questions or load a synthetic case to inspect related reference records.</p><button class="button outline" data-view="interview">Open the interview ' + icons.arrow + '</button></div>'}</div></section>
      <section class="panel observations-panel"><div class="panel-header"><h2>Structured history</h2><span class="tiny-tag">EDITABLE</span></div><p class="section-intro">Explicitly absent, unknown, unreported, and conflicting remain separate states.</p><div class="history-fields"><label for="chief-complaint">Practice case description<input id="chief-complaint" value="${escape(session.chiefComplaint)}" placeholder="Describe an invented presentation" maxlength="2000"></label><label for="setting">Resource setting<select id="setting"><option value="urban" ${session.setting === 'urban' ? 'selected' : ''}>Urban primary care</option><option value="rural" ${session.setting === 'rural' ? 'selected' : ''}>Rural community</option><option value="humanitarian" ${session.setting === 'humanitarian' ? 'selected' : ''}>Humanitarian field clinic</option><option value="no-lab" ${session.setting === 'no-lab' ? 'selected' : ''}>No laboratory access</option></select></label></div><p class="inline-note">Free text is a research note and search cue. It is not a validated warning-sign screen. Use the structured answers below.</p><div class="findings-table">${(['emergency','context','symptom'] as const).map(group => `<details ${group === 'emergency' ? 'open' : ''}><summary>${group === 'emergency' ? 'Warning signs' : group === 'context' ? 'Patient context' : 'Symptoms'}<span>${QUESTIONS.filter(q=>q.group===group).length} fields</span></summary><div>${QUESTIONS.filter(q=>q.group===group).map(q => `<div class="finding-row"><label for="finding-${escape(q.id)}">${escape(q.shortLabel)}</label><select id="finding-${escape(q.id)}" data-finding="${escape(q.id)}">${Object.entries(stateName).map(([value,label]) => `<option value="${value}" ${(session.findings[q.id]?.state ?? 'unreported') === value ? 'selected' : ''}>${label}</option>`).join('')}</select></div>`).join('')}</div></details>`).join('')}</div></section></div>
      <aside class="clinical-sidebar"><section class="panel handoff-panel"><div class="panel-header"><h2>Portable handoff</h2><span class="tiny-tag">${reportEdited ? 'EDITED' : 'DRAFT'}</span></div><p class="section-intro">Review and edit this synthetic summary before exporting. No automatic sharing.</p><label class="sr-only" for="handoff">Editable synthetic clinical handoff</label><textarea id="handoff" class="handoff-text" spellcheck="false" maxlength="20000">${escape(handoff)}</textarea><div class="stack-buttons"><button class="button primary full-width" data-action="download">${icons.save} Download text report</button><button class="button outline full-width" data-action="copy">Copy to clipboard</button>${reportEdited ? '<button class="text-button" data-action="reset-report">Rebuild from recorded findings</button>' : ''}</div></section>
      <section class="panel model-draft-panel"><div class="panel-header"><h2>Optional local model</h2></div><p class="section-intro">${model.status.phase === 'ready' ? 'MedGemma is loaded. Generate a constrained draft for comparison.' : 'The deterministic handoff works now. Install or load MedGemma in Device to test the optional inference adapter.'}</p><button class="button outline full-width" ${model.status.phase !== 'ready' || working ? 'disabled' : ''} data-action="model-summary">${working === 'summary' ? 'Generating…' : 'Generate research draft'}</button>${modelDraft ? `<pre class="model-output">${escape(modelDraft)}</pre>` : ''}${model.status.phase !== 'ready' ? '<button class="text-button" data-view="device">Model setup ' + icons.arrow + '</button>' : ''}</section>
      <section class="limitations-panel"><div class="eyebrow">What remains uncertain</div><ul>${a.limitations.map(l => `<li>${escape(l)}</li>`).join('')}</ul></section></aside></div>`;
  }
  function conditionCard(c: Condition): string {
    return `<article class="reference-card"><div class="reference-card-top"><span class="tiny-label">${escape(c.id.replaceAll('_',' ').toUpperCase())}</span><span class="unreviewed-tag">Unreviewed</span></div><h2>${escape(c.name)}</h2><p>${escape(c.summary)}</p><div class="reference-key"><span>Typical presentation</span><p>${escape(c.typical.join(' · '))}</p></div><details><summary>Read the reference record ${icons.arrow}</summary><div class="detail-body"><h3>Onset & course</h3><p>${escape(c.onset)}</p><h3>Risk factors</h3><ul>${c.riskFactors.map(v=>`<li>${escape(v)}</li>`).join('')}</ul><h3>Warning signs</h3><ul>${c.warningSigns.map(v=>`<li>${escape(v)}</li>`).join('')}</ul><h3>Examination & confirmation</h3><ul>${[...c.examinations,...c.tests].map(v=>`<li>${escape(v)}</li>`).join('')}</ul><h3>Referral</h3><p>${escape(c.referral)}</p><h3>Geographic context</h3><p>${escape(c.geography)}</p><h3>Evidence & limitations</h3><p>${escape(c.evidenceQuality)}</p><p class="small muted">${escape(c.guidelineVersion)}</p><div class="source-stack">${sources(c.sourceIds)}</div></div></details></article>`;
  }
  function reference(): string {
    const conditions = searchConditions(search);
    return `<div class="workspace-heading compact-heading"><div><div class="eyebrow">03 / Local reference pack</div><h1>Small enough to carry.</h1><p class="lead">A transparent starting point for medical knowledge.</p></div><div class="pack-badge"><strong>${PACK.conditions.length}</strong><span>teaching records<br>version ${escape(PACK.version)}</span></div></div>
      <section class="reference-intro"><div><span class="tiny-label">WHAT IS INCLUDED</span><p>Original, source-linked educational summaries. The pack is deliberately small and does not cover primary care comprehensively.</p></div><div><span class="tiny-label">WHAT IS NOT ESTABLISHED</span><p>Clinical completeness, diagnostic performance, and suitability for patient care. All records await independent clinical review.</p></div></section>
      <div class="search-row"><label class="search-field" for="reference-search">${icons.book}<input id="reference-search" type="search" value="${escape(search)}" placeholder="Search conditions, symptoms, or synonyms" autocomplete="off" maxlength="500"></label><span class="small muted">${conditions.length} ${conditions.length === 1 ? 'record' : 'records'}</span></div>
      <div class="reference-grid">${conditions.map(conditionCard).join('') || '<div class="empty-state"><h2>No matching teaching record</h2><p>This pack is incomplete. A missing record does not make a condition unlikely.</p></div>'}</div>
      <section class="source-register panel"><div class="panel-header"><h2>Source register</h2><span class="tiny-tag">${PACK.sources.length} SOURCES</span></div><p class="section-intro">The summaries work offline. Opening an original source requires a connection.</p><div class="source-register-list">${PACK.sources.map(s=>`<article><a href="${escape(s.url)}" target="_blank" rel="noopener noreferrer">${escape(s.title)} <span aria-hidden="true">↗</span></a><div>${escape(s.publisher)} · Published ${escape(s.published)} · Accessed ${escape(s.accessed)}</div><p>${escape(s.license)}</p></article>`).join('')}</div></section>`;
  }
  function modelStorageBusy(): boolean {
    return sourceResolving || working === 'model-remove' || Boolean(modelOperation) || ['checking', 'downloading', 'verifying'].includes(installer.status.phase);
  }
  function modelInstallChanged(status: InstallStatus): void {
    const now = performance.now();
    if (status.phase !== installerPhase || now - installerRenderAt >= 250) {
      installerPhase = status.phase;
      installerRenderAt = now;
      if (view === 'device') render();
    }
  }
  async function configureInstaller(): Promise<void> {
    if (sourceResolving) return;
    sourceResolving = true;
    sourceError = '';
    try {
      const source = await resolveModelSource();
      installer.dispose();
      installer = createModelInstaller(source.spec);
      modelSource = source.kind;
      sourceConfigured = true;
      await installer.inspect();
    } catch {
      sourceError = 'Could not check this installation’s model source. Refresh status to try again.';
    } finally { sourceResolving = false; render(); }
  }
  function device(): string {
    const p = model.status.phase;
    const runtimeBusy = ['verifying', 'loading', 'generating'].includes(p) || working === 'model-load';
    const installation = installer.status;
    const installed = installation.phase === 'installed';
    const storageBusy = modelStorageBusy();
    const unavailable = installation.phase === 'unavailable';
    const partial = installation.receivedBytes > 0 && !installed;
    const canChangeModel = sourceConfigured && !storageBusy && !runtimeBusy;
    const freeStorage = Math.max(0, offline.quota - offline.usage);
    const remaining = Math.max(0, MEDGEMMA.bytes - installation.receivedBytes);
    const modelState = p === 'ready' ? 'Loaded locally' : runtimeBusy ? 'Preparing model' : installed ? 'Saved on device' : installation.phase === 'downloading' ? 'Downloading' : partial ? 'Partly downloaded' : 'Not installed';
    return `<div class="workspace-heading compact-heading"><div><div class="eyebrow">04 / Device & installation</div><h1>Here, on this device.</h1><p class="lead">Inspect what is available. Choose what stays.</p></div><button class="button outline" data-action="refresh-status" ${sourceResolving ? 'disabled' : ''}>Refresh status</button></div>
      <div class="device-status-grid"><section class="device-stat"><span class="tiny-label">NETWORK</span><h2>${navigator.onLine ? 'Connected' : 'Offline'}</h2><p>Connectivity is not needed for the installed reference workspace.</p></section><section class="device-stat"><span class="tiny-label">APP CACHE</span><h2>${offline.ready ? 'Available' : 'Not confirmed'}</h2><p>${offline.ready ? 'Service worker and offline cache detected.' : 'Open the built app through HTTPS or localhost, then wait for installation.'}</p></section><section class="device-stat"><span class="tiny-label">MEDGEMMA 2 E4B</span><h2>${modelState}</h2><p>${p === 'ready' ? 'Running locally in this tab.' : installed ? 'Verified file saved. Load it when you want to use it.' : 'Reference mode works while the optional model is unavailable.'}</p></section></div>
      <div class="device-grid"><section class="panel model-panel"><div class="panel-header"><div><div class="eyebrow">Optional / early preview</div><h2>Install MedGemma 2 E4B.</h2></div><span class="model-mark">M<span>2</span></span></div>
      <p class="section-intro">Download the official checkpoint once, then load it from this browser’s storage. Inference stays on this device.</p>
      <div class="model-requirements"><span>${bytes(MEDGEMMA.bytes)} download</span><span>WebGPU browser</span><span>Capable device required</span></div>
      <p class="inline-note">Loading a ${bytes(MEDGEMMA.bytes)} model needs additional memory. Low-cost phones may not have enough. Successful loading and clinical performance are separate questions.</p>
      ${!installed ? `<div class="model-source-note">${unavailable ? `<strong>Use the official model file</strong><p><a href="${escape(MEDGEMMA.pageUrl)}" target="_blank" rel="noopener noreferrer">Download the official checkpoint on Hugging Face ↗</a> after accepting its terms, then select the file below to load it for this tab.</p>` : modelSource === 'bundled' ? `<strong>Model supplied with this installation</strong><p>This app’s server provides the pinned checkpoint. No Hugging Face token is needed here. Review the <a href="${escape(MEDGEMMA.termsUrl)}" target="_blank" rel="noopener noreferrer">model terms</a> before use.</p>` : `<strong>Get access to the official model</strong><ol><li><a href="${escape(MEDGEMMA.pageUrl)}" target="_blank" rel="noopener noreferrer">Accept terms on Hugging Face ↗</a> using your own account.</li><li><a href="https://huggingface.co/settings/tokens" target="_blank" rel="noopener noreferrer">Create a read token ↗</a> with access to this gated repository, then enter it below.</li></ol>`}</div>` : ''}
      ${sourceError ? `<p class="inline-note model-install-error" role="alert">${escape(sourceError)}</p>` : ''}
      ${!installed && !unavailable ? `<form id="model-download-form" class="model-download-form">${modelSource === 'huggingface' ? `<label for="model-token">Hugging Face read token<input id="model-token" type="password" maxlength="253" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="hf_…" aria-describedby="model-token-help" ${!canChangeModel ? 'disabled' : ''}></label><p id="model-token-help" class="small muted">Used only to request the model from Hugging Face. Cleared from this form when the download starts; never saved by this app. No practice-case information is sent.</p>` : ''}<button class="button primary" type="submit" ${!canChangeModel ? 'disabled' : ''}>${sourceResolving ? 'Checking model source…' : storageBusy ? installation.phase === 'verifying' ? 'Verifying model…' : modelOperation === 'import' ? 'Importing model…' : 'Downloading model…' : partial ? 'Resume download' : 'Install MedGemma'} ${icons.arrow}</button></form>` : ''}
      <div class="model-install-status ${installation.phase === 'error' || unavailable ? 'has-error' : ''}" role="status"><span class="status-dot ${installation.phase === 'error' || unavailable ? 'warning' : ''}"></span><span>${sourceResolving ? 'Checking the available model source and saved file…' : escape(installation.message)}</span></div>
      ${(storageBusy || partial) && installation.totalBytes > 0 ? `<div class="model-install-progress"><div class="download-counts"><span>${bytes(installation.receivedBytes)} / ${bytes(installation.totalBytes)}</span><span>${Math.round(Math.min(1, Math.max(0, installation.progress)) * 100)}%</span></div><progress aria-label="Model download progress" max="1" value="${Math.min(1, Math.max(0, installation.progress))}"></progress>${modelOperation ? `<button class="button outline" data-action="model-pause">${modelOperation === 'import' ? 'Pause import' : 'Pause download'}</button>` : ''}</div>` : ''}
      ${!installed && !unavailable ? `<p class="small muted storage-note">${offline.quota ? `This browser reports ${bytes(freeStorage)} of free storage. ${freeStorage < remaining ? `About ${bytes(remaining)} more is needed for this file, plus working space.` : 'Storage is checked again before saving.'}` : `Allow at least ${bytes(MEDGEMMA.bytes)} of free browser storage, plus working space.`} Partial downloads stay on this device. ${modelSource === 'huggingface' ? 'Enter a read token again to resume.' : 'Resume without starting the download again.'} ${offline.persisted ? 'Browser eviction protection is enabled.' : 'The browser may clear this file when storage is low.'}</p>` : ''}
      ${installed ? `<div class="model-installed-actions"><p class="model-saved-note">${icons.check}<span>Official checkpoint verified and saved · ${bytes(MEDGEMMA.bytes)}</span></p><div class="model-actions">${p === 'ready' ? '<button class="button outline" data-action="unload">Unload model</button>' : `<button class="button primary" data-action="model-load" ${runtimeBusy || storageBusy ? 'disabled' : ''}>${runtimeBusy ? 'Preparing local model…' : 'Load installed model'} ${icons.arrow}</button>`}<button class="button danger-text" data-action="model-remove-request" ${runtimeBusy || storageBusy ? 'disabled' : ''}>Remove downloaded model</button></div><p class="small muted">The saved file survives a normal reload. Load it once while this app’s runtime files are reachable to prepare for offline inference. Loading uses this tab’s memory and is always your choice.</p></div>` : ''}
      ${removeModelConfirmation ? `<div class="model-remove-confirm" role="alert"><h3>Remove the saved model?</h3><p>This deletes the model file from this browser. Using it again will require another ${bytes(MEDGEMMA.bytes)} download or import.</p><div class="model-actions"><button class="button outline" data-action="model-remove-cancel" ${storageBusy ? 'disabled' : ''}>Keep model</button><button class="button danger-text" data-action="model-remove-confirm" ${storageBusy || runtimeBusy ? 'disabled' : ''}>${working === 'model-remove' ? 'Removing model…' : 'Remove model'}</button></div></div>` : ''}
      ${partial && !storageBusy && !removeModelConfirmation ? '<button class="button danger-text" data-action="model-remove-request">Remove partial download</button>' : ''}
      ${!installed ? `<details class="model-import"><summary>Already downloaded the model? ${icons.arrow}</summary><div class="detail-body"><p class="small">Choose the official <code>${escape(MEDGEMMA.filename)}</code> file. Its size and SHA-256 are checked against the pinned provider metadata automatically.</p><form id="model-import-form"><label for="model-file">Official model file<input id="model-file" type="file" accept=".litertlm" ${!canChangeModel ? 'disabled' : ''}></label>${modelFile ? `<p class="file-selected">${escape(modelFile.name)} · ${bytes(modelFile.size)}</p>` : ''}<button class="button outline" type="submit" ${!canChangeModel || !modelFile ? 'disabled' : ''}>${unavailable ? 'Load local model file' : 'Import model file'} ${icons.arrow}</button>${!unavailable ? `<button class="button outline" type="button" data-action="model-load-local" ${!canChangeModel || !modelFile ? 'disabled' : ''}>Load file for this tab</button>` : ''}<p class="small muted">${unavailable ? 'Persistent browser storage is unavailable. The selected official file can be loaded for this tab; you will need to select it again after a reload.' : 'Import makes a verified copy in this browser’s storage. If space is limited, Load file for this tab uses your selected file directly; you will need to select it again after a reload.'}</p></form></div></details>` : ''}
      <div class="model-status" role="status"><span class="status-dot ${p === 'error' || p === 'unavailable' ? 'warning' : ''}"></span><span>${escape(model.status.message)}</span></div>${typeof model.status.progress === 'number' ? `<progress aria-label="Model preparation progress" max="1" value="${Math.min(1, Math.max(0, model.status.progress))}"></progress>` : ''}${p === 'ready' && !installed ? '<button class="button outline" data-action="unload">Unload model</button>' : ''}
      <details class="model-metadata"><summary>Pinned checkpoint details ${icons.arrow}</summary><div class="detail-body"><dl><dt>File</dt><dd>${escape(MEDGEMMA.filename)}</dd><dt>Size</dt><dd>${MEDGEMMA.bytes.toLocaleString('en-US')} bytes</dd><dt>Revision</dt><dd><code>${escape(MEDGEMMA.revision)}</code></dd><dt>SHA-256</dt><dd><code>${escape(MEDGEMMA.sha256)}</code></dd></dl><a class="source-link" href="${escape(MEDGEMMA.pageUrl)}" target="_blank" rel="noopener noreferrer">Official model repository ↗</a></div></details>
      <a class="source-link" href="https://developers.google.com/edge/litert-lm/models/medgemma-2" target="_blank" rel="noopener noreferrer">Official model & runtime instructions ↗</a></section>
      <div class="device-right"><section class="panel"><div class="panel-header"><h2>Local practice data</h2></div><p class="section-intro">Nothing is automatically uploaded. Saving is optional and stores this synthetic session in this browser. It is not encrypted by the app.</p><dl class="device-facts"><div><dt>Browser storage used</dt><dd>${bytes(offline.usage)}</dd></div><div><dt>Reported storage quota</dt><dd>${offline.quota ? bytes(offline.quota) : 'Unavailable'}</dd></div><div><dt>Eviction protection</dt><dd>${offline.persisted ? 'Persistent storage granted' : 'Not guaranteed'}</dd></div><div><dt>Saved practice session</dt><dd>${savedAvailable ? 'Available' : 'None detected'}</dd></div></dl><div class="stack-buttons"><button class="button outline" data-action="save">Save this practice session</button><button class="button outline" data-action="restore" ${!savedAvailable ? 'disabled' : ''}>Restore saved session</button><button class="button danger-text" data-action="delete">Delete saved practice data</button></div><p class="small muted">Browser storage can be cleared or evicted. Keep an exported copy when needed.</p></section>
      <section class="panel"><div class="panel-header"><h2>Install & take offline</h2></div><p class="section-intro">Serve this app through HTTPS or a local server. Once the app cache is ready, use your browser’s install or “Add to Home Screen” option.</p><button class="button outline full-width" data-action="install" ${!pendingInstall ? 'disabled' : ''}>${pendingInstall ? 'Install this app' : 'Use browser install menu'}</button><p class="small muted">Copying files to a phone alone does not install a PWA. See the deployment documentation for local distribution.</p></section></div></div>
      <section class="panel benchmark-panel"><div class="panel-header"><div><div class="eyebrow">Measure this environment</div><h2>Reference engine benchmark</h2></div><button class="button outline" data-action="benchmark" ${working ? 'disabled' : ''}>${working === 'benchmark' ? 'Measuring…' : 'Run local benchmark'} ${icons.arrow}</button></div><p class="section-intro">Measures software work on this device. It does not measure diagnostic accuracy, model inference speed, energy use, or clinical safety.</p>${benchmarkResult ? `<pre class="benchmark-result">${escape(JSON.stringify(benchmarkResult,null,2))}</pre>` : '<div class="benchmark-empty"><span>No measurement yet.</span><span class="small muted">Results stay in this tab.</span></div>'}</section>`;
  }
  function render(): void {
    // Retain the password input node, never its value in app state or HTML.
    const tokenInput = root.querySelector<HTMLInputElement>('#model-token');
    const focused = document.activeElement instanceof HTMLElement && root.contains(document.activeElement) ? document.activeElement.id : '';
    const selection = document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
    const openDetails = Array.from(root.querySelectorAll('details[open]')).map(el=> el.querySelector('summary')?.textContent ?? '');
    const a = analyze(session);
    const labels = translations[session.locale];
    root.innerHTML = `<a class="skip-link" href="#workspace">Skip to workspace</a><div class="app-shell"><header class="app-header"><a href="#" class="brand" data-action="home" aria-label="DocInABox home"><span class="brand-mark"><span></span><span></span><span></span><span></span></span><span>Doc<span class="brand-light">InA</span>Box<span class="brand-period">.</span></span></a><div class="header-right"><span class="header-status"><span class="status-dot ${navigator.onLine ? '' : 'offline'}"></span>${navigator.onLine ? 'Local workspace' : 'Working offline'}</span><label class="language-select"><span class="sr-only">Interface language</span><select id="locale"><option value="en" ${session.locale==='en'?'selected':''}>EN</option><option value="ar" ${session.locale==='ar'?'selected':''}>العربية · draft</option></select></label><span class="version-tag">v0.1</span></div></header>
      <div class="research-banner"><span class="research-label">RESEARCH ONLY</span><p>Synthetic cases only. Not validated for diagnosis, treatment, or patient care.</p><span class="banner-code">PROTOTYPE 001</span></div>
      <nav class="main-nav" aria-label="Workspace"><div>${(['interview','clinical','reference','device'] as const).map((v,i)=>`<button data-view="${v}" class="nav-item ${view===v?'active':''}" ${view===v?'aria-current="page"':''}><span class="nav-icon">${icons[v==='interview'?'conversation':v==='clinical'?'shield':v==='reference'?'book':'device']}</span>${escape(labels[v])}<span class="nav-number">0${i+1}</span></button>`).join('')}</div><span class="nav-caption">Practice data stays local.</span></nav>
      ${session.locale==='ar'?'<div class="translation-notice" lang="ar" dir="rtl">ترجمة تجريبية غير مراجعة. المراجع والتفاصيل السريرية باللغة الإنجليزية. <span lang="en" dir="ltr">Draft Arabic interface; not clinically validated.</span></div>':''}
      <main id="workspace" tabindex="-1">${view==='interview'?interview(a):view==='clinical'?clinical(a):view==='reference'?reference():device()}</main>
      <footer class="app-footer"><div><span class="footer-mark">+</span><span>Medical intelligence.<br><strong>Designed to stay local.</strong></span></div><p>Independent research summaries. Sources include CDC.<br>Original information is available free at cdc.gov. No endorsement by CDC, HHS, or the U.S. Government.</p><span class="footer-version">UNVALIDATED<br>RESEARCH BUILD</span></footer></div><div class="toast ${toast?'visible':''}" role="status" aria-live="polite">${escape(toast)}</div>`;
    for (const d of root.querySelectorAll('details')) if (openDetails.includes(d.querySelector('summary')?.textContent ?? '')) d.open = true;
    const tokenPlaceholder = root.querySelector<HTMLInputElement>('#model-token');
    if (tokenInput && tokenPlaceholder) {
      tokenInput.disabled = tokenPlaceholder.disabled;
      tokenPlaceholder.replaceWith(tokenInput);
    }
    const fileInput = root.querySelector<HTMLInputElement>('#model-file');
    if (modelFile && fileInput) {
      try { const transfer = new DataTransfer(); transfer.items.add(modelFile); fileInput.files = transfer.files; } catch { /* The selected File is retained separately when browser assignment is unavailable. */ }
    }
    if (focused) {
      const el = document.getElementById(focused);
      el?.focus({ preventScroll: true });
      if (selection && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && ['text','search','url','tel','password'].includes(el.type)) {
        try { el.setSelectionRange(selection[0], selection[1]); } catch { /* Non-text inputs have no selection. */ }
      }
    }
  }
  async function refreshStatus(): Promise<void> {
    try { offline = await getOfflineStatus(); } catch { /* Storage can be denied; reference mode still works. */ }
  }
  async function requestModelPersistence(): Promise<void> {
    // Ask only after an explicit install/import action. Denial does not prevent use.
    try { await navigator.storage?.persist?.(); } catch { /* Best effort; the eviction note reports the actual result. */ }
    await refreshStatus();
    if (view === 'device') render();
  }
  function selectedModelIsOfficial(): boolean {
    if (!modelFile) { announce('Choose the official MedGemma model file.'); return false; }
    if (modelFile.size !== MEDGEMMA.bytes) {
      announce(`The selected file does not match the official ${bytes(MEDGEMMA.bytes)} MedGemma checkpoint. Choose ${MEDGEMMA.filename}.`);
      return false;
    }
    return true;
  }
  async function loadSelectedModel(): Promise<void> {
    if (modelStorageBusy() || working || ['verifying', 'loading', 'generating'].includes(model.status.phase) || !selectedModelIsOfficial()) return;
    working = 'model-load'; render();
    try { await model.initialize(modelFile!, MEDGEMMA.sha256, () => render()); }
    finally { working = ''; render(); }
  }
  async function action(name: string, target: HTMLElement): Promise<void> {
    if (name === 'new') { setSession(createSession()); selectedQuestion = null; view='interview'; render(); return; }
    if (name === 'home') { view='interview'; render(); return; }
    if (name === 'edit-question') { selectedQuestion=target.dataset.id ?? null; view='interview'; render(); document.getElementById('current-question')?.focus({preventScroll:true}); return; }
    if (name === 'resume') { selectedQuestion=null; render(); return; }
    if (name === 'save') { await saveSession(session); savedAvailable=true; await refreshStatus(); announce('Synthetic practice session saved on this device.'); return; }
    if (name === 'restore') { const saved=await restoreSession(); if(saved) { setSession(saved); selectedQuestion=null; view='interview'; announce('Saved practice session restored.'); } else { savedAvailable=false; announce('No saved practice session was found.'); } return; }
    if (name === 'delete') { await deleteSession(); savedAvailable=false; await refreshStatus(); announce('Saved practice data deleted. The current unsaved case remains in this tab.'); return; }
    if (name === 'download') {
      const content=report || renderHandoff(session,analyze(session));
      const url=URL.createObjectURL(new Blob([content],{type:'text/plain;charset=utf-8'}));
      const link=document.createElement('a'); link.href=url; link.download=`docinabox-synthetic-handoff-${new Date().toISOString().slice(0,10)}.txt`; link.click(); setTimeout(()=>URL.revokeObjectURL(url),1000); announce('Synthetic handoff exported as a text file.'); return;
    }
    if (name === 'copy') { await navigator.clipboard.writeText(report || renderHandoff(session,analyze(session))); announce('Synthetic handoff copied to your clipboard.'); return; }
    if (name === 'reset-report') { report=''; reportEdited=false; render(); return; }
    if (name === 'refresh-status') { await refreshStatus(); if (!sourceConfigured) await configureInstaller(); else { await installer.inspect(); sourceError=''; } render(); return; }
    if (name === 'benchmark') { working='benchmark'; render(); try { benchmarkResult=await benchmark(); } finally { working=''; render(); } return; }
    if (name === 'unload') { model.dispose(); modelDraft=''; render(); return; }
    if (name === 'model-pause') { installer.pause(); return; }
    if (name === 'model-load-local') { await loadSelectedModel(); return; }
    if (name === 'model-remove-request') { removeModelConfirmation=true; render(); return; }
    if (name === 'model-remove-cancel') { removeModelConfirmation=false; render(); return; }
    if (name === 'model-remove-confirm') {
      if (modelStorageBusy() || working === 'model-load' || ['verifying', 'loading', 'generating'].includes(model.status.phase)) return;
      working='model-remove'; model.dispose(); modelDraft=''; render();
      try {
        await installer.remove();
        removeModelConfirmation=false; modelFile=null;
        await refreshStatus(); announce('Downloaded model removed from this browser.');
      } finally { working=''; render(); }
      return;
    }
    if (name === 'model-load') {
      if (modelStorageBusy() || working) return;
      working='model-load'; render();
      try {
        const file=await installer.getFile();
        if (!file) { await installer.inspect(); throw new Error('The saved model file is no longer available. Install or import it again.'); }
        await model.initialize(file, MEDGEMMA.sha256, () => render());
      } finally { working=''; render(); }
      return;
    }
    if (name === 'model-summary') {
      const requestedRevision = sessionRevision;
      const requestedSession = session;
      const requestedAnalysis = analyze(requestedSession);
      working='summary'; render();
      try {
        const draft = await model.summarize(requestedSession, requestedAnalysis);
        // A draft belongs only to the exact history revision submitted to the worker.
        // Switching cases, editing answers, or changing language invalidates it.
        if (requestedRevision !== sessionRevision) return;
        modelDraft=`${draft.validated?'Structured draft checked; not clinical validation.':'Unvalidated output; do not use for care.'}\n\n${draft.text}\n\n${draft.limitations.join('\n')}`;
      } catch (error) {
        if (requestedRevision === sessionRevision) throw error;
      } finally { working=''; render(); }
      return;
    }
    if (name === 'install' && pendingInstall) { await pendingInstall.prompt(); await pendingInstall.userChoice; pendingInstall=null; render(); }
  }
  root.addEventListener('click', event => {
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>('button,[data-action]') : null;
    if (!target || target instanceof HTMLButtonElement && target.disabled) return;
    const nextView=target.dataset.view as View | undefined;
    if (nextView) { view=nextView; render(); document.getElementById('workspace')?.focus({preventScroll:true}); return; }
    if(target.dataset.answer && target.dataset.question) {
      setSession(answerQuestion(session,target.dataset.question,target.dataset.answer as Answer)); selectedQuestion=null; render(); document.getElementById('current-question')?.focus({preventScroll:true}); return;
    }
    if(target.dataset.action) { event.preventDefault(); void action(target.dataset.action,target).catch(error=>announce(`Could not complete that action: ${error instanceof Error?error.message:'Please try again.'}`)); }
  });
  root.addEventListener('change', event => {
    const target=event.target;
    if(!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return;
    if(target.id==='scenario') { setSession(target.value?loadScenario(target.value):createSession()); selectedQuestion=null; render(); }
    else if(target.id==='locale') { setSession({...session,locale:target.value as Locale}); render(); }
    else if(target.id==='setting') { setSession({...session,setting:target.value as Session['setting']}); render(); }
    else if(target.id==='chief-complaint') { setSession({...session,chiefComplaint:target.value.slice(0,2000)}); render(); }
    else if(target.dataset.finding) { const id=target.dataset.finding; if(target.value==='unreported') {const findings={...session.findings}; delete findings[id]; setSession({...session,findings});} else setSession(answerQuestion(session,id,target.value as Answer)); render(); }
    else if(target.id==='model-file' && target instanceof HTMLInputElement) { modelFile=target.files?.[0] ?? null; render(); }
  });
  root.addEventListener('input', event => {
    const target=event.target;
    if(!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
    if(target.id==='reference-search') { search=target.value.slice(0,500); render(); }
    else if(target.id==='chief-complaint') { setSession({...session,chiefComplaint:target.value.slice(0,2000)}); render(); }
    else if(target.id==='handoff') { report=target.value.slice(0,20000); reportEdited=true; }
  });
  root.addEventListener('submit', event => {
    if (!(event.target instanceof HTMLFormElement) || !['model-download-form', 'model-import-form'].includes(event.target.id)) return;
    event.preventDefault();
    if (!sourceConfigured || modelStorageBusy() || ['verifying', 'loading', 'generating'].includes(model.status.phase)) return;
    if (event.target.id === 'model-download-form') {
      const field = root.querySelector<HTMLInputElement>('#model-token');
      let token = modelSource === 'huggingface' ? field?.value.trim() ?? '' : '';
      if (field) field.value = '';
      if (modelSource === 'huggingface' && !token) { announce('Accept the model terms on Hugging Face, then enter a read token with access to the model.'); return; }
      modelOperation = 'download';
      void requestModelPersistence();
      const download = installer.download(token, modelInstallChanged);
      token = '';
      render();
      void download.then(async () => {
        await refreshStatus();
        if (installer.status.phase === 'installed') announce('MedGemma is verified and saved. Choose Load installed model when you are ready.');
      }).catch(error => announce(error instanceof Error ? error.message : 'The model download could not finish. You can retry or import the official file.'))
        .finally(() => { modelOperation = ''; render(); });
      return;
    }
    if (!selectedModelIsOfficial()) return;
    if (installer.status.phase === 'unavailable') {
      void loadSelectedModel().catch(error => announce(`Model loading failed. ${error instanceof Error ? error.message : 'Reference mode is still available.'}`));
      return;
    }
    modelOperation = 'import';
    void requestModelPersistence();
    void installer.importFile(modelFile!, modelInstallChanged).then(async () => {
      await refreshStatus();
      if (installer.status.phase === 'installed') { modelFile = null; announce('Official model verified and saved. Choose Load installed model when you are ready.'); }
    }).catch(error => announce(error instanceof Error ? error.message : 'The model could not be imported.'))
      .finally(() => { modelOperation = ''; render(); });
    render();
  });
  window.addEventListener('online',()=>render());
  window.addEventListener('offline',()=>render());
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); pendingInstall=event as typeof pendingInstall; render(); });
  navigator.serviceWorker?.addEventListener('controllerchange',()=>{void refreshStatus().then(()=>render());});
  window.addEventListener('offline-status-changed',()=>{void refreshStatus().then(()=>render());});
  render();
  void Promise.all([configureInstaller(),refreshStatus(),restoreSession().then(saved=>{savedAvailable=Boolean(saved);}).catch(()=>{})]).then(()=>render());
}
