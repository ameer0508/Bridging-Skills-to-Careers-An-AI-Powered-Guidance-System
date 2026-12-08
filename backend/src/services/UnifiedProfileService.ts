import mongoose from 'mongoose';
import User, {
  type IProfileCertification,
  type IProfileEducation,
  type IProfileExperience,
  type IProfileProject,
  type IProfileSkillGroups,
  type IUser,
  type ProfileSource
} from '../models/User.js';
import { ParsedResume, type IParsedResume } from '../models/ParsedResume.js';
import { Career } from '../models/Career.js';
import { ExtractedSkill } from '../models/ExtractedSkill.js';
import { Resume } from '../models/Resume.js';
import { UserSkill, type IEvidence } from '../models/UserSkill.js';
import SkillNormalizationService from './SkillNormalizationService.js';
import EvidenceCalculator from './EvidenceCalculator.js';
import RecalculationService from './RecalculationService.js';
import PortfolioService from './PortfolioService.js';
import SnapshotService from './SnapshotService.js';
import { SKILL_LEXICON } from '../seed/skillLexicon.js';
import { lookupSkill } from '../utils/skillLexicon.js';
import { findOrCreateCanonicalSkill } from '../utils/canonicalSkill.js';
import { withUserLock } from '../utils/userLock.js';
import { AppError } from '../middlewares/errorHandler.js';
import { Skill } from '../models/Skill.js';
import { aiHttp } from './aiHttp.js';
import { escapeRegExp } from '../utils/skillMatching.js';
import logger from '../config/logger.js';
import type { UnifiedProfileInput } from '../validators/profile.js';

export interface UnifiedProfileDTO {
  profileSource: ProfileSource;
  onboardingCompleted: boolean;
  profileCompleted: boolean;
  hasActiveResume: boolean;
  activeResumeFileName?: string;
  basicInfo: {
    fullName: string;
    email: string;
    phone: string;
    location: string;
    bio: string;
  };
  education: IProfileEducation[];
  skills: IProfileSkillGroups;
  flatSkills: string[];
  experience: IProfileExperience[];
  projects: IProfileProject[];
  certifications: IProfileCertification[];
  careerPreferences: {
    targetRoles: string[];
    preferredDomains: string[];
    careerInterests: string[];
    experienceLevel: string;
    learningGoals: string[];
  };
  extractionSummary?: {
    status: 'extracted' | 'partial' | 'needs_review';
    populatedCount: number;
    totalSections: number;
    missingSections: string[];
  };
}

const emptySkillGroups = (): IProfileSkillGroups => ({
  technical: [],
  programmingLanguages: [],
  frameworks: [],
  databases: [],
  tools: [],
  softSkills: []
});

const normKey = (s: string | undefined | null): string =>
  (s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function canonicalizeSkillLabel(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const known = lookupSkill(trimmed);
  return known ? known.name : trimmed;
}

function dedupeStrings(items: string[], canonicalizeSkills = false): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const label = canonicalizeSkills ? canonicalizeSkillLabel(item) : item.trim();
    if (!label) continue;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(label);
  }
  return out;
}

export type SkillGroupKey = keyof IProfileSkillGroups;

export const SKILL_GROUP_LABELS: Record<SkillGroupKey, string> = {
  programmingLanguages: 'Programming Languages',
  frameworks: 'Frameworks & Libraries',
  databases: 'Databases',
  tools: 'Tools & Cloud / DevOps',
  softSkills: 'Soft & Professional Skills',
  technical: 'Core & Domain Skills'
};

export function mapLexiconCategoryToSkillGroup(category: string): SkillGroupKey {
  const cat = category.toLowerCase();
  if (cat.includes('language') || cat.includes('programming')) return 'programmingLanguages';
  if (
    cat.includes('framework') ||
    cat.includes('library') ||
    cat.includes('frontend') ||
    cat.includes('backend') ||
    cat.includes('mobile') ||
    cat === 'web'
  ) {
    return 'frameworks';
  }
  if (cat.includes('database') || cat.includes('data store') || cat.includes('sql')) return 'databases';
  if (
    cat.includes('cloud') ||
    cat.includes('devops') ||
    cat.includes('tool') ||
    cat.includes('platform') ||
    cat.includes('operating system') ||
    cat.includes('testing')
  ) {
    return 'tools';
  }
  if (cat.includes('soft') || cat.includes('communication') || cat.includes('leadership')) {
    return 'softSkills';
  }
  return 'technical';
}

export function formatTaxonomyLabel(category: string, canonicalName: string): string {
  const lower = canonicalName.toLowerCase();
  const cat = category.toLowerCase();
  if (lower === 'docker') return 'DevOps / Containerization';
  if (lower === 'kubernetes') return 'Cloud / Container Orchestration';
  if (lower === 'ci/cd' || lower === 'jenkins' || lower === 'github actions') return 'DevOps / Automation';
  if (cat === 'frontend') return 'Frontend Development';
  if (cat === 'backend') return 'Backend Development';
  if (cat === 'ai / ml') return 'Machine Learning';
  if (cat === 'design') return 'UI/UX Design';
  return category;
}

function lookupSkillFlexible(raw: string) {
  const direct = lookupSkill(raw);
  if (direct) return direct;
  const compact = raw.toLowerCase().replace(/[\s._-]+/g, '');
  if (!compact) return undefined;
  return SKILL_LEXICON.find(entry => {
    if (entry.name.toLowerCase().replace(/[\s._-]+/g, '') === compact) return true;
    return [...entry.aliases, ...entry.exactAliases].some(
      a => a.toLowerCase().replace(/[\s._-]+/g, '') === compact
    );
  });
}

function classifySkillToGroup(skillName: string, category: string, groups: IProfileSkillGroups): void {
  const key = mapLexiconCategoryToSkillGroup(category);
  if (!groups[key].some(s => s.toLowerCase() === skillName.toLowerCase())) {
    groups[key].push(skillName);
  }
}

