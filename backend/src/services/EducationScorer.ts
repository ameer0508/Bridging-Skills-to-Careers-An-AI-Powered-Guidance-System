/**
 * Scores the education part of readiness from what the student has on record: whether a degree
 * is recorded, whether the branch of study is relevant to the career, and the grade.
 *
 * Rule-based and transparent; see docs/SCORING.md §4. It describes the record and makes no
 * claim about how employers weigh education.
 */

export interface EducationGrade {
  value: number;
  scale: number;
}

/** The education facts readiness looks at, from the student's profile or, failing that, the resume. */
export interface EducationInput {
  degree?: string | null;
  branch?: string | null;
  grade?: EducationGrade | null;
}

/** Points out of 1 for each part of the education score. */
export const EDUCATION_POINTS = { degree: 0.4, branch: 0.3, grade: 0.3 } as const;

/** Grade share (value / scale) that earns nothing, and the share from which the full grade points are earned. */
export const GRADE_FLOOR = 0.5;
export const GRADE_FULL = 0.8;

/** Branches of study that are relevant to each career domain. Matched against degree and branch text. */
// "IT" is matched case-sensitively so the English word "it" does not count
const COMPUTING = [/comput|\bcse\b|\bcs\b|information technology|software|\bmca\b|\bbca\b|data science|artificial intelligence|\bai\b|\bai ?& ?ml\b|machine learning/i, /\bIT\b/];
const ELECTRONICS = /electronic|\bece\b|\beee\b|electrical|instrumentation|telecommunication|\be ?& ?tc\b|\bentc\b|embedded|vlsi/i;
const MATHS = /mathemat|statistic/i;
const BUSINESS = /business|management|\bmba\b|\bbba\b|commerce|\bb\.?com\b|economic/i;

const BRANCHES_BY_DOMAIN: Record<string, RegExp[]> = {
  'Software Engineering': [...COMPUTING, ELECTRONICS],
  'Cloud & DevOps': [...COMPUTING, ELECTRONICS],
  Cybersecurity: [...COMPUTING, ELECTRONICS, /cyber|security|network/i],
  'Data & Analytics': [...COMPUTING, MATHS, BUSINESS],
  'Artificial Intelligence': [...COMPUTING, MATHS],
  'Electronics & Embedded Systems': [ELECTRONICS],
  Design: [/design|\bhci\b|human.computer|fine arts|architecture/i, ...COMPUTING],
  'Business & Management': [BUSINESS],
  Finance: [BUSINESS, /financ|account|chartered/i],
  Marketing: [BUSINESS, /marketing|mass comm|communication/i],
  'Healthcare Informatics': [/health|pharm|biotech|bioinformatic|medic|nursing|biomedical/i, ...COMPUTING]
};

/** True when the degree or branch text names a branch relevant to the career's domain. */
export const isRelevantBranch = (education: EducationInput, careerDomain: string | undefined): boolean => {
  const text = `${education.degree ?? ''} ${education.branch ?? ''}`.trim();
  if (!text || !careerDomain) return false;
  const patterns = BRANCHES_BY_DOMAIN[careerDomain];
  return !!patterns && patterns.some(pattern => pattern.test(text));
};

/**
 * Reads a grade written on a resume: "8.62/10", "CGPA 8.62", "3.6/4", "87%", "87 / 100".
 * A scale is never guessed: a number without one counts only when it is called a CGPA, CPI or
 * SGPA (Indian 10-point grades). "GPA 3.6" or a bare "8.62" returns null.
 */
export const parseGrade = (text: string | null | undefined): EducationGrade | null => {
  if (!text) return null;
  const withScale = text.match(/(\d+(?:\.\d+)?)\s*(?:\/|out of)\s*(\d+(?:\.\d+)?)/i);
  if (withScale) {
    const value = Number(withScale[1]);
    const scale = Number(withScale[2]);
    return scale > 0 && value >= 0 && value <= scale ? { value, scale } : null;
  }
  const percent = text.match(/(\d+(?:\.\d+)?)\s*%/);
  if (percent) {
    const value = Number(percent[1]);
    return value <= 100 ? { value, scale: 100 } : null;
  }
  if (/\b(?:c\.?g\.?p\.?a|cpi|sgpa)\b/i.test(text)) {
    const bare = text.match(/(\d+(?:\.\d+)?)/);
    const value = bare ? Number(bare[1]) : NaN;
    return value >= 0 && value <= 10 ? { value, scale: 10 } : null;
  }
  return null;
};

/** Grade points as a share of the grade's full points: 0 at or below GRADE_FLOOR, 1 from GRADE_FULL. */
export const gradeCredit = (grade: EducationGrade | null | undefined): number => {
  if (!grade || grade.scale <= 0) return 0;
  const share = grade.value / grade.scale;
  return Math.max(0, Math.min(1, (share - GRADE_FLOOR) / (GRADE_FULL - GRADE_FLOOR)));
};

export interface EducationScore {
  /** 0-1 */
  score: number;
  hasDegree: boolean;
  relevantBranch: boolean;
  gradeCredit: number;
}

/** Education score (0-1) = degree 0.4 + relevant branch 0.3 + 0.3 x grade credit. Nothing recorded scores 0. */
export const scoreEducation = (education: EducationInput | null | undefined, careerDomain?: string): EducationScore => {
  if (!education) return { score: 0, hasDegree: false, relevantBranch: false, gradeCredit: 0 };
  const hasDegree = !!education.degree?.trim();
  const relevantBranch = isRelevantBranch(education, careerDomain);
  const credit = gradeCredit(education.grade);
  const score =
    (hasDegree ? EDUCATION_POINTS.degree : 0) +
    (relevantBranch ? EDUCATION_POINTS.branch : 0) +
    EDUCATION_POINTS.grade * credit;
  return { score: Math.round(score * 1000) / 1000, hasDegree, relevantBranch, gradeCredit: credit };
};
