import { PACK, QUESTIONS } from './knowledge';
import type { Analysis, Session } from './types';

export function renderHandoff(session: Session, analysis: Analysis): string {
  const sourceIds = new Set([...analysis.safety.sourceIds, ...analysis.candidates.slice(0, 5).flatMap(c => c.condition.sourceIds)]);
  const lines = [
    'DOCINABOX | SYNTHETIC RESEARCH HANDOFF',
    'Not a diagnosis, prescription or validated triage decision. Not for clinical use.',
    `Case: ${session.scenarioId ?? 'custom synthetic case'}`, `Created: ${session.createdAt}`,
    `Knowledge pack: ${PACK.id} ${PACK.version} (unreviewed)`, `Setting: ${session.setting}`,
    '', 'INDEPENDENT SAFETY SCREEN', analysis.safety.title, analysis.safety.message,
    ...analysis.safety.reasons.map(r => `- ${r}`),
    '', 'REPORTED CONCERN (unassessed free text)', session.chiefComplaint || '(not provided)',
    '', 'STRUCTURED FINDINGS',
    ...QUESTIONS.map(q => `${q.shortLabel}: ${session.findings[q.id]?.state ?? 'unreported'}`),
    '', 'CONSIDERATIONS FOR RESEARCH REVIEW',
    'Ordering is based on feature counts and lexical overlap, not probabilities. The pack is not exhaustive.',
    ...analysis.candidates.slice(0, 5).flatMap(c => [
      c.condition.name,
      `  Reported supporting features: ${c.supporting.map(id => QUESTIONS.find(q => q.id === id)?.shortLabel ?? id).join(', ') || 'none; text overlap only'}`,
      `  Recorded contrary features: ${c.contradictory.join(', ') || 'none in this limited record; not proof of consistency'}`,
      `  Missing / uncertain features: ${c.missing.join(', ') || 'none of this record’s listed features'}`,
      `  Examinations: ${c.condition.examinations.join('; ')}`,
      `  Tests to discuss with a clinician: ${c.condition.tests.join('; ')}`,
      `  Source IDs: ${c.condition.sourceIds.join(', ')}`,
    ]),
    '', 'RESOURCE CONSTRAINTS',
    session.setting === 'urban' ? 'Local access has not been verified. A clinician must establish available services.' : 'Investigations may not be available locally. Arrange clinical assessment / referral; lack of testing cannot rule out disease.',
    '', 'REVIEWER NOTES (unassessed free text)', session.notes || '(none)',
    '', 'SOURCES', ...PACK.sources.filter(s => sourceIds.has(s.id)).map(s => `[${s.id}] ${s.title}. ${s.publisher}. ${s.url} (accessed ${s.accessed})`),
    '', 'LIMITATIONS', ...analysis.limitations.map(l => `- ${l}`),
    '', 'Independent research summaries. Sources include CDC. Original information is available free at cdc.gov. No endorsement by CDC, HHS, or the U.S. Government.',
  ];
  return lines.join('\n');
}
