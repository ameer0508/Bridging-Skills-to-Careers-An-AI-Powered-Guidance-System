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
  contributions: string[];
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

export async function fetchSkillLexicon(): Promise<LexiconSkill[]> {
  const res = await apiClient.get('/users/me/profile/lexicon');
  return res.data.data.skills;
}

export function invalidateProfileIntelligence(queryClient: QueryClient): void {
  const keys = [
    ['unifiedProfile'],
    ['userProfile'],
    ['activeResume'],
    ['skills', 'me'],
    ['skills', 'graph'],
    ['skills', 'freshness'],
    ['careers', 'matches'],
    ['careers', 'matches', 'list'],
    ['readiness'],
    ['recommendations'],
    ['next-actions'],
    ['roadmap'],
    ['analytics'],
    ['career-snapshot'],
    ['careerSnapshot'],
  ];
  for (const key of keys) {
    queryClient.invalidateQueries({ queryKey: key });
  }
}