function mergeEducation(existing: IProfileEducation[], incoming: IProfileEducation[]): IProfileEducation[] {
  const map = new Map<string, IProfileEducation>();
  for (const item of [...existing, ...incoming]) {
    if (!item.institution && !item.degree) continue;
    const key = `${normKey(item.institution)}|${normKey(item.degree)}|${normKey(item.specialization)}`;
    if (!map.has(key)) {
      map.set(key, { ...item });
    } else {
      const prev = map.get(key)!;
      map.set(key, {
        institution: prev.institution || item.institution,
        degree: prev.degree || item.degree,
        specialization: prev.specialization || item.specialization || '',
        startYear: prev.startYear || item.startYear || '',
        graduationYear: prev.graduationYear || item.graduationYear || '',
        grade: prev.grade || item.grade || '',
        source: prev.source || item.source || 'manual'
      });
    }
  }
  return Array.from(map.values());
}

function mergeExperience(existing: IProfileExperience[], incoming: IProfileExperience[]): IProfileExperience[] {
  const map = new Map<string, IProfileExperience>();
  for (const item of [...existing, ...incoming]) {
    if (!item.organization && !item.jobTitle) continue;
    const key = `${normKey(item.organization)}|${normKey(item.jobTitle)}`;
    if (!map.has(key)) {
      map.set(key, {
        ...item,
        responsibilities: dedupeStrings(item.responsibilities || []),
        technologies: dedupeStrings(item.technologies || [], true),
        achievements: dedupeStrings(item.achievements || [])
      });
    } else {
      const prev = map.get(key)!;
      map.set(key, {
        organization: prev.organization || item.organization,
        jobTitle: prev.jobTitle || item.jobTitle,
        employmentType: prev.employmentType || item.employmentType || '',
        duration: prev.duration || item.duration || '',
        responsibilities: dedupeStrings([...(prev.responsibilities || []), ...(item.responsibilities || [])]),
        technologies: dedupeStrings([...(prev.technologies || []), ...(item.technologies || [])], true),
        achievements: dedupeStrings([...(prev.achievements || []), ...(item.achievements || [])]),
        source: prev.source || item.source || 'manual'
      });
    }
  }
  return Array.from(map.values());
}

function mergeProjects(existing: IProfileProject[], incoming: IProfileProject[]): IProfileProject[] {
  const map = new Map<string, IProfileProject>();
  for (const item of [...existing, ...incoming]) {
    if (!item.title) continue;
    const key = normKey(item.title);
    if (!map.has(key)) {
      map.set(key, {
        ...item,
        technologies: dedupeStrings(item.technologies || [], true),
        skillsDemonstrated: dedupeStrings(item.skillsDemonstrated || [], true),
        contributions: dedupeStrings(item.contributions || [])
      });
    } else {
      const prev = map.get(key)!;
      map.set(key, {
        title: prev.title || item.title,
        description: prev.description || item.description || '',
        technologies: dedupeStrings([...(prev.technologies || []), ...(item.technologies || [])], true),
        skillsDemonstrated: dedupeStrings([...(prev.skillsDemonstrated || []), ...(item.skillsDemonstrated || [])], true),
        projectUrl: prev.projectUrl || item.projectUrl || '',
        contributions: dedupeStrings([...(prev.contributions || []), ...(item.contributions || [])]),
        source: prev.source || item.source || 'manual'
      });
    }
  }
  return Array.from(map.values());
}

function mergeCertifications(
  existing: IProfileCertification[],
  incoming: IProfileCertification[]
): IProfileCertification[] {
  const map = new Map<string, IProfileCertification>();
  for (const item of [...existing, ...incoming]) {
    if (!item.name) continue;
    const key = `${normKey(item.name)}|${normKey(item.issuer)}`;
    if (!map.has(key)) {
      map.set(key, { ...item });
    } else {
      const prev = map.get(key)!;
      map.set(key, {
        name: prev.name || item.name,
        issuer: prev.issuer || item.issuer || '',
        issueDate: prev.issueDate || item.issueDate || '',
        credentialUrl: prev.credentialUrl || item.credentialUrl || '',
        source: prev.source || item.source || 'manual'
      });
    }
  }
  return Array.from(map.values());
}

