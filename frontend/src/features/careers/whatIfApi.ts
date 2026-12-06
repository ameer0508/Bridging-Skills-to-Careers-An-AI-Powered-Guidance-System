import { keepPreviousData, useQuery } from '@tanstack/react-query';
import apiClient from '../../lib/axios';

export type WhatIfChange =
  | { type: 'add_skill'; skill: string }
  | { type: 'add_project'; skills: string[]; name?: string }
  | { type: 'pass_assessment'; skill: string };

export interface WhatIfRequirementChange {
  skillName: string;
  importance: string;
  pointsPossible: number;
  statusBefore: string;
  statusAfter: string;
  pointsBefore: number;
  pointsAfter: number;
  pointsDelta: number;
}

export interface WhatIfCareer {
  careerId: string;
  careerTitle: string;
  scoreBefore: number;
  scoreAfter: number;
  scoreDelta: number;
  missingRequiredBefore: number;
  missingRequiredAfter: number;
  requirementChanges: WhatIfRequirementChange[];
  /** Absent on servers older than the readiness what-if. */
  readinessBefore?: number;
  readinessAfter?: number;
  readinessDelta?: number;
}

export interface WhatIfResult {
  hasProfile: boolean;
  changesApplied: number;
  careers: WhatIfCareer[];
  note: string;
}

/** The server accepts at most this many changes in one what-if. */
export const MAX_WHAT_IF_CHANGES = 10;

/**
 * POST /careers/what-if for one career. Nothing is saved. A newer set of changes replaces the
 * request in flight (React Query aborts it through the signal), and the last result stays on
 * screen while the next one loads.
 */
export const useWhatIf = (careerId: string, changes: WhatIfChange[]) =>
  useQuery<WhatIfResult>({
    queryKey: ['careers', careerId, 'what-if', changes],
    queryFn: async ({ signal }) => (await apiClient.post('/careers/what-if', { changes, careerIds: [careerId] }, { signal })).data.data,
    enabled: changes.length > 0 && !!careerId,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    retry: false,
  });
