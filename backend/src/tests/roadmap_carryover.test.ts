import './setupEnv.js';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import CareerService from '../services/CareerService.js';
import { Recommendation } from '../models/Recommendation.js';
import { CareerMatch } from '../models/CareerMatch.js';
import { Career } from '../models/Career.js';
import { phaseTitleFor, taskTypeFor } from '../services/RoadmapTasks.js';
import { assessableSkill } from '../services/SkillAssessmentService.js';
import { ensureFakeAiService } from './helpers/fakeAiService.js';
import { startHttpHarness, resumeForm, type HttpHarness } from './helpers/httpHarness.js';

/**
 * Roadmaps that follow the student across careers: tasks tagged by kind with hours, phases named
 * by their content, finished tasks carried over to another career's roadmap, the history of
 * automatic changes, and the student's record.
 */

const RESUME = [
  'Meera Student',
  'Email: meera.student@example.com',
  '',
  'Projects:',
  'College Fest Website',
  'Responsive site built with HTML, CSS and JavaScript.',
  '',
  'Skills:',
  'HTML, CSS, JavaScript, Python'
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

const itemsOf = (roadmap: any) => roadmap.phases.flatMap((p: any) => p.items) as any[];

export async function runRoadmapCarryOverTests() {
  console.log('🧪 Running Roadmap Carry-over & Student Record Tests...');

  // === Pure helpers ========================================================================
  assert.equal(taskTypeFor('Learning Resources'), 'course');
  assert.equal(taskTypeFor('Certifications'), 'course');
  assert.equal(taskTypeFor('Projects'), 'project');
  assert.equal(taskTypeFor('Skill Check'), 'skill_check');
  assert.equal(taskTypeFor('Resume Improvements'), 'resume');
  assert.equal(phaseTitleFor([{ targetSkill: 'SQL', taskType: 'course' }, { targetSkill: 'Git', taskType: 'skill_check' }]), 'Learn SQL and Git');
  assert.equal(phaseTitleFor([{ targetSkill: 'React', taskType: 'project' }, { targetSkill: 'React', taskType: 'resume' }]), 'Build with React');
  assert.equal(
    phaseTitleFor(['A', 'B', 'C', 'D', 'E'].map(s => ({ targetSkill: s, taskType: 'course' as const }))),
    'Learn A, B, C and 2 more'
  );
  assert.equal(phaseTitleFor([{ targetSkill: 'Docker', taskType: 'course' }, { targetSkill: 'Docker', taskType: 'project' }]), 'Docker: learn and build');
  console.log('  ✓ Task kinds and phase names come from the tasks themselves');

  await ensureFakeAiService();
  await CareerService.seedInitialTaxonomy();
  const h = await startHttpHarness();

  try {
    const meera = await h.registerUser('meera');
    const kabir = await h.registerUser('kabir');
    await upload(h, meera.token);
    const uid = new mongoose.Types.ObjectId(meera.userId);

    // Two of Meera's focus careers that share a learning task
    let shared: { a: string; b: string; title: string } | null = null;
    for (let i = 0; i < 50 && !shared; i++) {
      const matches = await CareerMatch.find({ userId: uid }).sort({ matchScore: -1 }).lean();
      const byCareer = new Map<string, Set<string>>();
      for (const rec of await Recommendation.find({ userId: uid, category: 'Learning Resources' }).lean()) {
        const key = String(rec.careerId);
        if (!byCareer.has(key)) byCareer.set(key, new Set());
        byCareer.get(key)!.add(rec.title);
      }
      const ids = matches.map(m => String(m.careerId)).filter(id => byCareer.has(id));
      for (let x = 0; x < ids.length && !shared; x++) {
        for (let y = x + 1; y < ids.length && !shared; y++) {
          const title = [...byCareer.get(ids[x])!].find(t => byCareer.get(ids[y])!.has(t));
          if (title) shared = { a: ids[x], b: ids[y], title };
        }
      }
      if (!shared) await new Promise(r => setTimeout(r, 100));
    }
    assert.ok(shared, 'two focus careers share a learning task');
    const careerA = await Career.findById(shared.a).lean();
    assert.ok(careerA);

    // === Tasks, hours and phase names ======================================================
    const roadmapA = (await h.api('GET', `/roadmap/${shared.a}`, { token: meera.token })).body.data.roadmap;
    const itemsA = itemsOf(roadmapA);
    assert.ok(itemsA.length > 0);
    for (const phase of roadmapA.phases) assert.ok(!/^Phase \d/.test(phase.title), `phase named by content: "${phase.title}"`);
    for (const item of itemsA) {
      assert.ok(['course', 'project', 'skill_check', 'resume'].includes(item.taskType), `${item.title} has a kind`);
      assert.ok(item.estimatedHours > 0, `${item.title} has hours`);
      assert.ok(['catalogue', 'assumption'].includes(item.hoursBasis));
    }
    for (const check of itemsA.filter(i => i.taskType === 'skill_check')) {
      assert.ok(assessableSkill(check.targetSkill), `a skill check task only for a skill with a check (${check.targetSkill})`);
    }
    for (const project of itemsA.filter(i => i.taskType === 'project')) {
      assert.ok(itemsA.some(i => i.taskType === 'resume' && i.targetSkill === project.targetSkill), `the ${project.targetSkill} project is followed by a resume task`);
    }
    console.log(`  ✓ ${itemsA.length} tasks tagged with kind and hours; phases: ${roadmapA.phases.map((p: { title: string }) => p.title).join(' | ')}`);

    // === Finished on one career, done on the next ==========================================
    const sharedItem = itemsA.find(i => i.title === shared!.title);
    assert.ok(sharedItem);
    const done = await h.api('PATCH', `/roadmap/${shared.a}/items/${sharedItem._id}/status`, { token: meera.token, json: { status: 'completed' } });
    assert.equal(done.status, 200);

    const roadmapB = (await h.api('GET', `/roadmap/${shared.b}`, { token: meera.token })).body.data.roadmap;
    const carried = itemsOf(roadmapB).find(i => i.title === shared!.title);
    assert.equal(carried?.status, 'completed', 'a task finished for one career is done for the next');
    assert.equal(carried?.carriedOver?.fromCareerTitle, careerA.title);
    assert.ok(itemsOf(roadmapB).filter(i => i.carriedOver).length >= 1);
    assert.ok(itemsOf(roadmapB).some(i => i.status === 'not_started'), 'only finished work is carried over');

    const historyB = await h.api('GET', `/roadmap/${shared.b}/history`, { token: meera.token });
    assert.equal(historyB.status, 200);
    const created = historyB.body.data.history[0];
    assert.equal(created.action, 'created');
    assert.match(created.details, new RegExp(`${shared.title}.*${careerA.title}`));
    assert.deepEqual(created.changes.carriedOver, [{ title: shared.title, fromCareerTitle: careerA.title }]);

    // Regenerating keeps it, and the history explains every automatic change
    assert.equal((await h.api('POST', `/roadmap/${shared.b}/regenerate`, { token: meera.token })).status, 200);
    const again = itemsOf((await h.api('GET', `/roadmap/${shared.b}`, { token: meera.token })).body.data.roadmap).find(i => i.title === shared!.title);
    assert.equal(again?.status, 'completed');
    const historyAgain = (await h.api('GET', `/roadmap/${shared.b}/history`, { token: meera.token })).body.data.history;
    assert.equal(historyAgain[0].action, 'regenerated');
    assert.ok(historyAgain.length >= 2, 'newest first');
    assert.equal((await h.api('GET', '/roadmap/not-an-id/history', { token: meera.token })).status, 400);
    assert.deepEqual((await h.api('GET', `/roadmap/${shared.b}/history`, { token: kabir.token })).body.data.history, [], "another user sees none of Meera's history");
    console.log(`  ✓ "${shared.title}" finished for ${careerA.title} is done on the next career's roadmap, and the history says why`);

    // === The student's record ===============================================================
    await h.api('PUT', '/users/me', { token: meera.token, json: { targetCareerId: shared.a } });
    await h.api('PUT', '/users/me', { token: meera.token, json: { targetCareerId: shared.b } });
    // Let the recalculations the target changes started finish before reading and moving on
    for (let i = 0; i < 100; i++) {
      const runs = (await h.api('GET', '/users/me/intelligence-history', { token: meera.token })).body.data.runs as Array<{ trigger: string }>;
      if (runs.filter(r => r.trigger === 'target_role_changed').length >= 2) break;
      await new Promise(r => setTimeout(r, 100));
    }
    const record = (await h.api('GET', '/users/me/record', { token: meera.token })).body.data;
    assert.deepEqual(
      record.finishedTasks.map((t: { title: string; careerTitle: string }) => [t.title, t.careerTitle]),
      [[shared.title, careerA.title]],
      'a finished task is listed once, where it was done'
    );
    assert.equal(record.finishedTasks[0].taskType, 'course');
    assert.deepEqual(record.pastTargets.map((t: { careerTitle: string }) => t.careerTitle), [careerA.title]);
    assert.deepEqual(record.interviewHistory, { sessions: 0, lastCompletedAt: null, averageScore: null }, 'no interviews: no invented score');
    assert.deepEqual(record.verifiedSkills, [], 'nothing is verified without a skill check or a checked repository');
    assert.ok(Array.isArray(record.achievements));

    const empty = (await h.api('GET', '/users/me/record', { token: kabir.token })).body.data;
    assert.deepEqual(empty, { verifiedSkills: [], finishedTasks: [], achievements: [], interviewHistory: { sessions: 0, lastCompletedAt: null, averageScore: null }, pastTargets: [] });
    assert.equal((await h.api('GET', '/users/me/record')).status, 401);
    console.log('  ✓ Record: finished tasks once each, past targets, no invented interview score; isolated per user');

    console.log('✅ Roadmap Carry-over & Student Record Tests Passed\n');
  } finally {
    await h.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  (async () => {
    const mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    try {
      await runRoadmapCarryOverTests();
    } catch (err) {
      console.error('❌ Roadmap Carry-over Test Failed:', err);
      process.exitCode = 1;
    } finally {
      await mongoose.disconnect();
      await mongoServer.stop();
    }
  })();
}
