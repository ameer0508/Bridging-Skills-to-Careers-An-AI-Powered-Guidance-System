import { ICareerRequirement } from '../models/CareerRequirement.js';
import { IUserSkill, type IEvidence } from '../models/UserSkill.js';
import { IDimensionScore, type IEvidenceBasis } from '../models/CareerReadiness.js';
import { buildUserSkillIndex, findUserSkill } from '../utils/skillMatching.js';
import { IMPORTANCE_MULTIPLIER, matchCredit, missingRequiredPenalty } from './CareerScoringEngine.js';
import { scoreEducation, type EducationInput } from './EducationScorer.js';

/** Weights of the four readiness dimensions; they add up to 1. */
export const READINESS_WEIGHTS = { technical: 0.5, experience: 0.25, projects: 0.15, education: 0.1 } as const;

/**
 * For a student at entry level, a skill used in a project counts towards the experience
 * dimension at this share of the credit work experience earns. A project is real use of a
 * skill, but it is not a job, so it earns half.
 */
export const FRESHER_PROJECT_EXPERIENCE_CREDIT = 0.5;

/** Within the education dimension: the student's education record, and certifications. */
export const EDUCATION_DIMENSION_SPLIT = { education: 0.7, certifications: 0.3 } as const;

/** What readiness knows about the student beyond their skills. Everything is optional. */
export interface ReadinessProfile {
  /** 'entry' (the default for students) lets project use count towards experience. */
  experienceLevel?: string | null;
  /** Degree, branch and grade, from the profile or the resume. */
  education?: EducationInput | null;
  /** The career's domain, used to decide whether a branch of study is relevant. */
  careerDomain?: string;
}

const isWork = (e: IEvidence) => e.sourceType === 'resume_experience';
const isProject = (e: IEvidence) =>
  !e.duplicateOf &&
  (e.sourceType === 'resume_projects' ||
    ((e.sourceType === 'github_repository' || e.sourceType === 'portfolio_project') && (e.points || 0) > 0));
const isCertification = (e: IEvidence) => e.sourceType === 'resume_certifications';

/** How one requirement counted in each dimension: the working behind the readiness score. */
export interface ReadinessLine {
  skillName: string;
  importance: string;
  pointsPossible: number;
  /** Technical credit (0-1), the same as the match score's. 0 when missing. */
  credit: number;
  inferredFrom?: string;
  /** 'work': used in a role (full); 'project': entry level, used only in a project (half); 'none'. */
  experience: 'work' | 'project' | 'none';
  project: boolean;
  certified: boolean;
}

export interface ReadinessResult {
  overallScore: number;
  dimensions: IDimensionScore[];
  tier: string;
  interpretation: string;
  /** The working: one line per requirement, the education record and the penalty. */
  working: {
    lines: ReadinessLine[];
    pointsPossible: number;
    education: ReturnType<typeof scoreEducation>;
    certifiedShare: number;
    weightedSum: number;
    penalty: number;
    requiredMissing: number;
    requiredTotal: number;
  };
}

export const isFresher = (profile?: ReadinessProfile): boolean =>
  !profile?.experienceLevel || profile.experienceLevel === 'entry';

