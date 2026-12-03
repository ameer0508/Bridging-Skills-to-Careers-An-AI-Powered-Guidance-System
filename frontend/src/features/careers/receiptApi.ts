import { useQuery } from '@tanstack/react-query';
import apiClient from '../../lib/axios';

/** One requirement in the match working: GET /careers/:careerId/receipt → match.lines[]. */
export interface ReceiptMatchLine {
  skillName: string;
  importance: string;
  weight: number;
  multiplier: number;
  pointsPossible: number;
  status: 'applied' | 'listed' | 'inferred' | 'missing' | string;
  evidenceScore: number;
  inferredFrom?: string;
  credit: number;
  pointsEarned: number;
  working: string;
}

export interface ReceiptPenalty {
  rate: number;
  requiredMissing: number;
  requiredTotal: number;
  value: number;
}

export interface ReceiptReadinessLine {
  skillName: string;
  importance: string;
  pointsPossible: number;
  credit: number;
  inferredFrom?: string;
  experience: 'work' | 'project' | 'none';
  project: boolean;
  certified: boolean;
}

export interface ScoreReceipt {
  careerId: string;
  careerTitle: string;
  computedAt: string;
  scoringVersion?: string;
  stored: { matchScore: number | null; readinessScore: number | null };
  match: {
    score: number;
    formula: string;
    lines: ReceiptMatchLine[];
    pointsEarned: number;
    pointsPossible: number;
    penalty: ReceiptPenalty;
    working: string;
  };
  readiness: {
    score: number;
    tier?: string;
    formula: string;
    dimensions: Array<{ name: string; score: number; weight: number; contribution: number; detail: string | null }>;
    lines: ReceiptReadinessLine[];
    education: {
      source: 'profile' | 'resume' | 'none';
      degree: string | null;
      branch: string | null;
      grade: string | number | null;
      hasDegree: boolean;
      relevantBranch: boolean;
      gradeCredit: number;
      record: number;
      certifiedShare: number;
      working: string;
    };
    rules?: { weights: Record<string, number>; fresherProjectExperienceCredit: number; experienceLevel: string };
    weightedSum: number;
    penalty: ReceiptPenalty;
    working: string;
  };
  note: string;
}

export const receiptKey = (careerId: string) => ['careers', careerId, 'receipt'] as const;

/** "Why this score?" for one career. Fetched only while the receipt is open. */
export const useScoreReceipt = (careerId: string, enabled: boolean) =>
  useQuery<ScoreReceipt>({
    queryKey: receiptKey(careerId),
    queryFn: async () => (await apiClient.get(`/careers/${careerId}/receipt`)).data.data,
    enabled: enabled && !!careerId,
    staleTime: 30_000,
  });
