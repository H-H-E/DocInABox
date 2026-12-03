export type Answer = 'present' | 'absent' | 'unknown' | 'conflict';
export type FindingState = Answer | 'unreported';
export type Locale = 'en' | 'ar';
export type ResourceSetting = 'urban' | 'rural' | 'humanitarian' | 'no-lab';
export interface Finding { state: FindingState; updatedAt: string; origin: 'user' | 'synthetic'; }
export interface Session {
  id: string; createdAt: string; updatedAt: string; locale: Locale;
  setting: ResourceSetting; chiefComplaint: string; notes: string;
  findings: Record<string, Finding>; synthetic: true; scenarioId?: string;
}
export interface Question {
  id: string; text: string; textAr: string; shortLabel: string;
  group: 'emergency' | 'context' | 'symptom'; explanation: string;
  sourceIds: string[];
}
export interface Source {
  id: string; title: string; publisher: string; url: string;
  published: string; accessed: string; license: string;
}
export interface Condition {
  id: string; name: string; synonyms: string[]; summary: string;
  typical: string[]; atypical: string[]; onset: string;
  riskFactors: string[]; supporting: string[]; contradicting: string[];
  alternatives: string[]; warningSigns: string[]; examinations: string[];
  tests: string[]; referral: string; geography: string;
  sourceIds: string[]; evidenceQuality: string; guidelineVersion: string;
  reviewStatus: 'unreviewed';
}
export interface KnowledgePack {
  schemaVersion: 1; id: string; version: string; generated: string;
  scope: string; license: string; reviewStatus: 'unreviewed';
  sources: Source[]; conditions: Condition[];
}
export interface Candidate {
  condition: Condition; score: number; supporting: string[];
  contradictory: string[]; missing: string[]; probability: null;
}
export type SafetyLevel = 'emergency' | 'review-required' | 'incomplete' | 'no-trigger';
export interface SafetyResult {
  level: SafetyLevel; title: string; message: string; reasons: string[];
  sourceIds: string[]; unanswered: string[]; blocked: boolean;
}
export interface Analysis {
  safety: SafetyResult; candidates: Candidate[]; nextQuestion: Question | null;
  answeredCount: number; totalQuestions: number; missing: string[];
  contradictions: string[]; limitations: string[];
}
export interface Scenario {
  id: string; title: string; description: string; chiefComplaint: string;
  findings: Record<string, Answer>; expectedSafety: SafetyLevel;
  expectedCandidate?: string; population: string; locale: Locale;
}
