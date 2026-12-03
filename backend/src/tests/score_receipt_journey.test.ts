import './setupEnv.js';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import CareerService from '../services/CareerService.js';
import CareerReadinessService from '../services/CareerReadinessService.js';
import { CareerMatch } from '../models/CareerMatch.js';
import { CareerReadiness } from '../models/CareerReadiness.js';
import { ensureFakeAiService } from './helpers/fakeAiService.js';
import { startHttpHarness, resumeForm, type HttpHarness } from './helpers/httpHarness.js';

/**
 * "Why this score?" receipts add up to the real scores, the what-if shows readiness computed with
 * the real formula, and the journey shows only recorded scores and dated events.
 */

const RESUME = [
  'Ishaan Student',
  'Email: ishaan.student@example.com',
  '',
  'Experience:',
  'Web Development Intern at Example Labs (2024)',
  'Built pages with React and JavaScript.',
  '',
  'Projects:',
  'Hostel Mess API',
  'REST service written in Node.js and Express with MongoDB, tracked with Git.',
  '',
  'Skills:',
  'React, JavaScript, HTML, CSS, Node.js, Express, MongoDB, Git'
].join('\n');

async function upload(h: HttpHarness, token: string) {
  const res = await h.api('POST', '/resumes/upload', { token, form: resumeForm(RESUME) });
  assert.ok([200, 201].includes(res.status), `upload ${res.status}`);
  for (let i = 0; i < 100; i++) {
    const resume = (await h.api('GET', '/resumes/me', { token })).body.data.resume;
    if (resume?.parsingStatus === 'completed') return;
    assert.notEqual(resume?.parsingStatus, 'failed', resume?.parsingError);
    await new Promise(r => setTimeout(r, 100));
  }
  assert.fail('resume was not processed in time');
}

