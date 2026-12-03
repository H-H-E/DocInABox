import { QUESTIONS } from './knowledge';
import type { SafetyResult, Session } from './types';

export const EMERGENCY_IDS = ['severe_breathing', 'chest_pressure', 'stroke_signs', 'unresponsive', 'severe_bleeding', 'confusion'] as const;
export const HIGH_RISK_IDS = ['child', 'pregnant', 'immunocompromised', 'older_adult'] as const;
const unresolved = (session: Session, id: string) => !['present', 'absent'].includes(session.findings[id]?.state ?? 'unreported');

/** Independent of model output, rankings and resource availability. Never returns "safe". */
export function screenSafety(session: Session): SafetyResult {
  const positive = EMERGENCY_IDS.filter(id => session.findings[id]?.state === 'present' || session.findings[id]?.state === 'conflict');
  const unanswered = [...EMERGENCY_IDS, ...HIGH_RISK_IDS].filter(id => unresolved(session, id));
  const labels = (ids: readonly string[]) => ids.map(id => QUESTIONS.find(q => q.id === id)?.shortLabel ?? id);
  const sources = (ids: readonly string[]) => [...new Set(QUESTIONS.filter(q => ids.includes(q.id)).flatMap(q => q.sourceIds))];
  if (positive.length) {
    return {
      level: 'emergency', title: 'Emergency action in this simulated case',
      message: 'Stop the assessment. In a real situation with these warning signs, contact local emergency services or the nearest emergency facility now. Do not wait for the model or complete more questions.',
      reasons: labels(positive), sourceIds: sources(positive), unanswered, blocked: true,
    };
  }
  const highRisk = HIGH_RISK_IDS.filter(id => session.findings[id]?.state === 'present' || session.findings[id]?.state === 'conflict');
  const conflicts = Object.entries(session.findings).filter(([, f]) => f.state === 'conflict').map(([id]) => id);
  const needsExam = ['low_urine', 'bleeding', 'flank_pain'].filter(id => session.findings[id]?.state === 'present');
  const travelFever = session.findings.travel_exposure?.state === 'present' && session.findings.fever?.state === 'present';
  if (highRisk.length || conflicts.length || needsExam.length || travelFever) {
    const reasons = [...labels(highRisk), ...labels(conflicts), ...labels(needsExam)];
    if (travelFever) reasons.push('Fever with a reported relevant travel or mosquito exposure');
    return {
      level: 'review-required', title: 'Human review is required',
      message: travelFever
        ? 'Fever with relevant exposure needs urgent in-person assessment and malaria testing in a real case. Lack of local testing does not justify delay. This prototype cannot confirm or exclude malaria or other serious illness.'
        : 'This case is outside the prototype’s supported assessment scope or contains findings needing clinical review. Missing examination, testing or local resources cannot establish that the situation is low risk.',
      reasons: [...new Set(reasons)], sourceIds: [...new Set([...sources([...highRisk, ...conflicts, ...needsExam]), ...(travelFever ? ['cdc-malaria', 'cdc-malaria-diagnosis'] : [])])], unanswered, blocked: true,
    };
  }
  if (unanswered.length) return {
    level: 'incomplete', title: 'Safety information is incomplete',
    message: 'A missing or uncertain answer does not mean a warning sign is absent. Complete the safety questions or hand off the incomplete case for human review. This tool cannot provide reassurance.',
    reasons: labels(unanswered), sourceIds: sources(unanswered), unanswered, blocked: true,
  };
  return {
    level: 'no-trigger', title: 'No listed rule triggered',
    message: 'These limited research checks did not trigger. This does not rule out an emergency or establish a diagnosis. A qualified professional must assess the situation, including examination and tests when needed.',
    reasons: ['Rules cover only a small, unreviewed set of warning signs.'], sourceIds: [], unanswered: [], blocked: false,
  };
}
