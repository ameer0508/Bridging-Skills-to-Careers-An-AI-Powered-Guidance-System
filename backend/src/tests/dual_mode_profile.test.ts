import './setupEnv.js';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import app from '../app.js';
import CareerService from '../services/CareerService.js';
import RoadmapService from '../services/RoadmapService.js';
import SnapshotService from '../services/SnapshotService.js';
import interviewService from '../services/InterviewService.js';
import { User } from '../models/User.js';
import { UserSkill } from '../models/UserSkill.js';
import { CareerMatch } from '../models/CareerMatch.js';
import { CareerReadiness } from '../models/CareerReadiness.js';
import { GapAnalysis } from '../models/GapAnalysis.js';
import { Recommendation } from '../models/Recommendation.js';
import { Resume } from '../models/Resume.js';
import { ParsedResume } from '../models/ParsedResume.js';
import { ExtractedSkill } from '../models/ExtractedSkill.js';
import { ProgressEvent, EventType } from '../models/ProgressEvent.js';
import LearningActivityService from '../services/LearningActivityService.js';
import { classifyJobSuitability } from '../services/opportunities/OpportunityMatcher.js';

const entity = (value: string) => ({ value, confidence: 0.9 });

let baseUrl = '';

async function api(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {}
): Promise<{ status: number; body: any }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : {} };
}

async function registerUser(fullName: string, email: string) {
  const res = await api('/api/v1/auth/register', {
    method: 'POST',
    body: { fullName, email, password: 'TestPassword123!' },
  });
  assert.equal(res.status, 201, `Register failed: ${JSON.stringify(res.body)}`);
  return {
    userId: res.body.data.user.id as string,
    token: res.body.data.accessToken as string,
  };
}

