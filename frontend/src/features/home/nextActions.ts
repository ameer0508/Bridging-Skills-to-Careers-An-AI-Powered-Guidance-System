import apiClient from '../../lib/axios';

/** Shapes of GET /recommendations/next-actions (backend/src/services/NextBestAction.ts). */
export interface NextAction {
  id: string;
  kind: 'verify' | 'project' | 'portfolio';
  title: string;
  skills: string[];
  link: string;
  score: number;
  rank: number;
  baselineRank: number;
  factors: {
    impact: number;
    scoreBefore: number;
    scoreAfter: number;
    requiredGapsAddressed: number;
    existingEvidence: number;
    needsLearningFirst: string[];
    effortHours: { low: number; high: number; basis: string };
    capacity: { hoursPerWeek: number | null; weeks: { low: number; high: number } | null; fitsTwoWeeks: boolean | null };
    market: { note: string };
  };
  reasons: string[];
}

export interface NextActions {
  hasProfile: boolean;
  career: { id: string; title: string } | null;
  scoreNow: number | null;
  totalCandidates: number;
  actions: NextAction[];
  weights: { requiredGap: number; fitsCapacity: number; needsLearningFirst: number; market: number };
  note: string;
}

export const NEXT_ACTIONS_KEY = ['next-actions'] as const;
export const fetchNextActions = async (): Promise<NextActions> => (await apiClient.get('/recommendations/next-actions')).data.data;

export const ACTION_LINK_TEXT: Record<NextAction['kind'], string> = {
  verify: 'Open skill checks',
  project: 'Open practice projects',
  portfolio: 'Open portfolio',
};

/** GET /activity, the parts Home reads. */
export interface ActivityOverview {
  streak: { current: number; activeToday: boolean; lastActiveOn: string | null };
  recent?: Array<{ at: string; type: string; label: string }>;
}