class UnifiedProfileService {
  /**
   * Maps a ParsedResume + ExtractedSkills into the unified profile DTO shape
   * for pre-save review or merging into an existing manual profile.
   */
  async buildDraftFromParsedResume(
    user: IUser,
    parsedResume: IParsedResume,
    extractedSkills: Array<{ name: string; category?: string }>
  ): Promise<Omit<UnifiedProfileDTO, 'hasActiveResume' | 'activeResumeFileName'>> {
    const personal = (parsedResume.personalInfo || {}) as Record<string, { value?: string } | string | undefined>;
    const pickVal = (field: unknown): string => {
      if (typeof field === 'string') return field.trim();
      if (field && typeof field === 'object' && 'value' in field) {
        return String((field as { value?: string }).value || '').trim();
      }
      return '';
    };

    const education: IProfileEducation[] = (parsedResume.education || [])
      .map(e => ({
        institution: e.institution?.value?.trim() || '',
        degree: e.degree?.value?.trim() || '',
        specialization: e.branch?.value?.trim() || '',
        startYear: e.startYear?.value?.trim() || '',
        graduationYear: e.endYear?.value?.trim() || '',
        grade: e.gpa?.value?.trim() || '',
        gradeValue: e.gradeValue?.value?.trim() || '',
        gradeType: e.gradeType?.trim() || '',
        gradeScale: e.gradeScale?.trim() || '',
        originalGradeText: e.originalGradeText?.trim() || '',
        source: 'resume' as const
      }))
      .filter(e => e.institution || e.degree);

    const experience: IProfileExperience[] = (parsedResume.experience || [])
      .map(exp => ({
        organization: exp.company?.value?.trim() || '',
        jobTitle: exp.role?.value?.trim() || '',
        employmentType: '',
        duration: exp.duration?.value?.trim() || '',
        responsibilities: (exp.responsibilities || [])
          .map(r => r?.value?.trim() || '')
          .filter(Boolean),
        technologies: [],
        achievements: [],
        source: 'resume' as const
      }))
      .filter(e => e.organization || e.jobTitle);

    const projects: IProfileProject[] = (parsedResume.projects || [])
      .map(p => ({
        title: p.name?.value?.trim() || '',
        description: p.description?.value?.trim() || '',
        technologies: dedupeStrings(
          (p.technologies || []).map(t => t?.value?.trim() || '').filter(Boolean),
          true
        ),
        skillsDemonstrated: [],
        projectUrl: p.projectUrl?.value?.trim() || '',
        duration: p.duration?.value?.trim() || '',
        contributions: (p.contributions || []).map(c => c?.value?.trim() || '').filter(Boolean),
        outcomes: (p.outcomes || []).map(o => o?.value?.trim() || '').filter(Boolean),
        source: 'resume' as const
      }))
      .filter(p => p.title);

    const certifications: IProfileCertification[] = (parsedResume.certifications || [])
      .map(c => {
        const rec = c && typeof c === 'object' ? (c as Record<string, unknown>) : {};
        return {
          name: pickVal(c),
          issuer: typeof rec.issuer === 'string' ? rec.issuer.trim() : '',
          issueDate: typeof rec.issueDate === 'string' ? rec.issueDate.trim() : '',
          credentialUrl: '',
          source: 'resume' as const
        };
      })
      .filter(c => c.name);

    const groups = emptySkillGroups();
    const flat: string[] = [];
    for (const sk of extractedSkills) {
      const canonical = canonicalizeSkillLabel(sk.name);
      if (!canonical) continue;
      if (!flat.some(x => x.toLowerCase() === canonical.toLowerCase())) {
        flat.push(canonical);
      }
      const lex = lookupSkill(canonical);
      classifySkillToGroup(canonical, lex?.category || sk.category || 'Technical', groups);
    }

    const populatedSections = [
      Boolean(pickVal(personal.fullName) || user.fullName) && Boolean(user.email),
      education.length > 0,
      flat.length > 0,
      experience.length > 0,
      projects.length > 0,
      certifications.length > 0,
    ];
    const sectionNames = ['Basic Info', 'Education', 'Skills', 'Experience', 'Projects', 'Certifications'];
    const missingSections = sectionNames.filter((_, idx) => !populatedSections[idx]);
    const populatedCount = populatedSections.filter(Boolean).length;
    const extractionStatus: 'extracted' | 'partial' | 'needs_review' =
      populatedCount >= 4 ? 'extracted' : populatedCount >= 2 ? 'partial' : 'needs_review';

    return {
      profileSource: user.profileSource || 'resume',
      onboardingCompleted: Boolean(user.onboardingCompleted),
      profileCompleted: Boolean(user.profileCompleted),
      basicInfo: {
        fullName: pickVal(personal.fullName) || pickVal(personal.name) || user.fullName || '',
        email: user.email,
        phone: pickVal(personal.phone) || user.phone || '',
        location: pickVal(personal.location) || user.location || '',
        bio: pickVal(personal.summary) || user.bio || ''
      },
      education,
      skills: groups,
      flatSkills: flat,
      experience,
      projects,
      certifications,
      careerPreferences: {
        targetRoles: user.careerPreferences?.targetRoles?.length
          ? user.careerPreferences.targetRoles
          : user.targetRole
            ? [user.targetRole]
            : [],
        preferredDomains: user.careerPreferences?.preferredDomains?.length
          ? user.careerPreferences.preferredDomains
          : user.primaryCareerDomain
            ? [user.primaryCareerDomain]
            : [],
        careerInterests: user.careerPreferences?.careerInterests?.length
          ? user.careerPreferences.careerInterests
          : user.secondaryCareerDomains || [],
        experienceLevel: user.careerPreferences?.experienceLevel || user.experienceLevel || 'entry',
        learningGoals: user.careerPreferences?.learningGoals || []
      },
      extractionSummary: {
        status: extractionStatus,
        populatedCount,
        totalSections: 6,
        missingSections,
      },
    };
  }