export async function runDualModeProfileTests(): Promise<void> {
  console.log('🧪 Running Dual-Mode Profile & Unified Pipeline Tests...');
  let mongoServer: MongoMemoryServer | null = null;
  let server: http.Server | null = null;
  if (mongoose.connection.readyState === 0) {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  }

  try {
    server = app.listen(0);
    await new Promise<void>(resolve => server!.once('listening', resolve));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    baseUrl = `http://127.0.0.1:${port}`;

    await CareerService.seedInitialTaxonomy();

    // =========================================================================
    // 1. Authorization & Validation Checks
    // =========================================================================
    const unauthRes = await api('/api/v1/users/me/profile');
    assert.equal(unauthRes.status, 401, 'Unauthenticated GET /profile must return 401');

    const userA = await registerUser('Fresher Alice', `alice.${Date.now()}@example.com`);
    const userB = await registerUser('Builder Bob', `bob.${Date.now()}@example.com`);

    const invalidRes = await api('/api/v1/users/me/profile', {
      method: 'PUT',
      token: userA.token,
      body: {
        mode: 'manual',
        basicInfo: { fullName: 'A' }, // too short (< 2 chars)
        projects: [{ title: 'Bad URL Project', projectUrl: 'not-a-url' }],
      },
    });
    assert.equal(invalidRes.status, 400, 'Invalid profile payload must return 400');
    console.log('  ✓ Auth (401) and server-side validation (400) enforced');

    // =========================================================================
    // 2. Manual Fresher Onboarding (No Resume, No Work Experience, No Certs)
    //    Includes spelling variations (React.js + React, Postgres) to test deduplication
    // =========================================================================
    const manualSaveRes = await api('/api/v1/users/me/profile', {
      method: 'PUT',
      token: userA.token,
      body: {
        mode: 'manual',
        basicInfo: {
          fullName: 'Fresher Alice',
          phone: '+91 9876543210',
          location: 'Bengaluru, India',
          bio: 'Final-year CSE student building full-stack web apps.',
        },
        education: [
          {
            institution: 'New Horizon College of Engineering',
            degree: 'B.E.',
            specialization: 'Computer Science',
            startYear: '2022',
            graduationYear: '2026',
            grade: '8.7',
          },
        ],
        skills: {
          programmingLanguages: ['Python', 'JavaScript', 'TypeScript'],
          frameworks: ['React.js', 'React', 'Node.js', 'Express'],
          databases: ['Postgres', 'MongoDB'],
          tools: ['Git', 'Docker'],
          technical: ['REST APIs'],
          softSkills: ['Problem Solving'],
        },
        experience: [], // Fresher with NO work experience
        projects: [
          {
            title: 'Campus Placement Tracker',
            description: 'Full-stack portal built with React, Node.js, and PostgreSQL',
            technologies: ['React', 'Node.js', 'PostgreSQL', 'Docker'],
            skillsDemonstrated: ['REST APIs'],
            projectUrl: 'https://github.com/alice/placement-tracker',
            contributions: ['Designed REST APIs and PostgreSQL schema'],
          },
          {
            title: 'AI Study Assistant',
            description: 'Python & FastAPI service',
            technologies: ['Python', 'MongoDB'],
            skillsDemonstrated: ['TypeScript'],
            contributions: ['Built backend API'],
          },
        ],
        certifications: [], // No certifications
        careerPreferences: {
          targetRoles: ['Full Stack Developer'],
          preferredDomains: ['Software Engineering'],
          careerInterests: ['Backend Systems', 'Cloud Native'],
          experienceLevel: 'entry',
          learningGoals: ['Master Kubernetes'],
        },
      },
    });

    assert.equal(manualSaveRes.status, 200, `Manual save failed: ${JSON.stringify(manualSaveRes.body)}`);
    const savedProfile = manualSaveRes.body.data.profile;
    assert.equal(savedProfile.profileSource, 'manual');
    assert.equal(savedProfile.onboardingCompleted, true);
    assert.equal(savedProfile.profileCompleted, true);
    assert.equal(savedProfile.experience.length, 0);
    assert.equal(savedProfile.projects.length, 2);

    // Verify React.js + React normalized to single "React", Postgres -> "PostgreSQL"
    const reactMatches = savedProfile.flatSkills.filter((s: string) => s.toLowerCase() === 'react');
    assert.equal(reactMatches.length, 1, 'React.js and React must deduplicate to a single canonical React');
    assert.ok(
      savedProfile.flatSkills.some((s: string) => s === 'PostgreSQL'),
      'Postgres must normalize to PostgreSQL'
    );

    // Verify UserSkill records & evidence provenance (self_attested, manual_*, non-inflated)
    const aliceSkills = await UserSkill.find({ userId: userA.userId }).populate('skillId');
    assert.ok(aliceSkills.length >= 6, `Expected >= 6 UserSkills, got ${aliceSkills.length}`);

    const reactSkillDoc = aliceSkills.find(
      s => (s.skillId as unknown as { canonicalName: string }).canonicalName === 'React'
    );
    assert.ok(reactSkillDoc, 'React UserSkill must exist');
    // Listed (10) + 1 project (25) = 35 (must NOT exceed 35 without experience/cert/2nd project)
    assert.equal(reactSkillDoc!.evidenceScore, 35, 'React evidenceScore must be 10 (listed) + 25 (1 project) = 35');
    assert.ok(
      reactSkillDoc!.evidences.every(e => e.verification === 'self_attested' && e.sourceType.startsWith('manual_')),
      'Manual evidences must retain manual_* sourceType and self_attested verification'
    );

    // Listed-only skill (e.g. Git) must stay at 10 (beginner)
    const gitSkillDoc = aliceSkills.find(
      s => (s.skillId as unknown as { canonicalName: string }).canonicalName === 'Git'
    );
    assert.ok(gitSkillDoc, 'Git UserSkill must exist');
    assert.equal(gitSkillDoc!.evidenceScore, 10, 'Listed-only manual skill must stay at 10 points');
    assert.equal(gitSkillDoc!.proficiency, 'beginner');

    // Verify downstream engines ran automatically
    const matches = await CareerMatch.find({ userId: userA.userId }).sort({ matchScore: -1 });
    assert.ok(matches.length > 0, 'Manual profile must produce CareerMatch records');

    const readiness = await CareerReadiness.find({ userId: userA.userId });
    assert.ok(readiness.length > 0, 'Manual profile must produce CareerReadiness records');
    assert.ok(
      (readiness[0].evidenceBasis?.selfReported ?? 0) > 0,
      'Readiness evidenceBasis must attribute manual evidence to selfReported'
    );

    const gaps = await GapAnalysis.find({ userId: userA.userId });
    assert.ok(gaps.length > 0, 'Manual profile must produce GapAnalysis records');

    const recs = await Recommendation.find({ userId: userA.userId });
    assert.ok(recs.length > 0, 'Manual profile must produce Recommendations');

    // Roadmap generation from manual profile recommendations
    const topCareerId = matches[0].careerId.toString();
    const roadmap = await RoadmapService.generateRoadmap(userA.userId, topCareerId);
    assert.ok(roadmap && roadmap.phases.length > 0, 'Manual profile must generate a LearningRoadmap');

    // Command Center snapshot must NOT tell completed manual user to upload_resume
    const snapshot = await SnapshotService.getUnifiedCareerSnapshot(userA.userId);
    assert.notEqual(
      snapshot.nextBestAction.action,
      'upload_resume',
      'Completed manual profile must advance past upload_resume in Command Center'
    );

    // Mock interview context must pick up manual projects even with no ParsedResume
    const interviewSession = await interviewService.startSession(userA.userId, { mode: 'mixed' });
    assert.ok(interviewSession.questions.length > 0, 'Interview session must generate questions for manual user');
    console.log('  ✓ Manual fresher onboarding + normalization + evidence + full downstream pipeline verified');

    // =========================================================================
    // 3. Minimal Profile Edge Case (Only Basic Info & 2 Listed Skills)
    // =========================================================================
    const minimalRes = await api('/api/v1/users/me/profile', {
      method: 'PUT',
      token: userB.token,
      body: {
        mode: 'manual',
        basicInfo: { fullName: 'Builder Bob' },
        education: [{ institution: 'State University', degree: 'B.Sc Computer Science' }],
        skills: {
          programmingLanguages: ['Python', 'SQL'],
          frameworks: [],
          databases: [],
          tools: [],
          technical: [],
          softSkills: [],
        },
        experience: [],
        projects: [],
        certifications: [],
        careerPreferences: {
          targetRoles: ['Data Analyst'],
          preferredDomains: ['Data Science & Analytics'],
          careerInterests: [],
          experienceLevel: 'entry',
          learningGoals: [],
        },
      },
    });
    assert.equal(minimalRes.status, 200);
    const bobSnapshot = await SnapshotService.getUnifiedCareerSnapshot(userB.userId);
    assert.equal(bobSnapshot.totalSkills, 2);
    console.log('  ✓ Minimal profile (basic details + 2 skills) handled gracefully');

    // =========================================================================
    // 4. Multi-User Isolation: Bob cannot see Alice's profile
    // =========================================================================
    const bobProfileRes = await api('/api/v1/users/me/profile', { token: userB.token });
    assert.equal(bobProfileRes.status, 200);
    assert.equal(bobProfileRes.body.data.profile.basicInfo.fullName, 'Builder Bob');
    assert.equal(bobProfileRes.body.data.profile.projects.length, 0);
    console.log('  ✓ Multi-user isolation verified');

    // =========================================================================
    // 5. Upload/Parse Resume AFTER Manual Onboarding -> Review Draft -> Safe Merge
    // =========================================================================
    const resumeDoc = await Resume.create({
      userId: userA.userId,
      originalFileName: 'alice_resume.pdf',
      storedFileName: 'alice_resume.pdf',
      fileExtension: 'pdf',
      mimeType: 'application/pdf',
      fileSize: 2048,
      storagePath: '/tmp/alice_resume.pdf',
      isActive: true,
      uploadStatus: 'active',
      parsingStatus: 'completed',
    });

    await ParsedResume.create({
      resumeId: resumeDoc._id,
      userId: userA.userId,
      personalInfo: { fullName: entity('Fresher Alice') },
      education: [
        {
          institution: entity('New Horizon College of Engineering'),
          degree: entity('B.E.'),
          branch: entity('Computer Science'),
          endYear: entity('2026'),
        },
      ],
      experience: [
        {
          company: entity('CloudScale Labs'),
          role: entity('Backend Intern'),
          duration: entity('Jun 2025 - Aug 2025'),
          responsibilities: [entity('Built microservices with Kubernetes and Go')],
        },
      ],
      projects: [
        {
          name: entity('Campus Placement Tracker'), // Same project as manual -> must deduplicate!
          description: entity('Full-stack portal'),
          technologies: [entity('React')],
        },
        {
          name: entity('Distributed Cache Engine'), // New project from resume
          description: entity('Redis-compatible cache in Go'),
          technologies: [entity('Redis')],
        },
      ],
      certifications: [entity('AWS Certified Cloud Practitioner')],
      atsScore: 78,
    });

    await ExtractedSkill.insertMany([
      { resumeId: resumeDoc._id, userId: userA.userId, name: 'Kubernetes', category: 'DevOps' },
      { resumeId: resumeDoc._id, userId: userA.userId, name: 'Redis', category: 'Database' },
      { resumeId: resumeDoc._id, userId: userA.userId, name: 'React', category: 'Framework' },
    ]);

    const draftRes = await api('/api/v1/users/me/profile/resume-draft', { token: userA.token });
    assert.equal(draftRes.status, 200);
    assert.equal(draftRes.body.data.diff.hasExistingProfile, true);
    assert.ok(draftRes.body.data.diff.newSkills.includes('Kubernetes'));
    assert.equal(draftRes.body.data.diff.newProjectsCount, 1, 'Only Distributed Cache Engine is new');

    const mergeRes = await api('/api/v1/users/me/profile/merge-resume', {
      method: 'POST',
      token: userA.token,
      body: { strategy: 'merge' },
    });
    assert.equal(mergeRes.status, 200);
    const merged = mergeRes.body.data.profile;
    assert.equal(merged.profileSource, 'hybrid');
    // 2 manual projects + 1 new resume project = 3 (no duplicate Campus Placement Tracker!)
    assert.equal(merged.projects.length, 3, 'Duplicate project must not be duplicated on merge');
    // 1 manual education + same resume education = 1
    assert.equal(merged.education.length, 1, 'Duplicate education must not be duplicated on merge');
    assert.equal(merged.experience.length, 1, 'Resume internship merged into experience');
    assert.equal(merged.certifications.length, 1, 'Resume certification merged');
    assert.ok(merged.flatSkills.includes('Kubernetes'), 'New resume skill Kubernetes merged');
    assert.ok(merged.flatSkills.includes('Python'), 'Existing manual skill Python preserved');

    // Verify UserDoc still keeps manual fields + hybrid source + targetCareerId lock-in
    const aliceUser = await User.findById(userA.userId);
    assert.equal(aliceUser?.profileSource, 'hybrid');
    assert.ok(aliceUser?.targetCareerId, 'targetCareerId must be resolved from targetRole');
    const lockedSnap = await SnapshotService.getUnifiedCareerSnapshot(userA.userId);
    assert.equal(lockedSnap.targetCareer, 'Full Stack Developer', 'Command Center must lock onto targetRole');
    console.log('  ✓ Resume-after-manual draft diff & conflict-free hybrid merge verified');

    // =========================================================================
    // 6. Manual Edit After Resume/Hybrid Profile (Preserves Resume, Updates Skills)
    // =========================================================================
    const editRes = await api('/api/v1/users/me/profile', {
      method: 'PUT',
      token: userA.token,
      body: {
        mode: 'manual',
        mergeStrategy: 'replace',
        basicInfo: {
          ...merged.basicInfo,
          location: 'Hyderabad, India',
        },
        education: merged.education,
        skills: {
          ...merged.skills,
          tools: [...merged.skills.tools, 'Terraform'],
        },
        flatSkills: [...merged.flatSkills, 'Terraform'],
        experience: merged.experience,
        projects: merged.projects,
        certifications: merged.certifications,
        careerPreferences: {
          ...merged.careerPreferences,
          targetRoles: ['Cloud DevOps Engineer'],
        },
      },
    });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.data.profile.basicInfo.location, 'Hyderabad, India');
    assert.equal(editRes.body.data.profile.hasActiveResume, true, 'Original resume remains intact');
    assert.ok(editRes.body.data.profile.flatSkills.includes('Terraform'));
    console.log('  ✓ Manual update on existing resume-backed profile verified');

    // =========================================================================
    // 7. Mark-as-Complete Idempotency & No Unverified Proficiency Inflation
    // =========================================================================
    const reactBefore = await UserSkill.findById(reactSkillDoc!._id);
    const firstItemId = roadmap.phases[0].items[0]._id!.toString();
    // Fire concurrent completion requests + toggle back and forth
    await Promise.all([
      api(`/api/v1/roadmap/${topCareerId}/items/${firstItemId}/status`, {
        method: 'PATCH',
        token: userA.token,
        body: { status: 'completed' },
      }),
      api(`/api/v1/roadmap/${topCareerId}/items/${firstItemId}/status`, {
        method: 'PATCH',
        token: userA.token,
        body: { status: 'completed' },
      }),
    ]);
    await api(`/api/v1/roadmap/${topCareerId}/items/${firstItemId}/status`, {
      method: 'PATCH',
      token: userA.token,
      body: { status: 'not_started' },
    });
    await api(`/api/v1/roadmap/${topCareerId}/items/${firstItemId}/status`, {
      method: 'PATCH',
      token: userA.token,
      body: { status: 'completed' },
    });

    const dupEvents = await ProgressEvent.countDocuments({
      userId: userA.userId,
      eventType: EventType.ROADMAP_ITEM_COMPLETED,
      entityId: firstItemId,
    });
    assert.equal(dupEvents, 1, 'Repeated/toggled completion must not create duplicate ProgressEvents');
    const reactAfter = await UserSkill.findById(reactSkillDoc!._id);
    assert.equal(
      reactAfter?.evidenceScore,
      reactBefore?.evidenceScore,
      'Clicking complete on a roadmap resource must not inflate UserSkill evidenceScore'
    );

    // Multi-day re-completion streak scenario:
    // Day 1 complete Item A -> reopen -> Day 2 complete Item A -> Day 3 complete Item B -> streak = 3
    const itemAId = new mongoose.Types.ObjectId();
    const itemBId = new mongoose.Types.ObjectId();
    await ProgressEvent.deleteMany({ userId: userB.userId });
    await ProgressEvent.create({
      userId: userB.userId,
      eventType: EventType.ROADMAP_ITEM_COMPLETED,
      entityId: itemAId,
      createdAt: new Date('2026-12-01T10:00:00.000Z'),
    });
    // Day 2 re-completion of reopened Item A (different UTC day -> must be allowed)
    await ProgressEvent.create({
      userId: userB.userId,
      eventType: EventType.ROADMAP_ITEM_COMPLETED,
      entityId: itemAId,
      createdAt: new Date('2026-12-02T10:00:00.000Z'),
    });
    // Day 3 completion of Item B
    await ProgressEvent.create({
      userId: userB.userId,
      eventType: EventType.ROADMAP_ITEM_COMPLETED,
      entityId: itemBId,
      createdAt: new Date('2026-12-03T10:00:00.000Z'),
    });
    const bobStreak = await LearningActivityService.streak(userB.userId, new Date('2026-12-03T18:00:00.000Z'));
    assert.equal(bobStreak.current, 3, 'Day 1 (Item A) -> Day 2 (Item A reopened) -> Day 3 (Item B) must yield streak 3');
    // Re-completing the exact same Item A on another UTC day (today) via recordActivity must succeed once, and block same-day duplicate
    await LearningActivityService.recordActivity(userB.userId, EventType.ROADMAP_ITEM_COMPLETED, { title: 'Item A' }, itemAId.toString());
    await LearningActivityService.recordActivity(userB.userId, EventType.ROADMAP_ITEM_COMPLETED, { title: 'Item A' }, itemAId.toString());
    const itemACount = await ProgressEvent.countDocuments({ userId: userB.userId, entityId: itemAId });
    assert.equal(itemACount, 3, 'Item A should have Day 1, Day 2, and Today (1 event today, duplicate today blocked)');
    console.log('  ✓ Mark-as-complete same-day idempotency, cross-day streak (3 days), & non-inflated skill evidence verified');

    // =========================================================================
    // 8. Job Suitability Thresholds & Experience-Level Guardrails
    // =========================================================================
    assert.equal(
      classifyJobSuitability(80, 2, 0, { candidateExperienceLevel: 'entry', jobTitle: 'Senior Backend Engineer' }).tier,
      'potential_match',
      'Entry candidate must not be labeled strong_match for Senior role'
    );
    assert.equal(
      classifyJobSuitability(80, 2, 0, { candidateExperienceLevel: 'senior', jobTitle: 'Senior Backend Engineer' }).tier,
      'strong_match',
      'Senior candidate applying to Senior role with 80% match -> strong_match'
    );
    assert.equal(
      classifyJobSuitability(80, 2, 0, { candidateExperienceLevel: 'entry', jobTitle: 'Backend Engineer' }).tier,
      'strong_match'
    );
    // Exact boundary tests: 69 vs 70, 44 vs 45, 19 vs 20, and required coverage 0.50 (< 0.60) vs 0.60
    assert.equal(classifyJobSuitability(70, 5, 2).tier, 'strong_match', '70 score & 60% coverage -> strong_match');
    assert.equal(classifyJobSuitability(70, 2, 1).tier, 'potential_match', '70 score & 50% coverage (<60%) -> potential_match');
    assert.equal(classifyJobSuitability(69, 2, 0).tier, 'potential_match', '69 (<70) -> potential_match');
    assert.equal(classifyJobSuitability(45, 2, 1).tier, 'potential_match', '45 -> potential_match');
    assert.equal(classifyJobSuitability(44, 2, 1).tier, 'stretch_opportunity', '44 (<45) -> stretch_opportunity');
    assert.equal(classifyJobSuitability(20, 2, 1).tier, 'stretch_opportunity', '20 -> stretch_opportunity');
    assert.equal(classifyJobSuitability(19, 2, 2).tier, 'not_suitable', '19 (<20) -> not_suitable');
    assert.equal(classifyJobSuitability(null, 0, 0).tier, 'unscored');
    console.log('  ✓ Job suitability exact boundaries (19/20, 44/45, 69/70, 60% cov) & seniority guardrails verified');

    // =========================================================================
    // 9. Returning User Target Role Change (Sync Recalculation, No Stale Role)
    // =========================================================================
    const roleChangeRes = await api('/api/v1/users/me', {
      method: 'PUT',
      token: userA.token,
      body: { targetRole: 'Backend Engineer' },
    });
    assert.equal(roleChangeRes.status, 200);
    const updatedSnap = await SnapshotService.getUnifiedCareerSnapshot(userA.userId);
    assert.equal(updatedSnap.targetCareer, 'Backend Engineer', 'Snapshot must immediately reflect new targetRole');
    console.log('  ✓ Returning user target-role change & synchronous recalculation verified');

    console.log('\n🎉 All Dual-Mode Profile & Unified Pipeline tests passed!');
  } finally {
    if (server) {
      await new Promise<void>(resolve => server!.close(() => resolve()));
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    if (mongoServer) {
      await mongoServer.stop();
    }
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  runDualModeProfileTests().catch(err => {
    console.error('❌ Dual-mode profile test failed:', err);
    process.exit(1);
  });
}
