import './setupEnv.js';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import CareerService from '../services/CareerService.js';
import CareerReadinessService from '../services/CareerReadinessService.js';
import { loadReadinessProfile } from '../services/ReadinessProfileLoader.js';
import { Career } from '../models/Career.js';
import { CareerRequirement } from '../models/CareerRequirement.js';
import { CareerReadiness } from '../models/CareerReadiness.js';
import { CAREER_TAXONOMY } from '../seed/careerTaxonomy.js';
import { ensureFakeAiService } from './helpers/fakeAiService.js';
import { startHttpHarness, resumeForm, type HttpHarness } from './helpers/httpHarness.js';

/**
 * The student's education on the profile and what it changes: validation, readiness's education
 * dimension, past targets kept when the target changes, and the taxonomy seed keeping stored
 * requirements in line.
 */

const RESUME = [
  'Asha Student',
  'Email: asha.student@example.com',
  '',
  'Projects:',
  'Campus Events API',
  'REST service written in Node.js and Express with MongoDB, tracked with Git.',
  '',
  'Skills:',
  'JavaScript, Node.js, Express, MongoDB, Git, SQL'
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

export async function runProfileEducationTests() {
  console.log('🧪 Running Profile Education & Targets Tests...');
  await ensureFakeAiService();
  await CareerService.seedInitialTaxonomy();
  const h = await startHttpHarness();

  try {
    const asha = await h.registerUser('asha');
    const ravi = await h.registerUser('ravi');

    // === Education on the profile ============================================================
    const before = (await h.api('GET', '/users/me', { token: asha.token })).body.data;
    assert.equal(before.education, null, 'no education is assumed before the student enters it');
    assert.deepEqual(before.pastTargets, []);

    const education = {
      degree: 'B.Tech',
      branch: 'Computer Science and Engineering',
      institution: 'Example Institute of Technology',
      startYear: 2021,
      endYear: 2025,
      grade: { value: 8.62, scale: 10 }
    };
    const saved = await h.api('PUT', '/users/me', { token: asha.token, json: { education } });
    assert.equal(saved.status, 200);
    assert.deepEqual(saved.body.data.education, education);
    assert.deepEqual((await h.api('GET', '/users/me', { token: asha.token })).body.data.education, education);
    assert.equal((await h.api('GET', '/users/me', { token: ravi.token })).body.data.education, null, 'other users are unaffected');

    for (const bad of [
      { grade: { value: 11, scale: 10 } },
      { grade: { value: 8, scale: 7 } },
      { startYear: 2025, endYear: 2021 },
      { degree: 'B.Tech', invented: true }
    ]) {
      const res = await h.api('PUT', '/users/me', { token: asha.token, json: { education: bad } });
      assert.equal(res.status, 400, `rejected: ${JSON.stringify(bad)}`);
    }
    console.log('  ✓ Education is saved, returned and validated; nothing is shown before it is entered');

    // === Readiness uses it ===================================================================
    await upload(h, asha.token);
    await upload(h, ravi.token);
    const backend = await Career.findOne({ title: 'Backend Engineer' });
    assert.ok(backend);
    await CareerReadinessService.evaluateUser(asha.userId);
    await CareerReadinessService.evaluateUser(ravi.userId);
    const educationDim = async (userId: string) => {
      const r = await CareerReadiness.findOne({ userId: new mongoose.Types.ObjectId(userId), careerId: backend._id }).lean();
      assert.ok(r, 'readiness stored');
      return r.dimensions.find(d => d.name === 'Education & Certifications');
    };
    const ashaEdu = await educationDim(asha.userId);
    const raviEdu = await educationDim(ravi.userId);
    // B.Tech 0.4 + CSE relevant 0.3 + CGPA above 8/10 0.3 = 1, x 0.7 = 70; no certifications
    assert.equal(ashaEdu?.score, 70);
    assert.match(ashaEdu?.detail ?? '', /degree recorded, branch relevant to this career/);
    assert.equal(raviEdu?.score, 0, 'no education entered and none on the resume: nothing is assumed');
    assert.match(raviEdu?.detail ?? '', /No education recorded/);

    const profile = await loadReadinessProfile(asha.userId);
    assert.equal(profile.experienceLevel, 'entry');
    assert.deepEqual(profile.education?.grade, { value: 8.62, scale: 10 });

    // The project-only skills count towards experience for an entry-level student
    const ashaReady = await CareerReadiness.findOne({ userId: new mongoose.Types.ObjectId(asha.userId), careerId: backend._id }).lean();
    const experience = ashaReady?.dimensions.find(d => d.name === 'Professional Experience');
    assert.ok((experience?.score ?? 0) > 0, 'projects count as experience at entry level');
    assert.match(experience?.detail ?? '', /half credit/);
    console.log(`  ✓ Readiness: education dimension ${ashaEdu?.score} with the record, 0 without; projects count as experience (${experience?.score})`);

    // === Past targets ========================================================================
    const frontend = await Career.findOne({ title: 'Frontend Engineer' });
    assert.ok(frontend);
    let res = await h.api('PUT', '/users/me', { token: asha.token, json: { targetCareerId: String(backend._id) } });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.targetRole, 'Backend Engineer', 'the title follows the career id');
    assert.deepEqual(res.body.data.pastTargets, [], 'a first target replaces nothing');

    res = await h.api('PUT', '/users/me', { token: asha.token, json: { targetRole: 'frontend engineer' } });
    assert.equal(res.status, 200);
    assert.equal(String(res.body.data.targetCareerId), String(frontend._id), 'a title resolves to the catalogue career');
    assert.equal(res.body.data.pastTargets.length, 1);
    assert.equal(res.body.data.pastTargets[0].careerTitle, 'Backend Engineer');
    assert.ok(res.body.data.pastTargets[0].replacedAt);

    res = await h.api('PUT', '/users/me', { token: asha.token, json: { targetCareerId: String(backend._id) } });
    assert.deepEqual(
      res.body.data.pastTargets.map((t: { careerTitle: string }) => t.careerTitle),
      ['Frontend Engineer'],
      'one entry per career, and the current target is not listed as past'
    );

    res = await h.api('PUT', '/users/me', { token: asha.token, json: { targetCareerId: new mongoose.Types.ObjectId().toString() } });
    assert.equal(res.status, 404, 'an unknown career is refused');
    res = await h.api('PUT', '/users/me', { token: asha.token, json: { targetCareerId: 'not-an-id' } });
    assert.equal(res.status, 400);
    console.log('  ✓ Past targets: kept newest first, one per career; titles and ids stay in step; unknown careers refused');

    // === Taxonomy seed keeps stored requirements in line =====================================
    const seed = CAREER_TAXONOMY.find(c => c.title === 'Backend Engineer');
    assert.ok(seed);
    const [first, second] = seed.requirements;
    await CareerRequirement.updateOne({ careerId: backend._id, skillName: first.skill }, { $set: { weight: first.weight === 1 ? 2 : 1, importance: 'supporting' } });
    await CareerRequirement.deleteOne({ careerId: backend._id, skillName: second.skill });
    await CareerRequirement.create({ careerId: backend._id, skillName: 'Figma', importance: 'required', weight: 5 });
    await CareerService.seedInitialTaxonomy();
    const stored = await CareerRequirement.find({ careerId: backend._id }).lean();
    assert.equal(stored.length, seed.requirements.length);
    const storedFirst = stored.find(r => r.skillName === first.skill);
    assert.equal(storedFirst?.weight, first.weight);
    assert.equal(storedFirst?.importance, first.importance);
    assert.ok(stored.some(r => r.skillName === second.skill), 'a missing requirement is added back');
    assert.ok(!stored.some(r => r.skillName === 'Figma'), 'a requirement not in the seed is removed');
    console.log('  ✓ Taxonomy: changed weights and importance are updated, missing requirements added, extra ones removed');

    console.log('✅ Profile Education & Targets Tests Passed\n');
  } finally {
    await h.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  (async () => {
    const mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    try {
      await runProfileEducationTests();
    } catch (err) {
      console.error('❌ Profile Education Test Failed:', err);
      process.exitCode = 1;
    } finally {
      await mongoose.disconnect();
      await mongoServer.stop();
    }
  })();
}