  /** Returns the unified profile for the authenticated user. */
  async getUnifiedProfile(userId: string): Promise<UnifiedProfileDTO> {
    const user = await User.findById(userId);
    if (!user) throw new AppError('User not found', 404, 'USER_NOT_FOUND');

    const activeResume = await Resume.findOne({ userId: user._id, isActive: true });
    const parsedResume = activeResume ? await ParsedResume.findOne({ resumeId: activeResume._id }) : null;

    // If structured profile fields on User are empty and a parsed resume exists,
    // hydrate from ParsedResume so users can immediately review/edit their resume profile.
    const hasStructuredUserProfile =
      (user.education && user.education.length > 0) ||
      (user.experience && user.experience.length > 0) ||
      (user.projects && user.projects.length > 0) ||
      (user.certifications && user.certifications.length > 0) ||
      (user.skills && user.skills.length > 0);

    if (!hasStructuredUserProfile && parsedResume && activeResume) {
      const extracted = await ExtractedSkill.find({ resumeId: activeResume._id });
      const draft = await this.buildDraftFromParsedResume(user, parsedResume, extracted);
      return {
        ...draft,
        hasActiveResume: true,
        activeResumeFileName: activeResume.originalFileName
      };
    }

    const groups: IProfileSkillGroups = {
      technical: [...(user.skillGroups?.technical || [])],
      programmingLanguages: [...(user.skillGroups?.programmingLanguages || [])],
      frameworks: [...(user.skillGroups?.frameworks || [])],
      databases: [...(user.skillGroups?.databases || [])],
      tools: [...(user.skillGroups?.tools || [])],
      softSkills: [...(user.skillGroups?.softSkills || [])]
    };

    const flatSkills = dedupeStrings(
      [
        ...(user.skills || []),
        ...groups.technical,
        ...groups.programmingLanguages,
        ...groups.frameworks,
        ...groups.databases,
        ...groups.tools,
        ...groups.softSkills
      ],
      true
    );

    // Fallback: if User has legacy degree/branch/cgpa but empty education[], surface it
    const education: IProfileEducation[] =
      user.education && user.education.length > 0
        ? user.education
        : user.degree
          ? [
              {
                institution: '',
                degree: user.degree,
                specialization: user.branch || '',
                startYear: '',
                graduationYear: user.semester || '',
                grade: user.cgpa ? String(user.cgpa) : '',
                source: 'manual'
              }
            ]
          : [];

    return {
      profileSource: user.profileSource || (activeResume ? 'resume' : 'none'),
      onboardingCompleted: Boolean(user.onboardingCompleted),
      profileCompleted: Boolean(user.profileCompleted),
      hasActiveResume: Boolean(activeResume),
      activeResumeFileName: activeResume?.originalFileName,
      basicInfo: {
        fullName: user.fullName || '',
        email: user.email,
        phone: user.phone || '',
        location: user.location || '',
        bio: user.bio || ''
      },
      education,
      skills: groups,
      flatSkills,
      experience: user.experience || [],
      projects: user.projects || [],
      certifications: user.certifications || [],
      careerPreferences: {
        targetRoles: user.careerPreferences?.targetRoles?.length
          ? user.careerPreferences.targetRoles
          : user.targetRole
            ? [user.targetRole]
            : [],
        preferredDomains: user.careerPreferences?.preferredDomains?.length
          ? user.careerPreferences.preferredDomains
          : user.primaryCareerDomain
            ? [user.primaryCareerDomain]
            : [],
        careerInterests: user.careerPreferences?.careerInterests?.length
          ? user.careerPreferences.careerInterests
          : user.secondaryCareerDomains || [],
        experienceLevel: user.careerPreferences?.experienceLevel || user.experienceLevel || 'entry',
        learningGoals: user.careerPreferences?.learningGoals || []
      }
    };
  }

  /**
   * Returns the latest parsed resume mapped into the unified profile format, plus a diff
   * summary against the user's current profile so they can review before merging/saving.
   */
  async getResumeDraft(userId: string) {
    const user = await User.findById(userId);
    if (!user) throw new AppError('User not found', 404, 'USER_NOT_FOUND');

    const activeResume = await Resume.findOne({ userId: user._id, isActive: true });
    if (!activeResume) {
      throw new AppError('No active resume found', 404, 'RESUME_NOT_FOUND');
    }

    const parsedResume = await ParsedResume.findOne({ resumeId: activeResume._id });
    if (!parsedResume) {
      return {
        parsingStatus: activeResume.parsingStatus,
        resumeId: activeResume.id,
        fileName: activeResume.originalFileName,
        draft: null,
        diff: null
      };
    }

    const extracted = await ExtractedSkill.find({ resumeId: activeResume._id });
    const draft = await this.buildDraftFromParsedResume(user, parsedResume, extracted);
    const current = await this.getUnifiedProfile(userId);

    const existingSkillSet = new Set(current.flatSkills.map(s => s.toLowerCase()));
    const newSkills = draft.flatSkills.filter(s => !existingSkillSet.has(s.toLowerCase()));

    const existingEduKeys = new Set(
      current.education.map(e => `${normKey(e.institution)}|${normKey(e.degree)}`)
    );
    const newEducation = draft.education.filter(
      e => !existingEduKeys.has(`${normKey(e.institution)}|${normKey(e.degree)}`)
    );

    const existingExpKeys = new Set(
      current.experience.map(e => `${normKey(e.organization)}|${normKey(e.jobTitle)}`)
    );
    const newExperience = draft.experience.filter(
      e => !existingExpKeys.has(`${normKey(e.organization)}|${normKey(e.jobTitle)}`)
    );

    const existingProjKeys = new Set(current.projects.map(p => normKey(p.title)));
    const newProjects = draft.projects.filter(p => !existingProjKeys.has(normKey(p.title)));

    const existingCertKeys = new Set(current.certifications.map(c => normKey(c.name)));
    const newCertifications = draft.certifications.filter(c => !existingCertKeys.has(normKey(c.name)));

    return {
      parsingStatus: activeResume.parsingStatus,
      resumeId: activeResume.id,
      fileName: activeResume.originalFileName,
      atsScore: parsedResume.atsScore,
      sectionHealth: parsedResume.sectionHealth,
      draft,
      diff: {
        hasExistingProfile:
          user.profileSource === 'manual' ||
          user.profileSource === 'hybrid' ||
          (user.education?.length || 0) > 0 ||
          (user.experience?.length || 0) > 0 ||
          (user.projects?.length || 0) > 0 ||
          (user.skills?.length || 0) > 0,
        newSkillsCount: newSkills.length,
        newSkills,
        newEducationCount: newEducation.length,
        newExperienceCount: newExperience.length,
        newProjectsCount: newProjects.length,
        newCertificationsCount: newCertifications.length
      }
    };
  }

