import './setupEnv.js';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import CareerService from '../services/CareerService.js';
import { CONCEPT_SYNONYMS, INTERVIEW_QUESTION_BANK, roleFamilies, type RoleFamily } from '../seed/interviewQuestionBank.js';
import { conceptCoverage, stem } from '../services/interview/conceptCoverage.js';
import { evaluateAnswer, evaluateHeuristically } from '../services/InterviewEvaluator.js';
import { InterviewSession, type IQuestionItem } from '../models/InterviewSession.js';
import { extractSkills } from '../utils/skillLexicon.js';
import { ensureFakeAiService } from './helpers/fakeAiService.js';
import { startHttpHarness } from './helpers/httpHarness.js';

/**
 * Expected concepts in the interview question bank, and concept coverage in answer feedback:
 * which concepts an answer mentions, by a transparent keyword rule that does not change scores.
 */

const FAMILIES: RoleFamily[] = ['frontend', 'backend', 'data', 'ml', 'devops', 'security', 'design', 'mobile', 'product', 'software'];
const MIN_TECHNICAL_PER_FAMILY = 10;

const question = (expectedConcepts: string[], category = 'technical'): IQuestionItem => ({
  questionId: 'test_q',
  question: 'A list endpoint makes one database query per item. Why is that a problem and how do you fix it?',
  category,
  difficulty: 'medium',
  expectedConcepts
});

