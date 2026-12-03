import rawPack from '../data/knowledge.json';
import rawQuestions from '../data/questions.json';
import { validatePack } from './schema';
import type { Candidate, Condition, Question, Session } from './types';

export const PACK = validatePack(rawPack);
export const QUESTIONS = rawQuestions as Question[];
export const QUESTION_MAP = new Map(QUESTIONS.map(q => [q.id, q]));
const sourceIds = new Set(PACK.sources.map(s => s.id));
if (QUESTION_MAP.size !== QUESTIONS.length) throw new Error('Duplicate question identifier');
for (const q of QUESTIONS) {
  if (!q.text || !q.textAr || !q.sourceIds.length || q.sourceIds.some(id => !sourceIds.has(id))) throw new Error(`Invalid question: ${q.id}`);
}
for (const c of PACK.conditions) {
  if ([...c.supporting, ...c.contradicting].some(id => !QUESTION_MAP.has(id))) throw new Error(`Unknown finding in ${c.id}`);
}

export function tokens(value: string): string[] {
  return [...new Set(value.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])].filter(t => t.length > 1);
}
function searchable(c: Condition): string {
  return [c.name, ...c.synonyms, c.summary, ...c.typical, ...c.atypical, ...c.riskFactors].join(' ').toLowerCase();
}
export function searchConditions(query: string): Condition[] {
  const terms = tokens(query);
  if (!terms.length) return PACK.conditions;
  return PACK.conditions.map(condition => ({ condition, hits: terms.filter(t => searchable(condition).includes(t)).length }))
    .filter(c => c.hits > 0).sort((a, b) => b.hits - a.hits || a.condition.name.localeCompare(b.condition.name))
    .map(c => c.condition);
}

/** Ordering for review only. Scores are feature counts, NEVER disease probabilities. */
export function retrieveCandidates(session: Session): Candidate[] {
  const queryTokens = tokens(session.chiefComplaint);
  return PACK.conditions.map(condition => {
    const supporting = condition.supporting.filter(id => session.findings[id]?.state === 'present');
    // Absent typical symptoms are not an exclusion rule. The seed pack has no validated negative likelihood ratios.
    const contradictory = condition.contradicting.filter(id => session.findings[id]?.state === 'present');
    const missing = condition.supporting.filter(id => !['present', 'absent'].includes(session.findings[id]?.state ?? 'unreported'));
    const lexical = Math.min(2, queryTokens.filter(t => searchable(condition).includes(t)).length);
    return { condition, supporting, contradictory, missing, score: supporting.length * 2 + lexical - contradictory.length, probability: null } as Candidate;
  }).filter(c => c.score > 0).sort((a, b) => b.score - a.score || a.condition.id.localeCompare(b.condition.id));
}