  /**
   * Saves a unified profile from either Manual Entry, Resume Review, or Resume Merge.
   * Normalizes all skills, rebuilds evidence-weighted UserSkills without inflation,
   * and triggers downstream CareerMatch, Readiness, GapAnalysis, Recommendation & Roadmap updates.
   */
  async saveUnifiedProfile(userId: string, input: UnifiedProfileInput): Promise<UnifiedProfileDTO> {
    return withUserLock(`profile:${userId}`, async () => {
      const user = await User.findById(userId);
      if (!user) throw new AppError('User not found', 404, 'USER_NOT_FOUND');

      const activeResume = await Resume.findOne({ userId: user._id, isActive: true });
      const isMerge = input.mergeStrategy === 'merge' || input.mode === 'merge';

      // 1. Basic Info (never overwrite email from untrusted payload; keep account email authoritative)
      user.fullName = input.basicInfo.fullName.trim() || user.fullName;
      user.phone = isMerge
        ? user.phone || input.basicInfo.phone || ''
        : input.basicInfo.phone ?? '';
      user.location = isMerge
        ? user.location || input.basicInfo.location || ''
        : input.basicInfo.location ?? '';
      user.bio = isMerge
        ? user.bio || input.basicInfo.bio || ''
        : input.basicInfo.bio ?? '';

      // 2. Education, Experience, Projects, Certifications (with deduplication)
      const incomingEdu: IProfileEducation[] = (input.education || []).map(e => ({
        ...e,
        source: e.source || (input.mode === 'resume_review' ? 'resume' : 'manual')
      }));
      const incomingExp: IProfileExperience[] = (input.experience || []).map(e => ({
        ...e,
        technologies: dedupeStrings(e.technologies || [], true),
        source: e.source || (input.mode === 'resume_review' ? 'resume' : 'manual')
      }));
      const incomingProj: IProfileProject[] = (input.projects || []).map(p => ({
        ...p,
        technologies: dedupeStrings(p.technologies || [], true),
        skillsDemonstrated: dedupeStrings(p.skillsDemonstrated || [], true),
        source: p.source || (input.mode === 'resume_review' ? 'resume' : 'manual')
      }));
      const incomingCert: IProfileCertification[] = (input.certifications || []).map(c => ({
        ...c,
        source: c.source || (input.mode === 'resume_review' ? 'resume' : 'manual')
      }));

      user.education = isMerge
        ? mergeEducation(user.education || [], incomingEdu)
        : mergeEducation([], incomingEdu);
      user.experience = isMerge
        ? mergeExperience(user.experience || [], incomingExp)
        : mergeExperience([], incomingExp);
      user.projects = isMerge
        ? mergeProjects(user.projects || [], incomingProj)
        : mergeProjects([], incomingProj);
      user.certifications = isMerge
        ? mergeCertifications(user.certifications || [], incomingCert)
        : mergeCertifications([], incomingCert);

      // 3. Skills (deduplicated & canonicalized across categories + project/experience technologies)
      const groups: IProfileSkillGroups = isMerge
        ? {
            technical: [...(user.skillGroups?.technical || [])],
            programmingLanguages: [...(user.skillGroups?.programmingLanguages || [])],
            frameworks: [...(user.skillGroups?.frameworks || [])],
            databases: [...(user.skillGroups?.databases || [])],
            tools: [...(user.skillGroups?.tools || [])],
            softSkills: [...(user.skillGroups?.softSkills || [])]
          }
        : emptySkillGroups();

      const mergeGroup = (target: string[], src: string[]) =>
        dedupeStrings([...target, ...src], true);

      groups.technical = mergeGroup(groups.technical, input.skills?.technical || []);
      groups.programmingLanguages = mergeGroup(
        groups.programmingLanguages,
        input.skills?.programmingLanguages || []
      );
      groups.frameworks = mergeGroup(groups.frameworks, input.skills?.frameworks || []);
      groups.databases = mergeGroup(groups.databases, input.skills?.databases || []);
      groups.tools = mergeGroup(groups.tools, input.skills?.tools || []);
      groups.softSkills = mergeGroup(groups.softSkills, input.skills?.softSkills || []);

      // Also include any flatSkills or technologies from projects/experience
      const allExplicitFlat = dedupeStrings(
        [
          ...(isMerge ? user.skills || [] : []),
          ...(input.flatSkills || []),
          ...groups.technical,
          ...groups.programmingLanguages,
          ...groups.frameworks,
          ...groups.databases,
          ...groups.tools,
          ...groups.softSkills,
          ...user.projects.flatMap(p => [...(p.technologies || []), ...(p.skillsDemonstrated || [])]),
          ...user.experience.flatMap(e => e.technologies || [])
        ],
        true
      );

      // Ensure any extra flat skills are also represented in skillGroups
      const groupedSet = new Set(
        [
          ...groups.technical,
          ...groups.programmingLanguages,
          ...groups.frameworks,
          ...groups.databases,
          ...groups.tools,
          ...groups.softSkills
        ].map(s => s.toLowerCase())
      );
      for (const sk of allExplicitFlat) {
        if (!groupedSet.has(sk.toLowerCase())) {
          const lex = lookupSkill(sk);
          classifySkillToGroup(sk, lex?.category || 'Technical', groups);
          groupedSet.add(sk.toLowerCase());
        }
      }

      user.skillGroups = groups;
      user.skills = allExplicitFlat;

      // Sync legacy academic fields for backward compatibility (never copy percentages into cgpa)
      if (user.education.length > 0) {
        user.degree = user.education[0].degree || user.degree;
        user.branch = user.education[0].specialization || user.branch;
        user.semester = user.education[0].graduationYear || user.semester;
        const primaryEdu = user.education[0];
        if (primaryEdu.gradeType === 'cgpa' || primaryEdu.gradeType === 'gpa') {
          user.cgpa = primaryEdu.gradeValue || primaryEdu.grade || user.cgpa;
        } else if (!primaryEdu.gradeType && primaryEdu.grade && !primaryEdu.grade.includes('%')) {
          user.cgpa = primaryEdu.grade;
        }
      }
      user.academicProjects = user.projects.map(p => ({
        title: p.title,
        description: p.description,
        technologies: p.technologies
      }));

      // 4. Career Preferences
      const prefs = input.careerPreferences || {
        targetRoles: [],
        preferredDomains: [],
        careerInterests: [],
        experienceLevel: 'entry',
        learningGoals: []
      };
      const mergedRoles = isMerge
        ? dedupeStrings([...(user.careerPreferences?.targetRoles || []), ...(prefs.targetRoles || [])])
        : dedupeStrings(prefs.targetRoles || []);
      const mergedDomains = isMerge
        ? dedupeStrings([
            ...(user.careerPreferences?.preferredDomains || []),
            ...(prefs.preferredDomains || [])
          ])
        : dedupeStrings(prefs.preferredDomains || []);
      const mergedInterests = isMerge
        ? dedupeStrings([
            ...(user.careerPreferences?.careerInterests || []),
            ...(prefs.careerInterests || [])
          ])
        : dedupeStrings(prefs.careerInterests || []);
      const mergedGoals = isMerge
        ? dedupeStrings([
            ...(user.careerPreferences?.learningGoals || []),
            ...(prefs.learningGoals || [])
          ])
        : dedupeStrings(prefs.learningGoals || []);

      const expLevel = prefs.experienceLevel || user.experienceLevel || 'entry';
      user.careerPreferences = {
        targetRoles: mergedRoles,
        preferredDomains: mergedDomains,
        careerInterests: mergedInterests,
        experienceLevel: expLevel,
        learningGoals: mergedGoals
      };

      if (mergedRoles.length > 0) user.targetRole = mergedRoles[0];
      if (mergedDomains.length > 0) user.primaryCareerDomain = mergedDomains[0];
      if (mergedInterests.length > 0 || mergedDomains.length > 1) {
        user.secondaryCareerDomains = dedupeStrings([...mergedInterests, ...mergedDomains.slice(1)]);
      }
      user.experienceLevel = expLevel;

      // Resolve targetCareerId from the Career catalogue so downstream modules lock onto the chosen role
      if (user.targetRole) {
        const escaped = user.targetRole.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const matchedCareer =
          (await Career.findOne({ title: new RegExp(`^${escaped}$`, 'i') }).select('_id')) ||
          (await Career.findOne({ title: new RegExp(escaped, 'i') }).select('_id'));
        user.targetCareerId = matchedCareer ? matchedCareer._id : null;
      }

      // 5. Profile Source & Completion flags
      if (activeResume) {
        user.profileSource = input.mode === 'resume_review' && !isMerge ? 'resume' : 'hybrid';
      } else {
        user.profileSource = 'manual';
      }
      user.onboardingCompleted = true;
      user.onboardingCompletedAt = user.onboardingCompletedAt || new Date();
      user.profileCompleted = true;
      user.profileRevision = (user.profileRevision ?? 1) + 1;

      await user.save();

      // 6. Rebuild UserSkills & run deterministic downstream pipeline
      await this.syncUserSkills(userId);
      await RecalculationService.run(userId, 'skill_evidence_changed', `profile:${user.profileSource}`);

      // Fire-and-forget snapshot creation
      SnapshotService.createSnapshot(userId).catch(err =>
        logger.warn(`Snapshot update after profile save failed: ${(err as Error).message}`)
      );

      return this.getUnifiedProfile(userId);
    });
  }