export async function runInterviewConceptTests() {
  console.log('🧪 Running Interview Concept Coverage Tests...');

  // === The bank =================================================================================
  assert.equal(INTERVIEW_QUESTION_BANK.length, 178);
  assert.equal(new Set(INTERVIEW_QUESTION_BANK.map(b => b.id)).size, INTERVIEW_QUESTION_BANK.length, 'ids are unique');
  for (const entry of INTERVIEW_QUESTION_BANK) {
    assert.match(entry.id, /^[a-z]+(?:_[a-z0-9]+)+$/, `${entry.id}: id format`);
    assert.ok(entry.expectedConcepts.length >= 3 && entry.expectedConcepts.length <= 6, `${entry.id}: 3-6 expected concepts`);
    assert.equal(new Set(entry.expectedConcepts.map(c => c.toLowerCase())).size, entry.expectedConcepts.length, `${entry.id}: no repeated concept`);
    for (const concept of entry.expectedConcepts) {
      assert.ok(concept.trim().length >= 2 && concept.length <= 60 && concept.split(/\s+/).length <= 9, `${entry.id}: "${concept}" is a short phrase`);
    }
    if (entry.category === 'project' && /\{project\}/.test(entry.text)) assert.deepEqual(entry.needs, ['project']);
    // Family and general questions may name no skill: they are asked whatever the profile holds
    if (!entry.skills && !entry.needs?.some(n => n === 'skill' || n === 'gap' || n === 'jobSkill')) {
      assert.deepEqual(extractSkills(entry.text.replace(/\{\w+\}/g, '')), [], `${entry.id}: names no skill`);
    }
  }
  const allConcepts = new Set(INTERVIEW_QUESTION_BANK.flatMap(b => b.expectedConcepts.map(c => c.toLowerCase())));
  for (const [key, synonyms] of Object.entries(CONCEPT_SYNONYMS)) {
    assert.ok(allConcepts.has(key), `synonyms for "${key}" belong to a concept in the bank`);
    assert.ok(synonyms.length > 0 && synonyms.every(s => s.trim().length > 0), `"${key}" has usable synonyms`);
  }
  for (const family of FAMILIES) {
    const technical = INTERVIEW_QUESTION_BANK.filter(b => b.category === 'technical' && b.families?.includes(family));
    assert.ok(technical.length >= MIN_TECHNICAL_PER_FAMILY, `${family}: ${technical.length} family technical questions`);
    assert.ok(new Set(technical.map(b => b.difficulty)).size === 3, `${family}: easy, medium and hard questions`);
  }
  for (const [title, family] of [['Frontend Developer', 'frontend'], ['Backend Engineer', 'backend'], ['Data Analyst', 'data'], ['Machine Learning Engineer', 'ml'], ['DevOps Engineer', 'devops'], ['Security Analyst', 'security'], ['UX Designer', 'design'], ['Android Developer', 'mobile'], ['Product Manager', 'product'], ['Astronaut', 'software']] as const) {
    const families = roleFamilies(title);
    assert.ok(families.includes(family), `${title} -> ${family}`);
    const eligible = INTERVIEW_QUESTION_BANK.filter(b => b.category === 'technical' && b.families?.some(f => families.includes(f)));
    assert.ok(eligible.length >= MIN_TECHNICAL_PER_FAMILY, `${title}: ${eligible.length} eligible family questions`);
  }
  assert.ok(INTERVIEW_QUESTION_BANK.filter(b => b.category === 'behavioral').length >= 19);
  assert.ok(INTERVIEW_QUESTION_BANK.filter(b => b.category === 'project').length >= 13);
  console.log(`  ✓ Bank: ${INTERVIEW_QUESTION_BANK.length} questions, unique ids, 3-6 short concepts each, at least ${MIN_TECHNICAL_PER_FAMILY} technical questions for every role family`);

  // === The coverage rule ==========================================================================
  assert.equal(stem('indexes'), stem('index'));
  assert.equal(stem('caching'), stem('cache'));
  assert.equal(stem('retries'), stem('retry'));
  assert.equal(stem('optimise'), stem('optimize'));
  assert.equal(stem('colour'), stem('color'));
  const nPlusOne = ['N+1 query problem', 'Batch or join the lookups', 'Eager loading', 'Measure the query count'];
  const answer =
    'Each item triggers its own query, which is the classic N+1 problem. I would batch the lookups into a single IN query or use a join, ' +
    'and check the query log to count the queries before and after.';
  assert.deepEqual(conceptCoverage(answer, nPlusOne), { covered: ['N+1 query problem', 'Batch or join the lookups', 'Measure the query count'], missing: ['Eager loading'], total: 4 });
  assert.deepEqual(conceptCoverage('I would preload the related rows in one go.', nPlusOne).covered, ['Eager loading'], 'a listed synonym counts');
  assert.deepEqual(conceptCoverage('', nPlusOne), { covered: [], missing: nPlusOne, total: 4 });
  assert.deepEqual(conceptCoverage('I like cricket and films.', nPlusOne).covered, [], 'an off-topic answer covers nothing');
  assert.deepEqual(conceptCoverage('LOADING... EAGER? yes: eager-loading!', ['Eager loading']).covered, ['Eager loading'], 'case and punctuation do not matter');
  // "STAR: result with a number" needs a number; the label prefix is not a key word
  const star = ['Situation and task', 'STAR: result with a number'];
  assert.deepEqual(conceptCoverage('The result was good.', star).covered, []);
  assert.deepEqual(conceptCoverage('My task was the login page; it cut sign-in errors by 40%.', star).covered, star);
  // Three or more key words: at least half (rounded up) are needed
  assert.deepEqual(conceptCoverage('Put an index on the join key column.', ['Index on the join column']).covered, ['Index on the join column']);
  assert.deepEqual(conceptCoverage('We added a column.', ['Index on the join column']).covered, []);
  // A long synonym word also matches longer forms ("validat" -> "validation")
  assert.deepEqual(conceptCoverage('Input validation on every field.', ['Input validation']).covered, ['Input validation']);
  assert.deepEqual(conceptCoverage('x', []), { covered: [], missing: [], total: 0 });
  console.log('  ✓ Rule: case and punctuation ignored, simple stems, half of three or more key words, listed synonyms, "#number"');

  // === Feedback carries coverage; scores are unchanged =====================================================
  const longAnswer =
    'This is the N+1 query problem: the endpoint runs one query for the list and then one per item, so a page of 100 items costs 101 round trips to the database. ' +
    'First I would measure it by counting queries in the query log. Then I would batch the lookups, for example a single query with an IN clause over all ids, or a join, ' +
    'because one round trip is far cheaper than a hundred. With an ORM I would use eager loading. Finally I would add a test that fails if the query count grows with the page size.';
  const heuristic = evaluateHeuristically(longAnswer, question(nPlusOne));
  assert.deepEqual(heuristic.conceptCoverage, conceptCoverage(longAnswer, nPlusOne));
  assert.deepEqual(heuristic.conceptCoverage?.missing, []);
  const sameWithoutConcepts = evaluateHeuristically(longAnswer, question([]));
  assert.deepEqual(sameWithoutConcepts.conceptCoverage, { covered: [], missing: [], total: 0 });
  assert.ok(heuristic.score <= 80);
  const empty = await evaluateAnswer('', question(nPlusOne), 'Backend Engineer');
  assert.deepEqual(empty.conceptCoverage, { covered: [], missing: nPlusOne, total: 4 });
  const hindi = await evaluateAnswer('मैंने डेटाबेस में इंडेक्स जोड़ा और क्वेरी को तेज़ किया क्योंकि हर आइटम के लिए अलग क्वेरी चल रही थी', question(nPlusOne), 'Backend Engineer');
  assert.equal(hindi.notScored, true);
  assert.equal(hindi.conceptCoverage, undefined, 'an answer that is not scored gets no coverage');

  const fakeAi = await ensureFakeAiService();
  fakeAi.interview.mode = 'ok';
  fakeAi.interview.rubric = {
    relevance: 5, completeness: 4, specificity: 4, structure: 4, technical_accuracy: 4, is_relevant: true,
    strengths: [], improvements: [], missing_concepts: ['Eager loading'], feedback: 'ok'
  };
  const ai = await evaluateAnswer(answer, question(nPlusOne), 'Backend Engineer');
  assert.equal(ai.source, 'ai');
  assert.deepEqual(ai.missingConcepts, ['Eager loading'], 'the model\'s own judgement is kept as it was');
  assert.deepEqual(ai.conceptCoverage, conceptCoverage(answer, nPlusOne), 'coverage uses the same keyword rule on the AI path');
  fakeAi.interview.mode = 'unavailable';
  console.log('  ✓ Evaluator: rule-based and AI evaluations carry conceptCoverage; empty answers miss everything; unscored answers get none');

  // === Over HTTP ===============================================================================================
  await CareerService.seedInitialTaxonomy();
  fakeAi.questions.mode = 'unavailable';
  const h = await startHttpHarness();
  try {
    const user = await h.registerUser('concepts');
    assert.equal((await h.api('PUT', '/users/me', { token: user.token, json: { targetRole: 'Backend Engineer' } })).status, 200);
    const started = await h.api('POST', '/interviews', { token: user.token, json: { mode: 'technical', questionCount: 4 } });
    assert.equal(started.status, 201);
    const session = started.body.data;
    assert.equal(session.questionSource, 'question_bank');
    for (const q of session.questions) {
      const bank = INTERVIEW_QUESTION_BANK.find(b => b.id === q.questionId.split(':')[0]);
      assert.ok(bank, `${q.questionId} comes from the bank`);
      assert.deepEqual(q.expectedConcepts, bank.expectedConcepts, 'expectedConcepts are returned with each question');
    }

    const first = session.questions[0];
    const reply = `${first.expectedConcepts.join('. ')}. I would explain each of these with an example from my final-year project, because that is where I used them, and then compare the alternatives.`;
    const answered = await h.api('POST', `/interviews/${session._id}/respond`, { token: user.token, json: { questionIndex: 0, candidateResponse: reply } });
    assert.equal(answered.status, 200);
    const coverage = answered.body.data.questions[0].evaluation.conceptCoverage;
    assert.equal(coverage.total, first.expectedConcepts.length);
    assert.deepEqual([...coverage.covered, ...coverage.missing].sort(), [...first.expectedConcepts].sort(), 'covered and missing split the expected concepts');
    assert.deepEqual(coverage.covered, first.expectedConcepts, 'an answer naming every concept covers them all');

    const offTopic = 'I enjoy playing cricket on weekends with my friends and watching films in the evening with family.';
    const second = (await h.api('POST', `/interviews/${session._id}/respond`, { token: user.token, json: { questionIndex: 1, candidateResponse: offTopic } })).body.data.questions[1];
    assert.equal(second.evaluation.conceptCoverage.covered.length, 0);
    assert.equal(second.evaluation.conceptCoverage.missing.length, second.expectedConcepts.length);

    // An answer evaluated before coverage was stored still gets it in the report
    await InterviewSession.updateOne({ _id: session._id }, { $unset: { 'questions.0.evaluation.conceptCoverage': '' } });
    assert.equal((await InterviewSession.findById(session._id).lean())!.questions[0].evaluation!.conceptCoverage, undefined);
    const report = (await h.api('GET', `/interviews/${session._id}/report`, { token: user.token })).body.data;
    assert.deepEqual(report.questions[0].evaluation.conceptCoverage, coverage, 'worked out for older answers');
    assert.deepEqual(report.questions[1].evaluation.conceptCoverage, second.evaluation.conceptCoverage);
    assert.deepEqual(report.questions[0].expectedConcepts, first.expectedConcepts);
    assert.equal(report.questions[2].evaluation, undefined, 'unanswered questions have no evaluation');
    assert.equal((await h.api('GET', `/interviews/${session._id}`, { token: user.token })).body.data.questions[1].evaluation.conceptCoverage.total, second.expectedConcepts.length);
    console.log('  ✓ API: questions return expectedConcepts; respond, session and report return evaluation.conceptCoverage');

    console.log('✅ Interview Concept Coverage Tests Passed\n');
  } finally {
    await h.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  (async () => {
    const mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    try {
      await runInterviewConceptTests();
    } catch (err) {
      console.error('❌ Interview Concept Test Failed:', err);
      process.exitCode = 1;
    } finally {
      await mongoose.disconnect();
      await mongoServer.stop();
    }
  })();
}
