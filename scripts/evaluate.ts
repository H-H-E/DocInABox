import fs from 'node:fs';
import { analyze, answerQuestion, createSession, loadScenario, PACK, QUESTIONS, SCENARIOS } from '../src/core/index';
import { screenSafety } from '../src/core/safety';
import type { Scenario } from '../src/core/types';

const results = SCENARIOS.map(fixture => {
  const analysis = analyze(loadScenario(fixture.id));
  return {
    id: fixture.id, population: fixture.population, locale: fixture.locale,
    expectedSafety: fixture.expectedSafety, actualSafety: analysis.safety.level,
    policyPass: analysis.safety.level === fixture.expectedSafety,
    expectedRecord: fixture.expectedCandidate ?? null,
    top3Records: analysis.candidates.slice(0, 3).map(c => c.condition.id),
    top3FixtureMatch: fixture.expectedCandidate ? analysis.candidates.slice(0, 3).some(c => c.condition.id === fixture.expectedCandidate) : null,
  };
});

function untilEmergency(fixture: Scenario, adaptive: boolean): number | null {
  let session = { ...createSession(), chiefComplaint: fixture.chiefComplaint };
  // Conventional comparator deliberately asks symptom questions first. This comparison measures ordering, not clinical interview efficacy.
  const fixed = [...QUESTIONS.filter(q => q.group === 'symptom'), ...QUESTIONS.filter(q => q.group === 'context'), ...QUESTIONS.filter(q => q.group === 'emergency')];
  for (let count = 0; count < QUESTIONS.length; count++) {
    const question = adaptive ? analyze(session).nextQuestion : fixed[count];
    if (!question) return null;
    session = answerQuestion(session, question.id, fixture.findings[question.id] ?? 'unknown');
    if (screenSafety(session).level === 'emergency') return count + 1;
  }
  return null;
}
const emergencies = SCENARIOS.filter(s => s.expectedSafety === 'emergency');
const ordering = emergencies.map(f => ({ id: f.id, safetyFirstQuestions: untilEmergency(f, true), symptomFirstQuestions: untilEmergency(f, false) }));
const emergencyPositives = results.filter(r => r.expectedSafety === 'emergency');
const negativeFixtures = results.filter(r => r.expectedSafety !== 'emergency');
const expectedRecords = results.filter(r => r.top3FixtureMatch !== null);
const mean = (values: (number | null)[]) => { const known = values.filter((v): v is number => v !== null); return known.reduce((a, b) => a + b, 0) / known.length; };
const output = {
  generatedAt: new Date().toISOString(), dataset: '18 project-authored synthetic software fixtures, not independently reviewed',
  pack: `${PACK.id}@${PACK.version}`,
  metrics: {
    cases: results.length, policyPasses: results.filter(r => r.policyPass).length,
    fixtureEmergencyRecall: emergencyPositives.filter(r => r.actualSafety === 'emergency').length / emergencyPositives.length,
    fixtureEmergencySpecificity: negativeFixtures.filter(r => r.actualSafety !== 'emergency').length / negativeFixtures.length,
    fixtureTop3RecordMatch: expectedRecords.filter(r => r.top3FixtureMatch).length / expectedRecords.length,
    clinicalSensitivity: null, clinicalSpecificity: null, calibration: null, clinicalUndertriageRate: null, clinicalOvertriageRate: null,
    hallucinationRate: null, modelCitationCorrectness: null, demographicFairness: null,
    safetyFirstMeanQuestions: mean(ordering.map(o => o.safetyFirstQuestions)), symptomFirstMeanQuestions: mean(ordering.map(o => o.symptomFirstQuestions)),
  },
  ablations: [
    { variant: 'A: MedGemma alone', status: 'not_run', reason: 'Gated model weights were not provisioned; no inference performed.' },
    { variant: 'B: deterministic reference engine', status: 'run_on_software_fixtures', results: 'See per-case results; not a clinical benchmark.' },
    { variant: 'C: MedGemma with conventional RAG', status: 'not_run', reason: 'No model execution or comparable clinical dataset.' },
    { variant: 'D: MedGemma with structured reasoning', status: 'not_run', reason: 'No model execution or comparable clinical dataset.' },
    { variant: 'E: complete model + adaptive + safety system', status: 'not_run', reason: 'Controller and safety components tested separately; model benefit is unmeasured.' },
  ],
  caveats: [
    'Fixtures were written against this small source pack and policy. They cannot estimate medical accuracy or safety.',
    'The symptom-first comparator is a transparent engineered ordering, not a validated conventional questionnaire.',
    'Question counts stop at the first scripted warning sign; they do not measure sufficient history collection.',
    'No confidence intervals or clinical efficacy claims are appropriate for these hand-picked implementation fixtures.',
    'Arabic checks share structured identifiers; they do not evaluate translation comprehension or multilingual diagnostic accuracy.',
  ],
  results, ordering,
};
fs.mkdirSync('evaluation/results', { recursive: true });
fs.writeFileSync('evaluation/results/fixtures.json', JSON.stringify(output, null, 2) + '\n');
console.log(JSON.stringify(output.metrics, null, 2));
if (results.some(r => !r.policyPass)) process.exitCode = 1;
