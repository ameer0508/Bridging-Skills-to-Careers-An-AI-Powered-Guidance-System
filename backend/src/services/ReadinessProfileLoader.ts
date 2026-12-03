import mongoose from 'mongoose';
import { User, type IUserEducation } from '../models/User.js';
import { Resume } from '../models/Resume.js';
import { ParsedResume, type IParsedEducation } from '../models/ParsedResume.js';
import { parseGrade, type EducationInput } from './EducationScorer.js';
import type { ReadinessProfile } from './ReadinessCalculator.js';

/** True when the student entered anything about their education themselves. */
export const hasEnteredEducation = (education: IUserEducation | null | undefined): boolean =>
  !!education && !!(education.degree?.trim() || education.branch?.trim() || education.grade);

/** The education the resume parser read: the first entry that names a degree or a branch. */
export const educationFromResume = (entries: IParsedEducation[] | null | undefined): EducationInput | null => {
  const entry = (entries ?? []).find(e => e?.degree?.value || e?.branch?.value);
  if (!entry) return null;
  // The parser's structured grade first; a grade whose scale the resume does not settle counts
  // for nothing rather than being guessed. Resumes parsed before it existed carry only "gpa".
  const structured = entry.grade && typeof entry.grade.value === 'number' && entry.grade.scale
    ? { value: entry.grade.value, scale: entry.grade.scale }
    : null;
  return {
    degree: entry.degree?.value ?? null,
    branch: entry.branch?.value ?? null,
    grade: entry.grade ? structured : parseGrade(entry.gpa?.value)
  };
};

/**
 * What readiness needs to know about a student besides their skills: experience level and
 * education. Education the student entered wins over what the resume parser read; nothing is
 * assumed when neither exists.
 */
export type EducationSource = 'profile' | 'resume' | 'none';

export const loadReadinessProfile = async (
  userId: string
): Promise<Omit<ReadinessProfile, 'careerDomain'> & { educationSource: EducationSource }> => {
  const uid = new mongoose.Types.ObjectId(userId);
  const user = await User.findById(uid).select('experienceLevel education').lean();

  let education: EducationInput | null;
  if (hasEnteredEducation(user?.education)) {
    education = {
      degree: user?.education?.degree ?? null,
      branch: user?.education?.branch ?? null,
      grade: user?.education?.grade ?? null
    };
  } else {
    const active = await Resume.findOne({ userId: uid, isActive: true }).select('_id').lean();
    const parsed = active ? await ParsedResume.findOne({ resumeId: active._id }).select('education').lean() : null;
    education = educationFromResume(parsed?.education);
  }

  const educationSource: EducationSource = hasEnteredEducation(user?.education) ? 'profile' : education ? 'resume' : 'none';
  return { experienceLevel: user?.experienceLevel ?? 'entry', education, educationSource };
};