  /**
   * Merges the active ParsedResume into the user's existing profile without overwriting
   * existing non-empty sections.
   */
  async mergeActiveResume(userId: string, strategy: 'merge' | 'replace_with_resume' = 'merge') {
    const { draft } = await this.getResumeDraft(userId);
    if (!draft) {
      throw new AppError('Resume has not finished parsing yet', 400, 'RESUME_NOT_PARSED');
    }

    return this.saveUnifiedProfile(userId, {
      mode: strategy === 'merge' ? 'merge' : 'resume_review',
      mergeStrategy: strategy === 'merge' ? 'merge' : 'replace',
      basicInfo: draft.basicInfo,
      education: draft.education.map(e => ({
        institution: e.institution,
        degree: e.degree,
        specialization: e.specialization || '',
        startYear: e.startYear || '',
        graduationYear: e.graduationYear || '',
        grade: e.grade || '',
        gradeValue: e.gradeValue || '',
        gradeType: e.gradeType || '',
        gradeScale: e.gradeScale || '',
        originalGradeText: e.originalGradeText || '',
        source: 'resume' as const
      })),
      skills: draft.skills,
      flatSkills: draft.flatSkills,
      experience: draft.experience.map(e => ({
        organization: e.organization,
        jobTitle: e.jobTitle,
        employmentType: e.employmentType || '',
        duration: e.duration || '',
        responsibilities: e.responsibilities || [],
        technologies: e.technologies || [],
        achievements: e.achievements || [],
        source: 'resume' as const
      })),
      projects: draft.projects.map(p => ({
        title: p.title,
        description: p.description || '',
        technologies: p.technologies || [],
        skillsDemonstrated: p.skillsDemonstrated || [],
        projectUrl: p.projectUrl || '',
        duration: p.duration || '',
        contributions: p.contributions || [],
        outcomes: p.outcomes || [],
        source: 'resume' as const
      })),
      certifications: draft.certifications.map(c => ({
        name: c.name,
        issuer: c.issuer || '',
        issueDate: c.issueDate || '',
        credentialUrl: c.credentialUrl || '',
        source: 'resume' as const
      })),
      careerPreferences: {
        ...draft.careerPreferences,
        experienceLevel: (draft.careerPreferences.experienceLevel as 'entry' | 'mid' | 'senior' | 'lead' | 'executive') || 'entry'
      }
    });
  }

