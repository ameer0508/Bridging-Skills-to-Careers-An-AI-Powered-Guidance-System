import type { QueryClient } from '@tanstack/react-query';
import apiClient from '../../lib/axios';

export type ProfileSource = 'none' | 'resume' | 'manual' | 'hybrid';

export interface ProfileEducation {
  institution: string;
  degree: string;
  specialization?: string;
  startYear?: string;
  graduationYear?: string;
  grade?: string;
  gradeValue?: string;
  gradeType?: string;
  gradeScale?: string;
  originalGradeText?: string;
  source?: 'manual' | 'resume';
}

export interface ProfileExperience {
  organization: string;
  jobTitle: string;
  employmentType?: string;
  duration?: string;
  responsibilities: string[];
  technologies: string[];
  achievements?: string[];
  source?: 'manual' | 'resume';
}

export interface ProfileProject {
  title: string;
  description: string;
  technologies: string[];
  skillsDemonstrated: string[];
  projectUrl?: string;
  duration?: string;
  contributions: string[];
  outcomes?: string[];
  source?: 'manual' | 'resume';
}

export interface ProfileCertification {
  name: string;
  issuer: string;
  issueDate?: string;
  credentialUrl?: string;
  source?: 'manual' | 'resume';
}

export interface ProfileSkillGroups {
  technical: string[];
  programmingLanguages: string[];
  frameworks: string[];
  databases: string[];
  tools: string[];
  softSkills: string[];
}

export interface ProfileCareerPreferences {
  targetRoles: string[];
  preferredDomains: string[];
  careerInterests: string[];
  experienceLevel: 'entry' | 'mid' | 'senior' | 'lead' | 'executive';
  learningGoals: string[];
}

export interface UnifiedProfile {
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
  education: ProfileEducation[];
  skills: ProfileSkillGroups;
  flatSkills: string[];
  experience: ProfileExperience[];
  projects: ProfileProject[];
  certifications: ProfileCertification[];
  careerPreferences: ProfileCareerPreferences;
  extractionSummary?: {
    status: 'extracted' | 'partial' | 'needs_review';
    populatedCount: number;
    totalSections: number;
    missingSections: string[];
  };
}

export interface SaveUnifiedProfilePayload {
  mode: 'manual' | 'resume_review' | 'merge';
  mergeStrategy?: 'replace' | 'merge';
  basicInfo: UnifiedProfile['basicInfo'];
  education: ProfileEducation[];
  skills: ProfileSkillGroups;
  flatSkills: string[];
  experience: ProfileExperience[];
  projects: ProfileProject[];
  certifications: ProfileCertification[];
  careerPreferences: ProfileCareerPreferences;
  extractionSummary?: {
    status: 'extracted' | 'partial' | 'needs_review';
    populatedCount: number;
    totalSections: number;
    missingSections: string[];
  };
}

export interface ResumeDraftResponse {
  parsingStatus: 'pending' | 'processing' | 'completed' | 'failed';
  resumeId: string;
  fileName: string;
  atsScore?: number;
  draft: Omit<UnifiedProfile, 'hasActiveResume' | 'activeResumeFileName'> | null;
  diff: {
    hasExistingProfile: boolean;
    newSkillsCount: number;
    newSkills: string[];
    newEducationCount: number;
    newExperienceCount: number;
    newProjectsCount: number;
    newCertificationsCount: number;
  } | null;
}

export interface LexiconSkill {
  name: string;
  category: string;
  group?: keyof ProfileSkillGroups;
  taxonomyLabel?: string;
  aliases: string[];
}

export async function fetchUnifiedProfile(): Promise<UnifiedProfile> {
  const res = await apiClient.get('/users/me/profile');
  return res.data.data.profile;
}

export async function saveUnifiedProfile(payload: SaveUnifiedProfilePayload): Promise<UnifiedProfile> {
  const res = await apiClient.put('/users/me/profile', payload);
  return res.data.data.profile;
}

export async function fetchResumeDraft(): Promise<ResumeDraftResponse> {
  const res = await apiClient.get('/users/me/profile/resume-draft');
  return res.data.data;
}

export async function mergeActiveResume(
  strategy: 'merge' | 'replace_with_resume' = 'merge'
): Promise<UnifiedProfile> {
  const res = await apiClient.post('/users/me/profile/merge-resume', { strategy });
  return res.data.data.profile;
}

export interface SkillClassificationResult {
  input: string;
  canonicalName: string;
  category: string;
  taxonomyLabel: string;
  group: keyof ProfileSkillGroups | null;
  groupLabel: string | null;
  confidence: 'high' | 'medium' | 'low';
  source: 'taxonomy' | 'catalog' | 'ai' | 'unclassified';
  needsReview: boolean;
  mismatch: boolean;
  mismatchMessage: string | null;
  rationale: string;
}

export interface CareerCatalogItem {
  id: string;
  title: string;
  category: string;
  domain: string;
  description: string;
  experienceLevel?: string;
  specializations?: string[];
  relatedPaths?: string[];
  roadmapCategories?: string[];
  isCustom?: boolean;
}

export async function fetchSkillLexicon(): Promise<LexiconSkill[]> {
  const res = await apiClient.get('/users/me/profile/lexicon');
  return res.data.data.skills;
}

export async function classifyProfileSkill(
  term: string,
  selectedGroup?: keyof ProfileSkillGroups
): Promise<SkillClassificationResult> {
  const res = await apiClient.post('/users/me/profile/classify-skill', {
    term,
    selectedGroup,
  });
  return res.data.data;
}

export interface CareerDomainWithRoles {
  id: string;
  name: string;
  description: string;
  specializations: string[];
  roles: CareerCatalogItem[];
}

export async function fetchCareerDomains(): Promise<CareerDomainWithRoles[]> {
  const res = await apiClient.get('/careers/domains');
  return res.data.data.domains || [];
}

export async function fetchCareerCatalog(q?: string, domain?: string): Promise<CareerCatalogItem[]> {
  const res = await apiClient.get('/careers/catalog', {
    params: {
      ...(q ? { q } : {}),
      ...(domain && domain !== 'All' ? { domain } : {}),
    },
  });
  return res.data.data.careers || [];
}

export async function createCustomCareer(payload: {
  title: string;
  domain?: string;
  description?: string;
  experienceLevel?: string;
}): Promise<{
  alreadyExists: boolean;
  suggestedDomain: string;
  career: CareerCatalogItem;
}> {
  const res = await apiClient.post('/careers/custom', payload);
  return res.data.data;
}

export function invalidateProfileIntelligence(queryClient: QueryClient): void {
  const keys = [
    ['unifiedProfile'],
    ['userProfile'],
    ['user', 'me'],
    ['activeResume'],
    ['resumes', 'me'],
    ['resume-evidence-review'],
    ['skills', 'me'],
    ['skills', 'graph'],
    ['skills', 'freshness'],
    ['careers', 'matches'],
    ['careers', 'matches', 'list'],
    ['careers-matches'],
    ['careers-for-roadmap'],
    ['careers-for-ai'],
    ['careers', 'catalog'],
    ['careers', 'domains'],
    ['careers', 'compare'],
    ['readiness'],
    ['recommendations'],
    ['next-actions'],
    ['roadmap'],
    ['learning-resources'],
    ['project-suggestions'],
    ['opportunities'],
    ['opportunities-count'],
    ['interviews'],
    ['interview'],
    ['conversations'],
    ['analytics'],
    ['career-snapshot'],
    ['careerSnapshot'],
    ['home-snapshot'],
  ];
  for (const key of keys) {
    queryClient.invalidateQueries({ queryKey: key });
  }
}
