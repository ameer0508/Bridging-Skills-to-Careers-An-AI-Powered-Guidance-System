import mongoose from 'mongoose';
import { LearningRoadmap, type IRoadmapItem, type RoadmapTaskType } from '../models/LearningRoadmap.js';
import { Career } from '../models/Career.js';
import { AssessmentAttempt } from '../models/AssessmentAttempt.js';
import { effortFor } from './RoadmapScheduler.js';
import { assessableSkill } from './SkillAssessmentService.js';

/**
 * Small, rule-based helpers for building roadmap tasks: what kind of task each one is, how many
 * hours it takes, what to call a phase, and which tasks were already finished on another
 * career's roadmap.
 */

/** Category of the recommendation (or generated task) -> the tag shown on the task. */
export const taskTypeFor = (category: string | undefined): RoadmapTaskType => {
  switch (category) {
    case 'Projects':
      return 'project';
    case 'Skill Check':
      return 'skill_check';
    case 'Resume Improvements':
      return 'resume';
    default:
      // Learning resources and certifications are courses of study
      return 'course';
  }
};

/** Hours for a task: the middle of its effort range, and whether the range is stated or assumed. */
export const hoursFor = (item: Pick<IRoadmapItem, 'category' | 'estimatedDuration'>) => {
  const effort = effortFor(item);
  return {
    estimatedHours: Math.round(((effort.lowHours + effort.highHours) / 2) * 10) / 10,
    hoursBasis: effort.basis
  };
};

const joinNames = (names: string[]): string => {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length <= 3) return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`;
};

/**
 * A phase is named after what is in it: "Learn SQL and Git", "Build with React and Node.js",
 * "SQL and Docker: learn and build". Never a generic "Phase 2: Core Competencies".
 */
export const phaseTitleFor = (items: Array<Pick<IRoadmapItem, 'targetSkill' | 'taskType'>>): string => {
  const skills = [...new Set(items.map(i => i.targetSkill).filter((s): s is string => !!s))];
  const kinds = new Set(items.map(i => i.taskType));
  const names = joinNames(skills);
  if (!names) return 'Further work';
  const onlyLearning = [...kinds].every(k => k === 'course' || k === 'skill_check');
  const onlyBuilding = [...kinds].every(k => k === 'project' || k === 'resume');
  if (onlyLearning) return `Learn ${names}`;
  if (onlyBuilding) return `Build with ${names}`;
  return `${names}: learn and build`;
};

/** One sentence on a phase: how many tasks and roughly how many hours. */
export const phaseObjectiveFor = (items: Array<Pick<IRoadmapItem, 'estimatedHours' | 'hoursBasis'>>): string => {
  const hours = items.reduce((sum, i) => sum + (i.estimatedHours ?? 0), 0);
  const assumed = items.some(i => i.hoursBasis === 'assumption');
  return `${items.length} task${items.length === 1 ? '' : 's'}, about ${Math.round(hours)} hours${assumed ? ' (partly assumed)' : ''}.`;
};

/**
 * Tasks added around the recommended ones so a phase ends in evidence:
 * - after learning a skill that SkillBridge has a skill check for: take the skill check;
 * - after building a project: put it on the resume, so the project counts as evidence.
 * Nothing is added for skills without a check, and the checks are the existing ones.
 */
export const supportingTasksFor = (item: IRoadmapItem): IRoadmapItem[] => {
  const skill = item.targetSkill || '';
  if (!skill) return [];
  if (item.taskType === 'course') {
    const checkSkill = assessableSkill(skill);
    if (!checkSkill) return [];
    const task: IRoadmapItem = {
      title: `Take the ${checkSkill} skill check`,
      description: `Answer the five-question ${checkSkill} skill check in SkillBridge. A pass marks ${checkSkill} as verified on your profile.`,
      category: 'Skill Check',
      priority: item.priority,
      estimatedDuration: '',
      difficulty: item.difficulty,
      prerequisites: [item.title],
      careerRelevance: item.careerRelevance,
      expectedOutcome: `${checkSkill} verified by a SkillBridge skill check`,
      completionCriteria: 'Pass the skill check',
      status: 'not_started',
      targetSkill: skill,
      actionLink: '/career-lab?tab=verify',
      taskType: 'skill_check'
    };
    return [{ ...task, ...hoursFor(task) }];
  }
  if (item.taskType === 'project') {
    const task: IRoadmapItem = {
      title: `Add your ${skill} project to your resume`,
      description: `Describe what you built with ${skill} in the Projects section of your resume and upload it again, so the project counts as evidence.`,
      category: 'Resume Improvements',
      priority: item.priority,
      estimatedDuration: '',
      difficulty: 'Beginner',
      prerequisites: [item.title],
      careerRelevance: item.careerRelevance,
      expectedOutcome: `${skill} shown as used in a project on your resume`,
      completionCriteria: 'The new resume lists the project with the skill',
      status: 'not_started',
      targetSkill: skill,
      actionLink: '/resume',
      taskType: 'resume'
    };
    return [{ ...task, ...hoursFor(task) }];
  }
  return [];
};

/** A finished task on another career's roadmap that can count here too. */
export interface FinishedElsewhere {
  fromCareerId: mongoose.Types.ObjectId;
  fromCareerTitle: string;
  completedAt: Date | null;
}

/** Tasks are the same work when their titles match ("Learn Docker" is the same in every career). */
export const taskKey = (title: string): string => title.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * Tasks the student completed on their other careers' roadmaps, by task title. Tasks that were
 * themselves carried over are skipped, so the source is always where the work was done.
 */
export const finishedOnOtherRoadmaps = async (
  userId: mongoose.Types.ObjectId,
  careerId: mongoose.Types.ObjectId
): Promise<Map<string, FinishedElsewhere>> => {
  const others = await LearningRoadmap.find({ userId, careerId: { $ne: careerId } }).select('careerId phases').lean();
  if (others.length === 0) return new Map();
  const careers = await Career.find({ _id: { $in: others.map(r => r.careerId) } }).select('title').lean();
  const titleOf = new Map(careers.map(c => [String(c._id), c.title]));
  const finished = new Map<string, FinishedElsewhere>();
  for (const roadmap of others) {
    for (const item of roadmap.phases.flatMap(p => p.items)) {
      if (item.status !== 'completed' || item.carriedOver) continue;
      const key = taskKey(item.title);
      const known = finished.get(key);
      // Keep the earliest completion
      if (known && known.completedAt && item.completedAt && known.completedAt <= item.completedAt) continue;
      finished.set(key, {
        fromCareerId: roadmap.careerId,
        fromCareerTitle: titleOf.get(String(roadmap.careerId)) ?? 'another career',
        completedAt: item.completedAt ?? null
      });
    }
  }
  return finished;
};

/** Skill checks the student has passed, by lower-case skill name, with when. */
export const passedSkillChecks = async (userId: mongoose.Types.ObjectId): Promise<Map<string, Date | null>> => {
  const passed = await AssessmentAttempt.find({ userId, passed: true }).select('skillName submittedAt startedAt').lean();
  const result = new Map<string, Date | null>();
  for (const attempt of passed) result.set(attempt.skillName.toLowerCase(), attempt.submittedAt ?? attempt.startedAt ?? null);
  return result;
};
