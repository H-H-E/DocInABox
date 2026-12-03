import { z } from 'zod';
import type { KnowledgePack } from './types';

const text = z.string().min(1).max(4000);
const id = z.string().regex(/^[a-z][a-z0-9-]{1,80}$/);
const list = z.array(text).max(80);
export const sourceSchema = z.object({
  id, title: text, publisher: text,
  url: z.string().url().refine(v => v.startsWith('https://'), 'Sources must use HTTPS'),
  published: text, accessed: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), license: text,
}).strict();
export const conditionSchema = z.object({
  id, name: text, synonyms: list, summary: text, typical: list, atypical: list,
  onset: text, riskFactors: list, supporting: list, contradicting: list,
  alternatives: list, warningSigns: list, examinations: list, tests: list,
  referral: text, geography: text, sourceIds: z.array(id).min(1),
  evidenceQuality: text, guidelineVersion: text, reviewStatus: z.literal('unreviewed'),
}).strict();
export const packSchema = z.object({
  schemaVersion: z.literal(1), id, version: z.string().regex(/^\d+\.\d+\.\d+$/),
  generated: text, scope: text, license: text, reviewStatus: z.literal('unreviewed'),
  sources: z.array(sourceSchema).min(1).max(5000),
  conditions: z.array(conditionSchema).min(1).max(10000),
}).strict();

export function validatePack(input: unknown): KnowledgePack {
  const pack = packSchema.parse(input);
  const sources = new Set(pack.sources.map(s => s.id));
  if (sources.size !== pack.sources.length) throw new Error('Duplicate source identifier');
  if (new Set(pack.conditions.map(c => c.id)).size !== pack.conditions.length) throw new Error('Duplicate condition identifier');
  for (const condition of pack.conditions) {
    if (condition.sourceIds.some(source => !sources.has(source))) throw new Error(`Unknown source in ${condition.id}`);
    if (condition.supporting.some(f => condition.contradicting.includes(f))) throw new Error(`Conflicting schema in ${condition.id}`);
  }
  return pack;
}

export const answerSchema = z.enum(['present', 'absent', 'unknown', 'conflict', 'unreported']);
export const sessionSchema = z.object({
  id: z.string().min(1).max(100), createdAt: text, updatedAt: text,
  locale: z.enum(['en', 'ar']), setting: z.enum(['urban', 'rural', 'humanitarian', 'no-lab']),
  chiefComplaint: z.string().max(2000), notes: z.string().max(6000), synthetic: z.literal(true),
  scenarioId: z.string().optional(),
  findings: z.record(z.string(), z.object({
    state: answerSchema, updatedAt: text, origin: z.enum(['user', 'synthetic']),
  }).strict()),
}).strict();
