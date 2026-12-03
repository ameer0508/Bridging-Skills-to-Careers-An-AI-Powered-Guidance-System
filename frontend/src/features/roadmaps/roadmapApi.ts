import apiClient from '../../lib/axios';
import { isNotFound } from '../user/userApi';

export type RoadmapTaskType = 'course' | 'project' | 'skill_check' | 'resume';

export const TASK_TYPE_TEXT: Record<RoadmapTaskType, string> = {
  course: 'Course',
  project: 'Project',
  skill_check: 'Skill check',
  resume: 'Resume',
};

/** One entry of GET /roadmap/:careerId/history (backend/src/models/RoadmapHistory.ts), newest first. */
export interface RoadmapHistoryEntry {
  action: string;
  details: string;
  changes?: {
    added: string[];
    removed: Array<{ title: string; targetSkill: string; reason: 'evidenced' | 'no_longer_recommended' }>;
    preserved: number;
  };
  createdAt: string;
}

export const REMOVED_REASON_TEXT: Record<'evidenced' | 'no_longer_recommended', string> = {
  evidenced: 'you now have evidence for it',
  no_longer_recommended: 'no longer recommended for this career',
};

export const roadmapApi = {
  /** Null when the server does not offer the history yet (404), so callers hide it. */
  history: async (careerId: string): Promise<RoadmapHistoryEntry[] | null> => {
    try {
      const data = (await apiClient.get(`/roadmap/${careerId}/history`)).data.data;
      const list = Array.isArray(data) ? data : Array.isArray(data?.history) ? data.history : [];
      return list as RoadmapHistoryEntry[];
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
  },
};

/** Entries that changed the plan itself (a rebuild), as opposed to marking a task. */
export const isPlanChange = (e: RoadmapHistoryEntry) =>
  Boolean(e.changes) || /^(created|regenerated)$|rebuil|recalculat|adapt/i.test(e.action);

/** Plain words for a history action ('created', 'regenerated', 'item_completed', …). */
export const historyActionText = (action: string): string => {
  if (action === 'created') return 'Roadmap created';
  if (action === 'regenerated') return 'Roadmap rebuilt';
  if (action === 'completed') return 'Roadmap finished';
  const item = /^item_(.+)$/.exec(action);
  if (item) return `Task ${item[1].replace(/_/g, ' ')}`;
  return action.replace(/_/g, ' ');
};