export class ReadinessCalculator {
  /**
   * Readiness for one career, 0-100, from four weighted dimensions (docs/SCORING.md §4):
   *
   *   technical   share of requirement points earned, with the same credit as the match score
   *               (0.25 for having the skill + 0.75 x evidence; inferred skills at 70%)
   *   experience  share of requirement points used in a work role; for entry-level students a
   *               skill used only in a project counts at FRESHER_PROJECT_EXPERIENCE_CREDIT
   *   projects    share of requirement points used in a project
   *   education   0.7 x education record (degree, relevant branch, grade) + 0.3 x share of
   *               requirement points backed by a certification
   *
   * The weighted sum is reduced by the same missing-required penalty as the match score.
   */
  public static calculate(
    requirements: ICareerRequirement[],
    userSkills: IUserSkill[],
    profile: ReadinessProfile = {}
  ): ReadinessResult {
    let pointsPossible = 0;
    const lines: ReadinessLine[] = [];
    let techEarned = 0;
    let expEarned = 0;
    let projEarned = 0;
    let certEarned = 0;
    let requiredMissingCount = 0;
    let projectsCountedAsExperience = 0;

    const fresher = isFresher(profile);
    const userSkillIndex = buildUserSkillIndex(userSkills);

    for (const req of requirements) {
      const possible = req.weight * (IMPORTANCE_MULTIPLIER[req.importance] ?? 1);
      pointsPossible += possible;

      const match = findUserSkill(userSkillIndex, req.skillName);
      const line: ReadinessLine = {
        skillName: req.skillName,
        importance: req.importance,
        pointsPossible: possible,
        credit: 0,
        experience: 'none',
        project: false,
        certified: false
      };
      lines.push(line);
      if (!match) {
        if (req.importance === 'required') requiredMissingCount++;
        continue;
      }

      line.credit = matchCredit(match);
      techEarned += possible * line.credit;
      // Experience, projects and certifications describe the skill itself, not a related one
      if (match.inferredFrom) {
        line.inferredFrom = match.inferredFrom;
        continue;
      }

      const hasWork = match.evidences.some(isWork);
      const hasProject = match.evidences.some(isProject);
      if (hasWork) {
        expEarned += possible;
        line.experience = 'work';
      } else if (fresher && hasProject) {
        expEarned += possible * FRESHER_PROJECT_EXPERIENCE_CREDIT;
        projectsCountedAsExperience++;
        line.experience = 'project';
      }
      if (hasProject) projEarned += possible;
      line.project = hasProject;
      if (match.evidences.some(isCertification)) {
        certEarned += possible;
        line.certified = true;
      }
    }

    const education = scoreEducation(profile.education, profile.careerDomain);
    if (pointsPossible === 0) {
      return {
        overallScore: 0,
        dimensions: [],
        tier: 'Early stage',
        interpretation: 'No skill requirements are defined for this career.',
        working: { lines, pointsPossible, education, certifiedShare: 0, weightedSum: 0, penalty: 0, requiredMissing: 0, requiredTotal: 0 }
      };
    }

    const certShare = certEarned / pointsPossible;
    const educationDimension =
      EDUCATION_DIMENSION_SPLIT.education * education.score + EDUCATION_DIMENSION_SPLIT.certifications * certShare;

    const educationParts: string[] = [];
    if (education.hasDegree) educationParts.push('degree recorded');
    if (education.relevantBranch) educationParts.push('branch relevant to this career');
    if (education.gradeCredit > 0) educationParts.push(`grade credit ${Math.round(education.gradeCredit * 100)}%`);

    const dimensions: IDimensionScore[] = [
      {
        name: 'Technical Skills',
        score: Math.round((techEarned / pointsPossible) * 100),
        weight: READINESS_WEIGHTS.technical
      },
      {
        name: 'Professional Experience',
        score: Math.round((expEarned / pointsPossible) * 100),
        weight: READINESS_WEIGHTS.experience,
        detail:
          projectsCountedAsExperience > 0
            ? `${projectsCountedAsExperience} skill${projectsCountedAsExperience === 1 ? '' : 's'} used only in projects count at half credit, because you are at entry level.`
            : undefined
      },
      {
        name: 'Project Portfolio',
        score: Math.round((projEarned / pointsPossible) * 100),
        weight: READINESS_WEIGHTS.projects
      },
      {
        name: 'Education & Certifications',
        score: Math.round(educationDimension * 100),
        weight: READINESS_WEIGHTS.education,
        detail: educationParts.length
          ? `Education: ${educationParts.join(', ')}.`
          : 'No education recorded yet. Add your degree, branch and grade on the resume page.'
      }
    ];

    const weighted = dimensions.reduce((acc, dim) => acc + dim.score * dim.weight, 0);
    const requiredTotal = requirements.filter(r => r.importance === 'required').length;
    const penalty = missingRequiredPenalty(requiredMissingCount, requiredTotal);
    const overallScore = Math.round(Math.min(weighted * (1 - penalty), 100));

    // Tiers describe how much evidence exists. They deliberately make no claim about
    // seniority or employability.
    let tier = 'Early stage';
    if (overallScore >= 75) tier = 'Strong evidence';
    else if (overallScore >= 50) tier = 'Solid foundation';
    else if (overallScore >= 25) tier = 'Developing';

    const requiredMet = requiredTotal - requiredMissingCount;
    const interpretation =
      `${tier}: your resume shows evidence for ${requiredMet} of ${requiredTotal} required skills. ` +
      'Readiness measures how well your evidence backs the skill baseline for this career ' +
      '(skills 50%, experience 25%, projects 15%, education and certifications 10%). ' +
      'It is not a prediction of interview or hiring outcomes.';

    return {
      overallScore,
      dimensions,
      tier,
      interpretation,
      working: {
        lines,
        pointsPossible,
        education,
        certifiedShare: certShare,
        weightedSum: weighted,
        penalty,
        requiredMissing: requiredMissingCount,
        requiredTotal
      }
    };
  }