  /**
   * Rebuilds UserSkill documents for a user from:
   * - Active ParsedResume (if any)
   * - Manual/Unified Profile sections on User (if any)
   * - Preserved SkillBridge-native evidences (assessment, self_attested, portfolio_project)
   * Ensures zero duplicate skills, no inflated evidence scores, and accurate provenance.
   */
  async syncUserSkills(userId: string): Promise<void> {
    const uid = new mongoose.Types.ObjectId(userId);
    const user = await User.findById(uid);
    if (!user) return;

    const activeResume = await Resume.findOne({ userId: uid, isActive: true, parsingStatus: 'completed' });
    const parsedResume = activeResume ? await ParsedResume.findOne({ resumeId: activeResume._id }) : null;
    const extractedSkills = activeResume ? await ExtractedSkill.find({ resumeId: activeResume._id }) : [];

    // Preserve SkillBridge-earned evidences (assessments, revalidations)
    const carriedOver = new Map<string, IEvidence[]>();
    const categoryOf = new Map<string, string>();
    for (const existing of await UserSkill.find({ userId: uid })) {
      const kept = existing.evidences.filter(
        e =>
          !e.sourceType.startsWith('resume_') &&
          !e.sourceType.startsWith('manual_') &&
          e.sourceType !== 'portfolio_project'
      );
      if (kept.length > 0) {
        carriedOver.set(
          existing.skillId.toString(),
          kept.map(e => ({ ...(e as unknown as { toObject?: () => IEvidence }).toObject?.() ?? e }))
        );
      }
      categoryOf.set(existing.skillId.toString(), existing.category);
    }

    const manualSkillsList = dedupeStrings(
      [
        ...(user.skills || []),
        ...(user.projects || []).flatMap(p => [...(p.technologies || []), ...(p.skillsDemonstrated || [])]),
        ...(user.experience || []).flatMap(e => e.technologies || [])
      ],
      true
    );

    const rawSkillNames = dedupeStrings(
      [...extractedSkills.map(s => s.name), ...manualSkillsList],
      false
    );

    if (rawSkillNames.length === 0 && carriedOver.size === 0) {
      await UserSkill.deleteMany({ userId: uid });
      await PortfolioService.syncEvidence(userId);
      return;
    }

    const normalizedMap = await SkillNormalizationService.normalizeSkills(rawSkillNames);

    // Ensure every manually listed skill resolves to a canonical Skill doc even if AI service is offline
    for (const raw of manualSkillsList) {
      if (!normalizedMap.has(raw)) {
        const canonicalDoc = await findOrCreateCanonicalSkill(raw);
        normalizedMap.set(raw, canonicalDoc);
      }
    }

    await UserSkill.deleteMany({ userId: uid });

    const toInsert: Array<{
      userId: mongoose.Types.ObjectId;
      skillId: mongoose.Types.ObjectId;
      category: string;
      evidenceScore: number;
      proficiency: string;
      evidences: IEvidence[];
    }> = [];

    const processedCanonicalIds = new Set<string>();
    const hasManualProfile =
      user.profileSource === 'manual' ||
      user.profileSource === 'hybrid' ||
      manualSkillsList.length > 0 ||
      (user.education?.length || 0) > 0 ||
      (user.projects?.length || 0) > 0 ||
      (user.experience?.length || 0) > 0;

    for (const [, canonicalSkill] of normalizedMap.entries()) {
      const canonicalIdStr = canonicalSkill._id.toString();
      if (processedCanonicalIds.has(canonicalIdStr)) continue;
      processedCanonicalIds.add(canonicalIdStr);

      let combinedEvidences: IEvidence[] = [];
      let totalScore = 0;
      let hasResumeEvidenceForSkill = false;

      if (parsedResume) {
        const resCalc = EvidenceCalculator.calculateForSkill(
          canonicalSkill.canonicalName,
          canonicalSkill.aliases,
          parsedResume
        );
        if (resCalc.evidences.length > 0) {
          hasResumeEvidenceForSkill = true;
          combinedEvidences.push(...resCalc.evidences);
          totalScore += resCalc.score;
        }
      }

      if (hasManualProfile) {
        const manCalc = EvidenceCalculator.calculateForManualProfile(
          canonicalSkill.canonicalName,
          canonicalSkill.aliases,
          {
            userId,
            experience: user.experience || [],
            projects: user.projects || [],
            education: user.education || [],
            certifications: user.certifications || [],
            listedSkills: manualSkillsList
          }
        );

        if (hasResumeEvidenceForSkill) {
          // Resume already awarded the 10-pt baseline and any resume_* items;
          // only add non-duplicate manual evidences (e.g. extra projects/experience/certs).
          const nonBaselineManual = manCalc.evidences.filter(e => e.sourceType !== 'manual_skills');
          for (const ev of nonBaselineManual) {
            const alreadyCreditedSimilar = combinedEvidences.some(
              r =>
                r.sourceType.replace('resume_', '') === ev.sourceType.replace('manual_', '') &&
                r.label &&
                ev.label &&
                normKey(r.label) === normKey(ev.label)
            );
            if (!alreadyCreditedSimilar) {
              combinedEvidences.push(ev);
              totalScore += ev.points || 0;
            }
          }
        } else {
          combinedEvidences.push(...manCalc.evidences);
          totalScore += manCalc.score;
        }
      }

      const extra = carriedOver.get(canonicalIdStr) || [];
      carriedOver.delete(canonicalIdStr);
      totalScore += extra.reduce((sum, e) => sum + (e.points || 0), 0);
      combinedEvidences.push(...extra);

      const finalScore = Math.min(100, totalScore);
      if (combinedEvidences.length === 0) continue;

      toInsert.push({
        userId: uid,
        skillId: canonicalSkill._id,
        category: canonicalSkill.category || 'General',
        evidenceScore: finalScore,
        proficiency: EvidenceCalculator.estimateProficiency(finalScore),
        evidences: combinedEvidences
      });
    }

    // Re-add any assessment-only skills that weren't in resume or manual profile
    for (const [skillIdStr, extra] of carriedOver.entries()) {
      const points = Math.min(100, extra.reduce((sum, e) => sum + (e.points || 0), 0));
      if (points === 0) continue;
      toInsert.push({
        userId: uid,
        skillId: new mongoose.Types.ObjectId(skillIdStr),
        category: categoryOf.get(skillIdStr) || 'General',
        evidenceScore: points,
        proficiency: EvidenceCalculator.estimateProficiency(points),
        evidences: extra
      });
    }

    if (toInsert.length > 0) {
      await UserSkill.insertMany(toInsert);
    }

    await PortfolioService.syncEvidence(userId);
  }

