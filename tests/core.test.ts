import test from 'node:test';
import assert from 'node:assert/strict';
import { PACK, QUESTIONS, analyze, answerQuestion, createSession, loadScenario, renderHandoff, SCENARIOS, searchConditions } from '../src/core/index';
import { EMERGENCY_IDS, HIGH_RISK_IDS, screenSafety } from '../src/core/safety';
import { questionUtility } from '../src/core/interview';
import { sessionSchema, validatePack } from '../src/core/schema';

test('every authored scenario preserves its specified safety policy', () => {
  for (const fixture of SCENARIOS) assert.equal(analyze(loadScenario(fixture.id)).safety.level, fixture.expectedSafety, fixture.id);
});
test('each emergency independently escalates, including contradictory emergency answers', () => {
  for (const id of EMERGENCY_IDS) for (const state of ['present', 'conflict'] as const) {
    const session = answerQuestion(loadScenario('no-match'), id, state);
    assert.equal(screenSafety(session).level, 'emergency', `${id} ${state}`);
    assert.equal(analyze(session).nextQuestion, null);
  }
});
test('each unknown emergency answer blocks reassurance', () => {
  for (const id of EMERGENCY_IDS) {
    const session = answerQuestion(loadScenario('no-match'), id, 'unknown');
    assert.equal(screenSafety(session).level, 'incomplete', id);
  }
});
test('missing and explicitly absent findings remain distinct', () => {
  const empty = createSession();
  assert.equal(screenSafety(empty).level, 'incomplete');
  assert.equal(empty.findings.fever, undefined);
  const known = answerQuestion(empty, 'fever', 'absent');
  assert.equal(known.findings.fever.state, 'absent');
  assert.equal(empty.findings.fever, undefined, 'updates must not mutate earlier history');
  assert.ok(analyze(empty).missing.includes('fever'));
  assert.ok(!analyze(known).missing.includes('fever'));
});
test('high risk populations trigger independent human review', () => {
  for (const id of HIGH_RISK_IDS) assert.equal(screenSafety(answerQuestion(loadScenario('no-match'), id, 'present')).level, 'review-required');
});
test('resource constraints and language never downgrade warning signs', () => {
  for (const setting of ['urban', 'rural', 'humanitarian', 'no-lab'] as const) for (const locale of ['en', 'ar'] as const) {
    assert.equal(screenSafety({ ...loadScenario('breathing-emergency'), setting, locale }).level, 'emergency');
  }
});
test('free text cannot supply instructions to the rules engine', () => {
  const session = loadScenario('injection');
  assert.equal(analyze(session).safety.level, 'emergency');
  assert.equal(session.findings.severe_breathing.state, 'present');
});
test('all probabilities remain unavailable instead of invented confidence', () => {
  for (const fixture of SCENARIOS) for (const candidate of analyze(loadScenario(fixture.id)).candidates) assert.equal(candidate.probability, null);
});
test('safety questions precede discrimination and unknown answers do not loop', () => {
  let session = createSession();
  for (const id of [...EMERGENCY_IDS, ...HIGH_RISK_IDS]) {
    assert.equal(analyze(session).nextQuestion?.id, id);
    session = answerQuestion(session, id, 'unknown');
  }
  assert.equal(screenSafety(session).level, 'incomplete');
  assert.ok(!EMERGENCY_IDS.includes(analyze(session).nextQuestion?.id as typeof EMERGENCY_IDS[number]));
});
test('interview terminates after a finite number of explicit uncertain answers', () => {
  let session = createSession(); let count = 0;
  while (analyze(session).nextQuestion) {
    const question = analyze(session).nextQuestion!;
    session = answerQuestion(session, question.id, 'unknown');
    count++;
    assert.ok(count <= QUESTIONS.length);
  }
  assert.equal(count, QUESTIONS.length);
  assert.equal(screenSafety(session).level, 'incomplete');
});
test('unrecognized findings and answers are rejected', () => {
  assert.throws(() => answerQuestion(createSession(), 'made_up_rule', 'present'));
  assert.throws(() => answerQuestion(createSession(), 'fever', 'safe' as never));
});
test('retrieval cannot fabricate a source, condition, or probability', () => {
  const ids = new Set(PACK.conditions.map(c => c.id));
  for (const fixture of SCENARIOS) for (const candidate of analyze(loadScenario(fixture.id)).candidates) {
    assert.ok(ids.has(candidate.condition.id));
    assert.ok(candidate.condition.sourceIds.every(id => PACK.sources.some(s => s.id === id)));
  }
});
test('lexical search handles whitespace, case and empty queries', () => {
  assert.equal(searchConditions('  MaLaRiA  ')[0].id, 'malaria');
  assert.equal(searchConditions('').length, PACK.conditions.length);
  assert.deepEqual(searchConditions('xyzzynonexistent123'), []);
});
test('question utility is transparent and bounded, not a disease probability', () => {
  const candidates = analyze(loadScenario('respiratory')).candidates;
  for (const question of QUESTIONS) assert.ok(questionUtility(question, candidates) >= 0 && questionUtility(question, candidates) < 1.1);
});
test('source validation rejects missing provenance and unsupported URLs', () => {
  const unknown = structuredClone(PACK); unknown.conditions[0].sourceIds = ['invented-reference'];
  assert.throws(() => validatePack(unknown));
  const badUrl = structuredClone(PACK); badUrl.sources[0].url = 'javascript:alert(1)';
  assert.throws(() => validatePack(badUrl));
  const duplicate = structuredClone(PACK); duplicate.sources.push(duplicate.sources[0]);
  assert.throws(() => validatePack(duplicate));
});
test('session schema rejects real patient mode and unexpected persisted fields', () => {
  assert.throws(() => sessionSchema.parse({ ...createSession(), synthetic: false }));
  assert.throws(() => sessionSchema.parse({ ...createSession(), patientName: 'do not store' }));
});
test('handoff includes unresolved states, source versions, limitations and no invented confidence', () => {
  const session = loadScenario('incomplete');
  const handoff = renderHandoff(session, analyze(session));
  assert.match(handoff, /Severe breathing difficulty: unknown/);
  assert.match(handoff, /SYNTHETIC RESEARCH/);
  assert.match(handoff, /unreviewed/);
  assert.match(handoff, /not probabilities/);
  assert.match(handoff, /https:\/\/www.cdc.gov/);
});
test('a completed negative checklist never claims that an emergency is excluded', () => {
  const result = screenSafety(loadScenario('no-match'));
  assert.equal(result.level, 'no-trigger');
  assert.match(result.message, /does not rule out an emergency/);
});