  /**
   * How much of the credited skill evidence was checked, and how. Each covered requirement
   * contributes its credited points (evidence score x weight x importance), divided among the
   * kinds of evidence behind the skill in proportion to their points.
   *
   * This describes the evidence; it does not change the readiness score. Readiness has not been
   * calibrated against interview or hiring outcomes, because SkillBridge holds no such data.
   */
  public static evidenceBasis(requirements: ICareerRequirement[], userSkills: IUserSkill[]): IEvidenceBasis {
    const index = buildUserSkillIndex(userSkills);
    const credited = { assessed: 0, sourceChecked: 0, selfReported: 0, stated: 0, inferred: 0 };
    let covered = 0;
    let assessedCount = 0;
    let requiredMissing = 0;

    for (const req of requirements) {
      const match = findUserSkill(index, req.skillName);
      if (!match) {
        if (req.importance === 'required') requiredMissing++;
        continue;
      }
      covered++;
      const points = matchCredit(match) * req.weight * (IMPORTANCE_MULTIPLIER[req.importance] ?? 1);
      if (match.inferredFrom) {
        credited.inferred += points;
        continue;
      }
      if (match.evidences.some(e => e.sourceType === 'assessment')) assessedCount++;
      const byKind = { assessed: 0, sourceChecked: 0, selfReported: 0, stated: 0 };
      for (const evidence of match.evidences) {
        const value = evidence.points ?? 0;
        if (evidence.sourceType === 'assessment') byKind.assessed += value;
        else if (evidence.sourceType === 'github_repository') byKind.sourceChecked += value;
        else if (evidence.sourceType === 'portfolio_project') byKind.selfReported += value;
        else if (evidence.sourceType.startsWith('resume_')) byKind.stated += value;
      }
      const total = byKind.assessed + byKind.sourceChecked + byKind.selfReported + byKind.stated;
      if (total === 0) {
        // Records made before points were stored per evidence can only have come from a resume
        credited.stated += points;
        continue;
      }
      credited.assessed += (points * byKind.assessed) / total;
      credited.sourceChecked += (points * byKind.sourceChecked) / total;
      credited.selfReported += (points * byKind.selfReported) / total;
      credited.stated += (points * byKind.stated) / total;
    }

    const counts = {
      requirementsTotal: requirements.length,
      requirementsCovered: covered,
      requirementsAssessed: assessedCount,
      requiredMissing
    };
    const sum = credited.assessed + credited.sourceChecked + credited.selfReported + credited.stated + credited.inferred;
    if (sum === 0) return { assessed: null, sourceChecked: null, selfReported: null, stated: null, inferred: null, ...counts };

    // Whole percentages that add up to exactly 100 (largest remainders get the spare points)
    const kinds = ['assessed', 'sourceChecked', 'selfReported', 'stated', 'inferred'] as const;
    const exact = kinds.map(kind => (credited[kind] / sum) * 100);
    const shares = exact.map(Math.floor);
    let spare = 100 - shares.reduce((a, b) => a + b, 0);
    for (const i of exact.map((value, position) => [value - Math.floor(value), position]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(pair => pair[1])) {
      if (spare <= 0) break;
      shares[i]++;
      spare--;
    }
    return { assessed: shares[0], sourceChecked: shares[1], selfReported: shares[2], stated: shares[3], inferred: shares[4], ...counts };
  }
}

export default ReadinessCalculator;
