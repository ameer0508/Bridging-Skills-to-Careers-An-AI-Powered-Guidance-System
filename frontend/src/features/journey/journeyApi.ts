import { useQuery } from '@tanstack/react-query';
import apiClient from '../../lib/axios';

export type JourneyEventKind = 'resume_uploaded' | 'task_completed' | 'skill_check_passed' | 'interview_completed' | 'target_changed' | 'github_checked';

export interface JourneyEvent {
  at: string;
  kind: JourneyEventKind | string;
  title: string;
  detail?: string;
}

export interface JourneyPoint {
  at: string;
  readiness: number;
}

/** GET /users/me/journey: recorded readiness scores for one career and the dated things done along the way. */
export interface Journey {
  careerId: string | null;
  careerTitle: string | null;
  basis: 'requested' | 'target' | 'closest_match' | 'none';
  points: JourneyPoint[];
  events: JourneyEvent[];
  first: JourneyPoint | null;
  latest: JourneyPoint | null;
  note: string;
}

export const EVENT_KIND_TEXT: Record<string, string> = {
  resume_uploaded: 'Resume',
  task_completed: 'Roadmap task',
  skill_check_passed: 'Skill check',
  interview_completed: 'Interview',
  target_changed: 'Target',
  github_checked: 'GitHub',
};

/** Without a careerId the server uses the target, else the closest match, and says which in `basis`. */
export const useJourney = (careerId?: string | null) =>
  useQuery<Journey>({
    queryKey: ['journey', careerId ?? 'default'],
    queryFn: async () => (await apiClient.get('/users/me/journey', { params: careerId ? { careerId } : undefined })).data.data,
    staleTime: 30_000,
  });
