import apiClient from '../../lib/axios';

/** Education as stored on the user (GET/PUT /users/me). Every field may be missing on older accounts. */
export interface Education {
  degree?: string;
  branch?: string;
  institution?: string;
  startYear?: number | null;
  endYear?: number | null;
  grade?: { value: number; scale: number } | null;
}

export interface PastTarget {
  careerId: string;
  careerTitle: string;
  setAt: string;
  replacedAt: string;
}

/** The fields of GET /users/me these pages read. */
export interface MeProfile {
  id: string;
  fullName?: string;
  email?: string;
  targetCareerId?: string | null;
  targetRole?: string;
  education?: Education | null;
  pastTargets?: PastTarget[];
}

export type FinishedTaskType = 'course' | 'project' | 'skill_check' | 'resume';

/** GET /users/me/record: what a student keeps whatever target they choose. */
export interface UserRecord {
  verifiedSkills: Array<{ name: string; how: 'skill_check' | 'github_repository'; detail: string }>;
  finishedTasks: Array<{ title: string; taskType: FinishedTaskType | null; completedAt: string | null; careerTitle: string }>;
  achievements: string[];
  interviewHistory: { sessions: number; lastCompletedAt: string | null; averageScore: number | null };
  pastTargets: PastTarget[];
}

export const PROFILE_KEY = ['userProfile'] as const;
export const RECORD_KEY = ['userProfile', 'record'] as const;

export const userApi = {
  me: async (): Promise<MeProfile> => (await apiClient.get('/users/me')).data.data,
  record: async (): Promise<UserRecord> => (await apiClient.get('/users/me/record')).data.data,
  saveEducation: async (education: Education): Promise<MeProfile> => (await apiClient.put('/users/me', { education })).data.data,
  /** The same call the profile pages use to set the goal; the server recalculates from it. */
  setTarget: async (careerId: string, careerTitle: string): Promise<MeProfile> =>
    (await apiClient.put('/users/me', { targetCareerId: careerId, targetRole: careerTitle })).data.data,
};
