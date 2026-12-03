import type { OpportunitySearchMeta } from './SearchResultsNotice';

/** A job posting from GET /opportunities, or a saved one from GET /opportunities/saved. */
export interface OpportunityItem {
  externalId: string;
  /** Readable source name, e.g. "JSearch API"; sample listings name themselves as such. */
  provider: string;
  title: string;
  company: string;
  description: string;
  location: string;
  remote: boolean;
  employmentType: string;
  salary?: { min?: number; max?: number; currency?: string; period?: string } | string | null;
  /** Null when the provider did not state a posting date. */
  postedAt: string | Date | null;
  applicationUrl: string;
  skills: string[];
  skillbridgeMatchScore: number | null;
  matchedSkills: string[];
  missingSkills: string[];
  matchExplanation?: string;
  matchStatus?: 'SCORED' | 'NO_REQUIREMENTS' | 'NO_CANDIDATE_EVIDENCE';
  /** True for built-in demo listings (no live provider configured). */
  isSample?: boolean;
  /** From the server: how old the listing is by the source's own date, or that it is a sample or undated. */
  freshness?: { status: 'new' | 'recent' | 'old' | 'undated' | 'sample'; ageDays: number | null; label: string };
  status?: string;
  // Tracking fields, present on saved jobs
  notes?: string;
  reminderAt?: string | null;
  reminderNote?: string;
  reminderDue?: boolean;
  appliedAt?: string;
  statusHistory?: Array<{ status: string; changedAt: string; note?: string }>;
  _id?: string;
}

export interface OpportunitySearchResult {
  opportunities: OpportunityItem[];
  providerHealth?: { status: string; provider: string; message?: string };
  meta?: OpportunitySearchMeta;
}

export type ApplicationStatus = 'saved' | 'applied' | 'interviewing' | 'offer' | 'rejected' | 'withdrawn';

/** The board's four columns and the saved-job statuses each one holds. */
export const BOARD_COLUMNS: Array<{ id: string; title: string; statuses: ApplicationStatus[]; empty: string }> = [
  { id: 'saved', title: 'Saved', statuses: ['saved'], empty: 'Save a listing from the search to start.' },
  { id: 'applied', title: 'Applied', statuses: ['applied'], empty: 'Move a job here once you have applied.' },
  { id: 'interview', title: 'Interview', statuses: ['interviewing'], empty: 'Jobs where you have an interview.' },
  { id: 'outcome', title: 'Outcome', statuses: ['offer', 'rejected', 'withdrawn'], empty: 'Offers, rejections and jobs you withdrew from.' },
];

/** Options of the "Move to" select on a board card. */
export const MOVE_TO_OPTIONS: Array<{ value: ApplicationStatus; label: string }> = [
  { value: 'saved', label: 'Saved' },
  { value: 'applied', label: 'Applied' },
  { value: 'interviewing', label: 'Interview' },
  { value: 'offer', label: 'Outcome: offer' },
  { value: 'rejected', label: 'Outcome: rejected' },
  { value: 'withdrawn', label: 'Outcome: withdrawn' },
];

/** A listing is sample data when it says so, or when the whole search came from the built-in set. */
export const isSampleListing = (opp: Pick<OpportunityItem, 'isSample'>, metaSource?: string): boolean => Boolean(opp.isSample) || metaSource === 'sample';
