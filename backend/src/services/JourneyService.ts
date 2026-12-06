import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Career } from '../models/Career.js';
import { CareerMatch } from '../models/CareerMatch.js';
import { ReadinessHistory } from '../models/ReadinessHistory.js';
import { Resume } from '../models/Resume.js';
import { LearningRoadmap } from '../models/LearningRoadmap.js';
import { AssessmentAttempt } from '../models/AssessmentAttempt.js';
import { InterviewSession } from '../models/InterviewSession.js';
import { PortfolioEntry } from '../models/PortfolioEntry.js';
import { AppError } from '../middlewares/errorHandler.js';

export type JourneyEventKind =
  | 'resume_uploaded'
  | 'task_completed'
  | 'skill_check_passed'
  | 'interview_completed'
  | 'target_changed'
  | 'github_checked';

export interface JourneyEvent {
  at: Date;
  kind: JourneyEventKind;
  title: string;
  detail?: string;
}

const MAX_POINTS = 200;
const MAX_EVENTS = 200;

/**
 * The student's journey for one career: every readiness score SkillBridge recorded for it, in
 * date order, with the dated things the student did along the way. Only stored records are used;
 * a day without a recalculation has no point, and nothing is interpolated.
 */
class JourneyService {
  public async getJourney(userId: string, careerIdParam?: string) {
    const uid = new mongoose.Types.ObjectId(userId);
    if (careerIdParam && !mongoose.Types.ObjectId.isValid(careerIdParam)) {
      throw new AppError('A valid career ID is required.', 400, 'VALIDATION_ERROR');
    }

    // Which career: the one asked for, else the target, else the closest match (and say which)
    const user = await User.findById(uid).select('targetCareerId targetRole targetSetAt pastTargets').lean();
    let careerId: mongoose.Types.ObjectId | null = careerIdParam ? new mongoose.Types.ObjectId(careerIdParam) : null;
    let basis: 'requested' | 'target' | 'closest_match' | 'none' = careerId ? 'requested' : 'none';
    if (!careerId && user?.targetCareerId) {
      careerId = user.targetCareerId;
      basis = 'target';
    }
    if (!careerId) {
      const top = await CareerMatch.findOne({ userId: uid }).sort({ matchScore: -1, _id: 1 }).select('careerId').lean();
      if (top) {
        careerId = top.careerId;
        basis = 'closest_match';
      }
    }
    const career = careerId ? await Career.findById(careerId).select('title').lean() : null;
    if (careerIdParam && !career) throw new AppError('Career not found.', 404, 'CAREER_NOT_FOUND');

    const [history, resumes, roadmaps, passed, interviews, entries] = await Promise.all([
      career
        ? ReadinessHistory.find({ userId: uid, careerId: career._id }).sort({ createdAt: 1 }).select('overallScore createdAt').lean()
        : Promise.resolve([]),
      Resume.find({ userId: uid }).select('originalFileName uploadedAt skillChanges').lean(),
      LearningRoadmap.find({ userId: uid }).select('careerId phases').lean(),
      AssessmentAttempt.find({ userId: uid, passed: true }).select('skillName submittedAt').lean(),
      InterviewSession.find({ userId: uid, status: 'completed' }).select('mode overallScore completedAt').lean(),
      PortfolioEntry.find({ userId: uid, 'githubCheck.status': 'verified' }).select('title githubCheck').lean()
    ]);

    const events: JourneyEvent[] = [];
    for (const resume of resumes) {
      if (!resume.uploadedAt) continue;
      const changes = resume.skillChanges;
      const detail = changes?.comparedToPrevious
        ? `${changes.added.length} skill${changes.added.length === 1 ? '' : 's'} added, ${changes.removed.length} no longer found`
        : undefined;
      events.push({ at: resume.uploadedAt, kind: 'resume_uploaded', title: `Uploaded ${resume.originalFileName || 'a resume'}`, detail });
    }
    const roadmapCareers = await Career.find({ _id: { $in: roadmaps.map(r => r.careerId) } }).select('title').lean();
    const titleOf = new Map(roadmapCareers.map(c => [String(c._id), c.title]));
    for (const roadmap of roadmaps) {
      for (const item of roadmap.phases.flatMap(p => p.items)) {
        // A task carried over to another roadmap was done once, where it was finished
        if (item.status !== 'completed' || !item.completedAt || item.carriedOver) continue;
        events.push({ at: item.completedAt, kind: 'task_completed', title: `Finished: ${item.title}`, detail: titleOf.get(String(roadmap.careerId)) });
      }
    }
    for (const attempt of passed) {
      if (attempt.submittedAt) events.push({ at: attempt.submittedAt, kind: 'skill_check_passed', title: `Passed the ${attempt.skillName} skill check` });
    }
    for (const session of interviews) {
      if (!session.completedAt) continue;
      events.push({
        at: session.completedAt,
        kind: 'interview_completed',
        title: `Finished a ${session.mode || 'practice'} interview round`,
        detail: typeof session.overallScore === 'number' ? `Scored ${Math.round(session.overallScore)}` : undefined
      });
    }
    for (const entry of entries) {
      const check = entry.githubCheck;
      if (!check?.checkedAt) continue;
      events.push({
        at: new Date(check.checkedAt),
        kind: 'github_checked',
        title: `GitHub repository ${check.repo ?? ''} read for ${entry.title}`.replace(/\s+/g, ' '),
        detail: check.skillsAdded?.length ? `Proof for ${check.skillsAdded.join(', ')}` : undefined
      });
    }
    for (const past of user?.pastTargets ?? []) {
      events.push({ at: past.replacedAt, kind: 'target_changed', title: `Changed target from ${past.careerTitle}` });
    }
    if (user?.targetSetAt && user.targetRole) {
      events.push({ at: user.targetSetAt, kind: 'target_changed', title: `Target set to ${user.targetRole}` });
    }
    events.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());

    const points = history.slice(-MAX_POINTS).map(h => ({ at: h.createdAt, readiness: h.overallScore }));
    return {
      careerId: career ? String(career._id) : null,
      careerTitle: career?.title ?? null,
      basis,
      points,
      events: events.slice(-MAX_EVENTS),
      first: points[0] ?? null,
      latest: points[points.length - 1] ?? null,
      note:
        points.length < 2
          ? 'Your readiness has been recorded fewer than two times for this career, so there is no trend to show yet.'
          : 'Each point is a readiness score SkillBridge recorded after something changed. Nothing between points is estimated.'
    };
  }
}

export default new JourneyService();
