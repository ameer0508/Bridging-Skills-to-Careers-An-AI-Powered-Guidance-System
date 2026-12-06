import { useQuery, type QueryClient } from '@tanstack/react-query';
import apiClient from '../../lib/axios';
import { useAuthStore } from '../../store/authStore';
import { toReadinessList, type ReadinessRecord } from '../../lib/readiness';
import { careerLabApi, type CareerOption } from '../careerLab/careerLabApi';
import type { CareerMatchData } from './aurora/types';

/** Everything worked out for the target career; refreshed whenever the target changes. */
const TARGET_DEPENDENT_KEYS = [['userProfile'], ['career-snapshot'], ['careers'], ['readiness'], ['recommendations'], ['next-actions'], ['roadmap'], ['journey'], ['opportunities'], ['orchestrator']];

export const refreshAfterTargetChange = (queryClient: QueryClient) =>
  Promise.all(TARGET_DEPENDENT_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey })));

/** GET /careers/matches, cached as { matches } under ['careers', 'matches'] like the other pages. */
export const useCareerMatches = () =>
  useQuery<{ matches: CareerMatchData[] }>({
    queryKey: ['careers', 'matches'],
    queryFn: async () => (await apiClient.get('/careers/matches')).data.data,
  });

/** GET /readiness as a list, under ['readiness'] (the payload) like the other pages. */
export const useReadinessList = () =>
  useQuery({
    queryKey: ['readiness'],
    queryFn: async () => (await apiClient.get('/readiness')).data.data,
    select: (payload: unknown): ReadinessRecord[] => toReadinessList(payload),
  });

/** GET /careers/catalog: every active career, shared by onboarding, Careers and the Career Lab. */
export const useCareerCatalog = (enabled = true) =>
  useQuery<CareerOption[]>({ queryKey: ['career-lab', 'catalog'], queryFn: careerLabApi.catalog, staleTime: 10 * 60 * 1000, enabled });

export interface CareerFocus {
  careerId: string;
  title: string;
  /** True when this is the target the student chose; false when it is only their closest match. */
  isTarget: boolean;
  match: CareerMatchData | null;
}

/** The chosen target career if there is one, otherwise the closest stored match. */
export const pickCareer = (matches: CareerMatchData[] | undefined, targetCareerId?: string | null, targetRole?: string | null): CareerFocus | null => {
  const list = matches ?? [];
  if (targetCareerId) {
    const match = list.find((m) => m.careerId._id === targetCareerId) ?? null;
    return { careerId: targetCareerId, title: match?.careerId.title ?? targetRole ?? 'Your target career', isTarget: true, match };
  }
  const top = list[0];
  return top ? { careerId: top.careerId._id, title: top.careerId.title, isTarget: false, match: top } : null;
};

/** The career the core pages focus on, from the signed-in user and the stored matches. */
export const useCareerFocus = () => {
  const user = useAuthStore((s) => s.user);
  const matches = useCareerMatches();
  return { matches, focus: pickCareer(matches.data?.matches, user?.targetCareerId, user?.targetRole) };
};
