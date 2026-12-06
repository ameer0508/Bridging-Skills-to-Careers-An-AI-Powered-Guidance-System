/**
 * How well a skill is proven, from the evidence stored with it (backend/src/models/UserSkill.ts).
 * The one rule every page uses:
 *   Verified    – any evidence was checked: a passed SkillBridge skill check ('assessed') or a
 *                 public GitHub repository whose code was read ('source_checked');
 *   Used        – otherwise, the skill appears in a role, a resume project or a portfolio project;
 *   Listed only – otherwise (named in a skills list, education, a certificate or by the user).
 * Evidence marked as a duplicate of another record is ignored.
 */

export type ProofLevel = 'verified' | 'used' | 'listed';

/** One piece of evidence as GET /skills/me returns it. Every field but sourceType may be absent. */
export interface ProofEvidence {
  sourceType: string;
  sourceId?: string;
  description?: string;
  verification?: string;
  label?: string;
  duplicateOf?: string | null;
  points?: number;
  observedAt?: string | null;
}

export interface SkillWithEvidence {
  id?: string;
  skillId?: string;
  name: string;
  category?: string;
  evidenceScore?: number;
  evidences?: ProofEvidence[];
  aliases?: string[];
}

const CHECKED = new Set(['assessed', 'source_checked']);
const USED_SOURCES = new Set(['resume_experience', 'resume_projects', 'portfolio_project']);

const counted = (evidences: ProofEvidence[] | undefined) => (evidences ?? []).filter((e) => !e.duplicateOf);

export const proofLevel = (evidences: ProofEvidence[] | undefined): ProofLevel => {
  const list = counted(evidences);
  if (list.some((e) => e.verification && CHECKED.has(e.verification))) return 'verified';
  if (list.some((e) => USED_SOURCES.has(e.sourceType))) return 'used';
  return 'listed';
};

export const PROOF_LABEL: Record<ProofLevel, string> = {
  verified: 'Verified',
  used: 'Used',
  listed: 'Listed only',
};

export const PROOF_EXPLAINED: Record<ProofLevel, string> = {
  verified: 'Proven by a skill check you passed in SkillBridge or a public GitHub repository whose code was checked.',
  used: 'Used in a role or project on your resume or portfolio, as you described it. Not checked.',
  listed: 'Named in your resume or profile, with no role or project showing its use.',
};

export const PROOF_TONE: Record<ProofLevel, 'success' | 'accent' | 'neutral'> = {
  verified: 'success',
  used: 'accent',
  listed: 'neutral',
};

/** Counts of each proof level over a list of skills. */
export const proofCounts = (skills: Array<{ evidences?: ProofEvidence[] }>): Record<ProofLevel, number> => {
  const counts: Record<ProofLevel, number> = { verified: 0, used: 0, listed: 0 };
  for (const s of skills) counts[proofLevel(s.evidences)] += 1;
  return counts;
};

const short = (text?: string, max = 60) => {
  const t = (text ?? '').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};

/** Where one piece of evidence came from, in plain words; '' when there is nothing to say. */
export const evidenceSource = (e: ProofEvidence): string => {
  switch (e.sourceType) {
    case 'github_repository':
      return e.label ? `GitHub ${e.label}${e.description ? `: ${short(e.description, 40)}` : ''}` : 'GitHub repository';
    case 'assessment':
      return e.verification === 'assessed' ? 'Skill check passed' : 'Skill check';
    case 'resume_projects':
      return e.label ? `Resume project: ${e.label}` : 'Resume project';
    case 'resume_experience':
      // Stored as "Used at <company> as <role>"
      return e.label ? `Work experience: ${e.label}` : e.description ? `Work experience: ${short(e.description.replace(/^used at\s+/i, ''))}` : 'Work experience';
    case 'portfolio_project':
      return e.label ? `Portfolio: ${e.label}` : 'Portfolio project';
    case 'resume_education':
      return 'Education on your resume';
    case 'resume_certifications':
      return 'Certification on your resume';
    case 'resume_skills':
      return 'Skills list on your resume';
    case 'self_attested':
      return 'Added by you';
    default:
      return e.verification === 'assessed' ? 'Skill check passed' : '';
  }
};

/** The distinct evidence sources of a skill, strongest kind first. */
export const evidenceSources = (evidences: ProofEvidence[] | undefined): string[] => {
  const rank = (e: ProofEvidence) => (e.verification && CHECKED.has(e.verification) ? 0 : USED_SOURCES.has(e.sourceType) ? 1 : 2);
  const ordered = [...counted(evidences)].sort((a, b) => rank(a) - rank(b));
  return Array.from(new Set(ordered.map(evidenceSource).filter(Boolean)));
};

/** Flattens GET /skills/me ({ categories: { [category]: skills[] } }) into one list. */
export const flattenSkills = (payload: { categories?: Record<string, SkillWithEvidence[]> } | undefined | null): SkillWithEvidence[] =>
  Object.entries(payload?.categories ?? {}).flatMap(([category, skills]) => skills.map((s) => ({ ...s, category: s.category ?? category })));
