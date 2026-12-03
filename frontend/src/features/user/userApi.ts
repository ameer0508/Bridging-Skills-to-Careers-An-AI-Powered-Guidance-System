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

export const TASK_TYPE_LABEL: Record<FinishedTaskType, string> = {
  course: 'Course',
  project: 'Project',
  skill_check: 'Skill check',
  resume: 'Resume',
};

/** GET /users/me/record: what a student keeps whatever target they choose. */
export interface UserRecord {
  verifiedSkills: Array<{ name: string; how: 'skill_check' | 'github_repository'; detail: string }>;
  finishedTasks: Array<{ title: string; taskType: FinishedTaskType | null; completedAt: string | null; careerTitle: string }>;
  achievements: string[];
  interviewHistory: { sessions: number; lastCompletedAt: string | null; averageScore: number | null };
  pastTargets: PastTarget[];
}

/** True for an HTTP 404, e.g. an endpoint this server does not have yet. */
export const isNotFound = (error: unknown) => {
  // lib/axios rejects with { status }, a raw axios error carries response.status
  const e = error as { status?: number; response?: { status?: number } } | null;
  return e?.status === 404 || e?.response?.status === 404;
};

export const PROFILE_KEY = ['userProfile'] as const;
export const RECORD_KEY = ['userProfile', 'record'] as const;

export const userApi = {
  me: async (): Promise<MeProfile> => (await apiClient.get('/users/me')).data.data,
  /** Null when the server has no record endpoint yet (404), so the page hides the card instead of failing. */
  record: async (): Promise<UserRecord | null> => {
    try {
      return (await apiClient.get('/users/me/record')).data.data ?? null;
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
  },
  saveEducation: async (education: Education): Promise<MeProfile> => (await apiClient.put('/users/me', { education })).data.data,
  /** The same call the profile pages use to set the goal; the server recalculates from it. */
  setTarget: async (careerId: string, careerTitle: string): Promise<MeProfile> =>
    (await apiClient.put('/users/me', { targetCareerId: careerId, targetRole: careerTitle })).data.data,
};