  /** Returns normalized skill lexicon grouped by category for the manual skill picker. */
  getSkillLexicon() {
    return SKILL_LEXICON.map(entry => ({
      name: entry.name,
      category: entry.category,
      group: mapLexiconCategoryToSkillGroup(entry.category),
      taxonomyLabel: formatTaxonomyLabel(entry.category, entry.name),
      aliases: entry.aliases
    }));
  }

  /**
   * Classifies a manually typed skill or keyword deterministically via the skill taxonomy
   * first, then MongoDB catalog, then local AI fallback. Unknown entries are flagged for review
   * rather than silently appended to the last or wrong category.
   */
  async classifySkillInput(rawTerm: string, selectedGroup?: SkillGroupKey) {
    const cleaned = rawTerm.trim().replace(/\s+/g, ' ');
    if (!cleaned) {
      throw new AppError('Skill or keyword cannot be empty.', 400, 'VALIDATION_ERROR');
    }

    const lex = lookupSkillFlexible(cleaned);
    if (lex) {
      const group = mapLexiconCategoryToSkillGroup(lex.category);
      const taxonomyLabel = formatTaxonomyLabel(lex.category, lex.name);
      const mismatch = Boolean(selectedGroup && selectedGroup !== group);
      return {
        input: cleaned,
        canonicalName: lex.name,
        category: lex.category,
        taxonomyLabel,
        group,
        groupLabel: SKILL_GROUP_LABELS[group],
        confidence: 'high' as const,
        source: 'taxonomy' as const,
        needsReview: false,
        mismatch,
        mismatchMessage: mismatch && selectedGroup
          ? `"${lex.name}" belongs to ${taxonomyLabel} (${SKILL_GROUP_LABELS[group]}), not ${SKILL_GROUP_LABELS[selectedGroup]}.`
          : null,
        rationale: `Matched SkillBridge taxonomy (${taxonomyLabel}).`
      };
    }

    const regex = new RegExp(`^${escapeRegExp(cleaned)}$`, 'i');
    const catalogSkill = await Skill.findOne({
      $or: [{ canonicalName: regex }, { aliases: regex }]
    }).lean();
    if (catalogSkill && catalogSkill.category && catalogSkill.category !== 'General') {
      const group = mapLexiconCategoryToSkillGroup(catalogSkill.category);
      const taxonomyLabel = formatTaxonomyLabel(catalogSkill.category, catalogSkill.canonicalName);
      const mismatch = Boolean(selectedGroup && selectedGroup !== group);
      return {
        input: cleaned,
        canonicalName: catalogSkill.canonicalName,
        category: catalogSkill.category,
        taxonomyLabel,
        group,
        groupLabel: SKILL_GROUP_LABELS[group],
        confidence: 'medium' as const,
        source: 'catalog' as const,
        needsReview: false,
        mismatch,
        mismatchMessage: mismatch && selectedGroup
          ? `"${catalogSkill.canonicalName}" belongs to ${taxonomyLabel} (${SKILL_GROUP_LABELS[group]}), not ${SKILL_GROUP_LABELS[selectedGroup]}.`
          : null,
        rationale: `Matched skill catalogue under ${taxonomyLabel}.`
      };
    }

    // Local AI fallback for unfamiliar technical terms (read-only; does not write to Skill collection)
    try {
      const response = await aiHttp.post(
        '/api/v1/skills/normalize',
        { skills: [cleaned] },
        { timeout: 8000 }
      );
      const normalized = response.data?.normalized_skills?.[0] as
        | { canonical_name?: string; category?: string; confidence?: number | null; evidence?: string[] }
        | undefined;
      const aiCat = (normalized?.category || '').trim();
      const aiName = (normalized?.canonical_name || cleaned).trim();
      const evidenceText = Array.isArray(normalized?.evidence) ? normalized!.evidence.join(' ').toLowerCase() : '';
      const isUnrecognized =
        evidenceText.includes('not recognised') ||
        evidenceText.includes('not recognized') ||
        (typeof normalized?.confidence === 'number' && normalized.confidence < 0.7) ||
        normalized?.confidence == null;
      if (
        !isUnrecognized &&
        aiCat &&
        !['general', 'unknown', 'other', 'unclassified'].includes(aiCat.toLowerCase())
      ) {
        const group = mapLexiconCategoryToSkillGroup(aiCat);
        const taxonomyLabel = formatTaxonomyLabel(aiCat, aiName);
        const mismatch = Boolean(selectedGroup && selectedGroup !== group);
        return {
          input: cleaned,
          canonicalName: aiName,
          category: aiCat,
          taxonomyLabel,
          group,
          groupLabel: SKILL_GROUP_LABELS[group],
          confidence: 'medium' as const,
          source: 'ai' as const,
          needsReview: false,
          mismatch,
          mismatchMessage: mismatch && selectedGroup
            ? `"${aiName}" was classified as ${taxonomyLabel} (${SKILL_GROUP_LABELS[group]}), not ${SKILL_GROUP_LABELS[selectedGroup]}.`
            : null,
          rationale: `Classified by local AI fallback under ${taxonomyLabel}.`
        };
      }
    } catch {
      // Fall through cleanly to explicit unclassified/review state
    }

    return {
      input: cleaned,
      canonicalName: cleaned,
      category: 'Unclassified',
      taxonomyLabel: 'Needs Review',
      group: null,
      groupLabel: null,
      confidence: 'low' as const,
      source: 'unclassified' as const,
      needsReview: true,
      mismatch: false,
      mismatchMessage: null,
      rationale: `"${cleaned}" was not recognized with high confidence. Please review and choose a category before saving.`
    };
  }
}

export default new UnifiedProfileService();
