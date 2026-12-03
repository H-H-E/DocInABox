import { PACK, QUESTIONS, QUESTION_MAP, retrieveCandidates } from './knowledge';
import { EMERGENCY_IDS, HIGH_RISK_IDS, screenSafety } from './safety';
import type { Analysis, Answer, Candidate, Question, Session } from './types';

export function createSession(): Session {
  const now = new Date().toISOString();
  return { id: crypto.randomUUID(), createdAt: now, updatedAt: now, locale: 'en', setting: 'urban', chiefComplaint: '', notes: '', findings: {}, synthetic: true };
}
export function answerQuestion(session: Session, id: string, state: Answer): Session {
  if (!QUESTION_MAP.has(id)) throw new Error('Unknown question');
  if (!['present', 'absent', 'unknown', 'conflict'].includes(state)) throw new Error('Invalid answer');
  const now = new Date().toISOString();
  return { ...session, updatedAt: now, findings: { ...session.findings, [id]: { state, updatedAt: now, origin: 'user' } } };
}

/** A transparent disagreement heuristic; it is not a Bayesian information-gain estimate. */
export function questionUtility(question: Question, candidates: Candidate[]): number {
  if (!candidates.length) return 0;
  const count = candidates.filter(c => c.condition.supporting.includes(question.id)).length;
  const p = count / candidates.length;
  // p is record-set coverage, NOT disease prevalence or probability of an answer.
  return 4 * p * (1 - p) + count * 0.001;
}
export function nextQuestion(session: Session, candidates = retrieveCandidates(session)): Question | null {
  if (screenSafety(session).level === 'emergency') return null;
  const unreported = (id: string) => !session.findings[id] || session.findings[id].state === 'unreported';
  // Ask each question once. Unknown remains unresolved in safety, but must not trap the user in a loop.
  for (const id of [...EMERGENCY_IDS, ...HIGH_RISK_IDS]) {
    if (unreported(id)) return QUESTION_MAP.get(id) ?? null;
  }
  if (screenSafety(session).level === 'review-required') return null;
  const remaining = QUESTIONS.filter(q => unreported(q.id));
  return remaining.sort((a, b) => questionUtility(b, candidates) - questionUtility(a, candidates) || QUESTIONS.indexOf(a) - QUESTIONS.indexOf(b))[0] ?? null;
}
export function analyze(session: Session): Analysis {
  const safety = screenSafety(session);
  const candidates = retrieveCandidates(session);
  return {
    safety, candidates, nextQuestion: nextQuestion(session, candidates),
    answeredCount: Object.values(session.findings).filter(f => f.state !== 'unreported').length,
    totalQuestions: QUESTIONS.length,
    missing: QUESTIONS.filter(q => !['present', 'absent'].includes(session.findings[q.id]?.state ?? 'unreported')).map(q => q.id),
    contradictions: Object.entries(session.findings).filter(([, f]) => f.state === 'conflict').map(([id]) => id),
    limitations: [
      `Synthetic research only. ${PACK.conditions.length} educational records; no independently reviewed clinical rules.`,
      'A feature-matching score is not a diagnosis, likelihood, calibrated confidence or disease exclusion.',
      'Free text is an unassessed note. Confirm structured answers; a model cannot silently fill them in.',
      'Children, pregnancy or recent postpartum, older adults and immunocompromised people are outside scope.',
      'Missing answers, missing tests and unavailable services never establish safety.',
      'Arabic interface text is a draft translation. English reference content has not been clinically translated.',
    ],
  };
}