export async function runScoreReceiptJourneyTests() {
  console.log('🧪 Running Score Receipt, What-if Readiness & Journey Tests...');
  await ensureFakeAiService();
  await CareerService.seedInitialTaxonomy();
  const h = await startHttpHarness();

  try {
    const ishaan = await h.registerUser('ishaan');
    const tara = await h.registerUser('tara');
    await upload(h, ishaan.token);
    await CareerReadinessService.evaluateUser(ishaan.userId);
    const uid = new mongoose.Types.ObjectId(ishaan.userId);
    const top = await CareerMatch.findOne({ userId: uid }).sort({ matchScore: -1 }).lean();
    assert.ok(top, 'a career match exists');
    const careerId = String(top.careerId);

    // === Receipt ================================================================================
    const res = await h.api('GET', `/careers/${careerId}/receipt`, { token: ishaan.token });
    assert.equal(res.status, 200);
    const receipt = res.body.data;
    const m = receipt.match;
    assert.equal(m.score, top.matchScore, 'the receipt reproduces the stored match score');
    assert.equal(receipt.stored.matchScore, top.matchScore);
    const sumEarned = m.lines.reduce((s: number, l: { pointsEarned: number }) => s + l.pointsEarned, 0);
    const sumPossible = m.lines.reduce((s: number, l: { pointsPossible: number }) => s + l.pointsPossible, 0);
    assert.equal(sumPossible, m.pointsPossible);
    assert.ok(Math.abs(Math.round((100 * sumEarned / sumPossible) * (1 - m.penalty.value)) - m.score) <= 1, 'the lines add up to the score');
    for (const line of m.lines) {
      assert.equal(line.pointsPossible, line.weight * line.multiplier);
      if (line.status === 'missing') assert.equal(line.pointsEarned, 0);
      else assert.ok(line.credit >= 0.25 * (line.inferredFrom ? 0.7 : 1) - 0.01 && line.credit <= 1, `${line.skillName} credit ${line.credit}`);
      assert.match(line.working, /=/, 'each line shows its working');
    }

    const stored = await CareerReadiness.findOne({ userId: uid, careerId: top.careerId }).lean();
    const rd = receipt.readiness;
    assert.equal(rd.score, stored?.overallScore, 'the receipt reproduces the stored readiness');
    const contributions = rd.dimensions.reduce((s: number, d: { contribution: number }) => s + d.contribution, 0);
    assert.ok(Math.abs(Math.round(contributions * (1 - rd.penalty.value)) - rd.score) <= 1, 'the dimensions add up to readiness');
    assert.equal(rd.education.source, 'none', 'no education entered or read: none, and nothing assumed');
    assert.equal(rd.education.record, 0);
    assert.equal(rd.lines.length, m.lines.length);

    await h.api('PUT', '/users/me', { token: ishaan.token, json: { education: { degree: 'B.Tech', branch: 'Information Technology', grade: { value: 7.4, scale: 10 } } } });
    // Saving education recalculates readiness in the background; wait for it to finish
    for (let i = 0; i < 100; i++) {
      const runs = (await h.api('GET', '/users/me/intelligence-history', { token: ishaan.token })).body.data.runs as Array<{ trigger: string; status: string }>;
      if (runs.some(r => r.trigger === 'profile_changed' && r.status !== 'running')) break;
      await new Promise(r => setTimeout(r, 100));
    }
    const withEducation = (await h.api('GET', `/careers/${careerId}/receipt`, { token: ishaan.token })).body.data.readiness;
    assert.equal(withEducation.education.source, 'profile');
    assert.equal(withEducation.education.hasDegree, true);
    assert.equal(withEducation.education.gradeCredit, 0.8, '(0.74 - 0.5) / 0.3');
    assert.ok(withEducation.score >= rd.score, 'recording education can only add to readiness');
    const storedAfterEducation = await CareerReadiness.findOne({ userId: uid, careerId: top.careerId }).lean();
    assert.equal(storedAfterEducation?.overallScore, withEducation.score, 'the recalculated readiness matches the receipt');

    assert.equal((await h.api('GET', '/careers/not-an-id/receipt', { token: ishaan.token })).status, 400);
    assert.equal((await h.api('GET', `/careers/${new mongoose.Types.ObjectId()}/receipt`, { token: ishaan.token })).status, 404);
    assert.equal((await h.api('GET', `/careers/${careerId}/receipt`)).status, 401);
    const taras = (await h.api('GET', `/careers/${careerId}/receipt`, { token: tara.token })).body.data;
    assert.equal(taras.match.score, 0, "another user's receipt uses only their own (empty) evidence");
    assert.equal(taras.stored.matchScore, null);
    console.log(`  ✓ Receipt: ${m.lines.length} lines add up to match ${m.score} and readiness ${rd.score}; education source and grade credit shown`);

    // === What-if readiness ======================================================================
    const now = (await h.api('GET', `/careers/${careerId}/receipt`, { token: ishaan.token })).body.data.readiness.score;
    const missing = m.lines.find((l: { status: string }) => l.status === 'missing');
    assert.ok(missing, 'the top career still has a missing skill to try');
    const whatIf = await h.api('POST', '/careers/what-if', {
      token: ishaan.token,
      json: { changes: [{ type: 'add_project', skills: [missing.skillName], name: 'Practice project' }], careerIds: [careerId] }
    });
    assert.equal(whatIf.status, 200);
    const scenario = whatIf.body.data.careers[0];
    assert.equal(scenario.readinessBefore, now, 'readiness before equals the real readiness');
    assert.ok(scenario.readinessAfter > scenario.readinessBefore, 'a project with a missing skill raises readiness');
    assert.equal(scenario.readinessDelta, scenario.readinessAfter - scenario.readinessBefore);
    assert.ok(scenario.scoreAfter > scenario.scoreBefore);
    assert.equal((await CareerReadiness.findOne({ userId: uid, careerId: top.careerId }).lean())?.overallScore, storedAfterEducation?.overallScore, 'nothing is saved');
    console.log(`  ✓ What-if: adding a ${missing.skillName} project moves match ${scenario.scoreBefore}→${scenario.scoreAfter} and readiness ${scenario.readinessBefore}→${scenario.readinessAfter}`);

    // === Journey ===============================================================================
    const journey = (await h.api('GET', `/users/me/journey?careerId=${careerId}`, { token: ishaan.token })).body.data;
    assert.equal(journey.careerId, careerId);
    assert.equal(journey.basis, 'requested');
    assert.ok(journey.points.length >= 1, 'recorded readiness scores');
    for (let i = 1; i < journey.points.length; i++) assert.ok(new Date(journey.points[i].at) >= new Date(journey.points[i - 1].at), 'in date order');
    assert.equal(journey.latest.readiness, journey.points[journey.points.length - 1].readiness);
    assert.ok(journey.events.some((e: { kind: string }) => e.kind === 'resume_uploaded'), 'the upload is on the timeline');

    const roadmap = (await h.api('GET', `/roadmap/${careerId}`, { token: ishaan.token })).body.data.roadmap;
    const firstTask = roadmap?.phases.flatMap((p: { items: unknown[] }) => p.items)[0] as { _id: string; title: string } | undefined;
    if (firstTask) {
      await h.api('PATCH', `/roadmap/${careerId}/items/${firstTask._id}/status`, { token: ishaan.token, json: { status: 'completed' } });
      const after = (await h.api('GET', `/users/me/journey?careerId=${careerId}`, { token: ishaan.token })).body.data;
      assert.ok(after.events.some((e: { kind: string; title: string }) => e.kind === 'task_completed' && e.title === `Finished: ${firstTask.title}`));
    }

    const fallback = (await h.api('GET', '/users/me/journey', { token: ishaan.token })).body.data;
    assert.ok(['target', 'closest_match'].includes(fallback.basis), 'without a career id: the target or the closest match, and it says which');
    const empty = (await h.api('GET', '/users/me/journey', { token: tara.token })).body.data;
    assert.deepEqual([empty.basis, empty.points, empty.events], ['none', [], []], 'no data: an empty journey, nothing invented');
    assert.match(empty.note, /fewer than two/);
    assert.equal((await h.api('GET', '/users/me/journey?careerId=bad', { token: ishaan.token })).status, 400);
    assert.equal((await h.api('GET', `/users/me/journey?careerId=${new mongoose.Types.ObjectId()}`, { token: ishaan.token })).status, 404);
    console.log(`  ✓ Journey: ${journey.points.length} recorded point(s) and ${journey.events.length} dated event(s); empty for a new user`);

    console.log('✅ Score Receipt, What-if Readiness & Journey Tests Passed\n');
  } finally {
    await h.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  (async () => {
    const mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    try {
      await runScoreReceiptJourneyTests();
    } catch (err) {
      console.error('❌ Score Receipt Test Failed:', err);
      process.exitCode = 1;
    } finally {
      await mongoose.disconnect();
      await mongoServer.stop();
    }
  })();
}
