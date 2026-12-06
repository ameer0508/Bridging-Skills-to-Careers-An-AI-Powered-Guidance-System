import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { UserSkill } from '../models/UserSkill.js';
import { LearningRoadmap, type RoadmapTaskType } from '../models/LearningRoadmap.js';
import { Career } from '../models/Career.js';
import { Resume } from '../models/Resume.js';
import { ParsedResume } from '../models/ParsedResume.js';
import { InterviewSession } from '../models/InterviewSession.js';

export interface StudentRecord {
  verifiedSkills: Array<{ name: string; how: 'skill_check' | 'github_repository'; detail: string }>;
  finishedTasks: Array<{ title: string; taskType: RoadmapTaskType | null; completedAt: Date | null; careerTitle: string }>;
  achievements: string[];
  interviewHistory: { sessions: number; lastCompletedAt: Date | null; averageScore: number | null };
  pastTargets: Array<{ careerId: string; careerTitle: string; setAt: Date | null; replacedAt: Date }>;
}

/**
 * What belongs to the student whatever career they aim for. Changing the target keeps all of
 * it: verified skills, finished roadmap tasks, achievements, interview history and earlier
 * targets. Everything is read from stored records; nothing is estimated.
 */
class StudentRecordService {
  public async getRecord(userId: string): Promise<StudentRecord> {
    const uid = new mongoose.Types.ObjectId(userId);
    const [user, skills, roadmaps, activeResume, completedInterviews] = await Promise.all([
      User.findById(uid).select('pastTargets').lean(),
      UserSkill.find({ userId: uid }).populate('skillId', 'canonicalName').lean(),
      LearningRoadmap.find({ userId: uid }).select('careerId phases').lean(),
      Resume.findOne({ userId: uid, isActive: true }).select('_id').lean(),
      InterviewSession.find({ userId: uid, status: 'completed' }).select('overallScore completedAt').sort({ completedAt: -1 }).lean()
    ]);

    // Verified skills: a passed skill check, or a public repository SkillBridge has read
    const verifiedSkills: StudentRecord['verifiedSkills'] = [];
    for (const skill of skills) {
      const name = (skill.skillId as unknown as { canonicalName?: string } | null)?.canonicalName;
      if (!name) continue;
      const evidences = skill.evidences || [];
      const check = evidences.find(e => e.sourceType === 'assessment' && e.verification === 'assessed');
      const repo = evidences.find(e => e.sourceType === 'github_repository');
      if (check) verifiedSkills.push({ name, how: 'skill_check', detail: 'Passed the SkillBridge skill check' });
      else if (repo) verifiedSkills.push({ name, how: 'github_repository', detail: repo.description || `Public GitHub repository ${repo.label ?? ''}`.trim() });
    }
    verifiedSkills.sort((a, b) => a.name.localeCompare(b.name));

    // Finished tasks, once each: a task carried over to another career is listed where it was done
    const careers = await Career.find({ _id: { $in: roadmaps.map(r => r.careerId) } }).select('title').lean();
    const careerTitle = new Map(careers.map(c => [String(c._id), c.title]));
    const finishedTasks: StudentRecord['finishedTasks'] = [];
    for (const roadmap of roadmaps) {
      for (const item of roadmap.phases.flatMap(p => p.items)) {
        if (item.status !== 'completed' || item.carriedOver) continue;
        finishedTasks.push({
          title: item.title,
          taskType: item.taskType ?? null,
          completedAt: item.completedAt ?? null,
          careerTitle: careerTitle.get(String(roadmap.careerId)) ?? ''
        });
      }
    }
    finishedTasks.sort((a, b) => (b.completedAt?.getTime() ?? 0) - (a.completedAt?.getTime() ?? 0));

    const parsed = activeResume ? await ParsedResume.findOne({ resumeId: activeResume._id }).select('achievements').lean() : null;
    const achievements = (parsed?.achievements ?? [])
      .map(a => (typeof a === 'string' ? a : a?.value))
      .filter((a): a is string => typeof a === 'string' && a.trim().length > 0);

    const scores = completedInterviews.map(s => s.overallScore).filter((s): s is number => typeof s === 'number');
    const interviewHistory = {
      sessions: completedInterviews.length,
      lastCompletedAt: completedInterviews[0]?.completedAt ?? null,
      averageScore: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null
    };

    const pastTargets = (user?.pastTargets ?? []).map(t => ({
      careerId: String(t.careerId),
      careerTitle: t.careerTitle,
      setAt: t.setAt ?? null,
      replacedAt: t.replacedAt
    }));

    return { verifiedSkills, finishedTasks, achievements, interviewHistory, pastTargets };
  }
}

export default new StudentRecordService();
