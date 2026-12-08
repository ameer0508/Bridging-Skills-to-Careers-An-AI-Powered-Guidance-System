import {
  OpportunityProvider,
  OpportunitySearchQuery,
  CanonicalOpportunity,
  EnrichedOpportunity,
  OpportunityProviderHealth,
  OpportunitySearchMeta,
} from './opportunities/OpportunityProvider.js';
import HimalayasProvider from './opportunities/HimalayasProvider.js';
import JSearchProvider from './opportunities/JSearchProvider.js';
import mongoose from 'mongoose';
import UserSkill from '../models/UserSkill.js';
import { buildUserSkillIndex, SkillEvidenceMatch } from '../utils/skillMatching.js';
import { extractJobRequirements, matchOpportunity } from './opportunities/OpportunityMatcher.js';
import SavedOpportunity, { ApplicationStatus, ISavedOpportunity } from '../models/SavedOpportunity.js';
import { AppError } from '../middlewares/errorHandler.js';
import { listingFreshness, providerDailyLimit, ProviderDailyQuota, repostKey, type ListingFreshnessStatus } from './opportunities/freshness.js';

function sanitizeText(raw?: string): string {
  if (!raw) return '';
  return raw
    .replace(/<script\b[^<]*>([\s\S]*?)<\/script>/gi, '')
    .replace(/<iframe\b[^<]*>([\s\S]*?)<\/iframe>/gi, '')
    .replace(/on\w+="[^"]*"/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Yearly amounts are compared directly; other periods are not converted, so they never pass a salary filter. */
const yearlyTop = (salary: CanonicalOpportunity['salary']): number | null => {
  if (!salary) return null;
  if (salary.period && salary.period !== 'YEARLY' && salary.period !== 'YEAR') return null;
  return salary.max ?? salary.min ?? null;
};

const DATE_WINDOW_DAYS: Record<string, number> = { today: 1, '3days': 3, week: 7, month: 30 };


export function formatSalary(salary?: CanonicalOpportunity['salary'] | null): string {
  if (!salary || (!salary.min && !salary.max)) return 'Salary not disclosed';
  const amount = (n: number) => n.toLocaleString('en-US');
  const range = salary.min && salary.max && salary.min !== salary.max
    ? `${amount(salary.min)} - ${amount(salary.max)}`
    : amount((salary.max || salary.min) as number);
  const period = salary.period ? ` per ${salary.period.toLowerCase().replace(/ly$/, '')}` : '';
  return `${salary.currency ? `${salary.currency} ` : ''}${range}${period}`;
}

export interface SavedOpportunityDetailsUpdate {
  notes?: string;
  /** ISO date, or null to clear the reminder. */
  reminderAt?: string | null;
  reminderNote?: string;
}

function sanitizeUrl(urlStr?: string): string {
  if (!urlStr) return '';
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // invalid URL format
  }
  return '';
}

const FRESHNESS_ZERO = { new: 0, recent: 0, old: 0, undated: 0, sample: 0 } as const;

const countFreshness = (list: EnrichedOpportunity[]): Record<ListingFreshnessStatus, number> => {
  const counts: Record<ListingFreshnessStatus, number> = { ...FRESHNESS_ZERO };
  for (const item of list) counts[item.freshness.status]++;
  return counts;
};

/** The meta of a search that shows nothing because no results could be obtained. */
const emptyMeta = (page: number, limit: number): OpportunitySearchMeta => ({
  total: 0, page, limit, hasMore: false, source: 'unavailable', fetchedAt: null, fromCache: false,
  duplicatesRemoved: 0, salaryDataAvailable: false, salaryFilter: null, excludedWithoutDate: 0,
  unavailableReason: 'provider_error', resultAgeSeconds: null, stale: false, freshness: { ...FRESHNESS_ZERO }, providerQuota: null,
});

class OpportunityService {
  private provider: OpportunityProvider;
  // Provider results only, keyed by search. Match scores are never cached: they are computed
  // per request from the user's current skills.
  private cache: Map<string, { data: CanonicalOpportunity[]; timestamp: number; duplicatesRemoved: number }> = new Map();
  private readonly CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
  // Outbound searches to a live provider per UTC day; cached results and samples do not count
  private quota = new ProviderDailyQuota(providerDailyLimit());

  constructor() {
    this.provider = new JSearchProvider();
  }

  /** Replaces the provider and its daily allowance. For tests: no real provider is ever contacted by them. */
  public useProvider(provider: OpportunityProvider, dailyLimit = providerDailyLimit()): () => void {
    const previous = { provider: this.provider, quota: this.quota, cache: this.cache };
    this.provider = provider;
    this.quota = new ProviderDailyQuota(dailyLimit);
    this.cache = new Map();
    return () => {
      this.provider = previous.provider;
      this.quota = previous.quota;
      this.cache = previous.cache;
    };
  }

  /**
   * Searches job postings, scores each against the user's evidenced skills, and reports
   * honestly where the results came from and what the filters removed.
   */
  async searchOpportunities(
    userId: string,
    query: OpportunitySearchQuery
  ): Promise<{ opportunities: EnrichedOpportunity[]; providerHealth: OpportunityProviderHealth; meta: OpportunitySearchMeta }> {
    const activeProvider = query.provider === 'himalayas' ? HimalayasProvider : this.provider;
    const health = await activeProvider.healthCheck();
    const page = query.page && query.page > 0 ? query.page : 1;
    const limit = Math.min(50, Math.max(1, query.limit || (query.provider === 'himalayas' ? 20 : 10)));

    // Candidate evidence: the user's skills, locked target role, and experience level
    let userSkillIndex = new Map<string, SkillEvidenceMatch>();
    let targetTitle = '';
    let candidateExperienceLevel = 'entry';
    if (mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(userId)) {
      try {
        const userObjId = new mongoose.Types.ObjectId(userId);
        userSkillIndex = await this.loadUserSkillIndex(userId);

        const { default: User } = await import('../models/User.js');
        const userDoc = await User.findById(userObjId).select('targetRole targetCareerId experienceLevel').lean();
        if (userDoc?.experienceLevel) candidateExperienceLevel = userDoc.experienceLevel;

        const { resolveTargetCareer } = await import('../utils/targetCareerResolver.js');
        const resolved = await resolveTargetCareer(userId);
        targetTitle = resolved.title || userDoc?.targetRole || '';
      } catch {
        // Without candidate evidence, postings are returned unscored (never with an invented score)
      }
    }

    // With no keywords the search is for the user's own best-matching career, if they have one
    const searchKeyword = (query.keywords || targetTitle || '').trim();
    const cacheKey = `${activeProvider.name}_${searchKeyword}_${query.country || query.location || 'all'}_${String(query.worldwide ?? '')}_${query.employmentType || ''}_${query.seniority || ''}_${query.sort || ''}_${query.cursor || page}_${query.datePosted || 'all'}`.toLowerCase();
    const cached = this.cache.get(cacheKey);
    const fromCache = Boolean(cached && Date.now() - cached.timestamp < this.CACHE_TTL_MS);

    let deduplicatedList: CanonicalOpportunity[];
    let duplicatesRemoved: number;
    let fetchedAt: number;
    let rawCount: number;
    let stale = false;
    // Only a live provider has a quota to protect; samples and blocked providers make no request
    const live = health.status === 'UP';
    if (fromCache && cached) {
      deduplicatedList = cached.data;
      duplicatesRemoved = cached.duplicatesRemoved;
      fetchedAt = cached.timestamp;
      rawCount = cached.data.length + cached.duplicatesRemoved;
    } else if (live && !this.quota.take()) {
      // Today's allowance of outbound searches is used up: no request is made
      if (cached) {
        deduplicatedList = cached.data;
        duplicatesRemoved = cached.duplicatesRemoved;
        fetchedAt = cached.timestamp;
        rawCount = cached.data.length + cached.duplicatesRemoved;
        stale = true;
      } else {
        const status = this.quota.status();
        return {
          opportunities: [],
          providerHealth: { status: 'UP', provider: activeProvider.name, message: `Today's limit of ${status.limit} job searches has been reached. New searches are possible after ${status.resetsAt}.` },
          meta: { ...emptyMeta(page, limit), unavailableReason: 'quota_exhausted', providerQuota: status },
        };
      }
    } else {
      let fetched: CanonicalOpportunity[];
      try {
        fetched = await activeProvider.search({ ...query, keywords: searchKeyword, page, limit });
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : 'External opportunity provider request failed';
        return {
          opportunities: [],
          providerHealth: { status: 'DOWN', provider: activeProvider.name, message: errorMsg },
          meta: { ...emptyMeta(page, limit), unavailableReason: 'provider_error', providerQuota: live ? this.quota.status() : null },
        };
      }
      rawCount = fetched.length;

      // Deduplicate by provider id, then by the same role re-posted by the same employer in the same place
      const byId = new Map<string, CanonicalOpportunity>();
      const seenReposts = new Set<string>();
      for (const opp of fetched) {
        const idKey = `${opp.provider}_${opp.externalId}`;
        const repost = repostKey(opp);
        if (byId.has(idKey) || seenReposts.has(repost)) continue;
        byId.set(idKey, opp);
        seenReposts.add(repost);
      }
      deduplicatedList = Array.from(byId.values());
      duplicatesRemoved = fetched.length - deduplicatedList.length;
      fetchedAt = Date.now();
      this.cache.set(cacheKey, { data: deduplicatedList, timestamp: fetchedAt, duplicatesRemoved });
    }

    // Score each posting against the requirements the employer actually wrote
    let results: EnrichedOpportunity[] = deduplicatedList.map((opp) =>
      this.enrich(opp, userSkillIndex, candidateExperienceLevel)
    );
    const salaryDataAvailable = results.some((o) => yearlyTop(o.salary) !== null);

    if (query.remoteOnly) results = results.filter((o) => o.remote);
    if (query.employmentType) {
      const wanted = query.employmentType.toLowerCase().replace(/[^a-z]/g, '');
      results = results.filter((o) => o.employmentType.toLowerCase().replace(/[^a-z]/g, '').includes(wanted));
    }

    let excludedWithoutDate = 0;
    const windowDays = query.datePosted ? DATE_WINDOW_DAYS[query.datePosted] : undefined;
    if (windowDays) {
      const cutoff = Date.now() - windowDays * 24 * 60 * 60 * 1000;
      excludedWithoutDate = results.filter((o) => !o.postedAt).length;
      results = results.filter((o) => o.postedAt && new Date(o.postedAt).getTime() >= cutoff);
    }

    let salaryFilter: OpportunitySearchMeta['salaryFilter'] = null;
    if (typeof query.salaryMin === 'number' && query.salaryMin > 0) {
      const min = query.salaryMin;
      // A posting that states no salary cannot be shown to meet a salary requirement
      salaryFilter = { requestedMin: min, excludedWithoutSalary: results.filter((o) => yearlyTop(o.salary) === null).length };
      results = results.filter((o) => (yearlyTop(o.salary) ?? -1) >= min);
    }

    const sorted = this.sortOpportunities(results, query.sortBy);
    const isSample =
      deduplicatedList.some((o) => o.isSample) || health.status === 'PENDING_CREDS' || health.status === 'BLOCKED_BY_POLICY';

    return {
      opportunities: sorted.slice(0, limit),
      providerHealth: health,
      meta: {
        total: sorted.length,
        page,
        limit,
        // Demo listings are a fixed set; a live provider may have more when it filled its page
        hasMore: sorted.length > limit || (!isSample && rawCount >= 10),
        source: isSample ? 'sample' : 'live',
        fetchedAt: new Date(fetchedAt).toISOString(),
        fromCache: fromCache || stale,
        duplicatesRemoved,
        salaryDataAvailable,
        salaryFilter,
        excludedWithoutDate,
        unavailableReason: null,
        resultAgeSeconds: Math.max(0, Math.round((Date.now() - fetchedAt) / 1000)),
        stale,
        freshness: countFreshness(sorted.slice(0, limit)),
        providerQuota: live ? this.quota.status() : null,
        ...(activeProvider.name === 'himalayas'
          ? {
              nextCursor: HimalayasProvider.lastNextCursor,
              attribution: {
                name: 'Himalayas',
                url: 'https://himalayas.app/jobs',
                scopeNote: 'Remote & worldwide-friendly positions from Himalayas. Individual listings open on Himalayas.',
              },
            }
          : {}),
      },
    };
  }

  /** Scores one posting for a candidate and sanitises its text fields. */
  private enrich(
    opp: CanonicalOpportunity,
    userSkillIndex: Map<string, SkillEvidenceMatch>,
    candidateExperienceLevel?: string
  ): EnrichedOpportunity {
    const description = sanitizeText(opp.description);
    const requirements = extractJobRequirements({
      skills: opp.skills,
      qualifications: opp.qualifications,
      description,
    });
    const freshness = listingFreshness(opp);
    const match = matchOpportunity(requirements, userSkillIndex, {
      candidateExperienceLevel,
      jobTitle: opp.title,
      listingFreshnessStatus: freshness.status,
    });

    return {
      ...opp,
      title: sanitizeText(opp.title),
      company: sanitizeText(opp.company),
      location: sanitizeText(opp.location),
      description,
      applicationUrl: sanitizeUrl(opp.applicationUrl) || `https://www.google.com/search?q=${encodeURIComponent(`${opp.title} ${opp.company} jobs`)}`,
      isSample: Boolean(opp.isSample),
      freshness,
      skillbridgeMatchScore: match.score,
      matchStatus: match.status,
      suitabilityTier: match.suitabilityTier,
      suitabilityLabel: match.suitabilityLabel,
      matchedSkills: match.matchedSkills,
      missingSkills: match.missingSkills,
      requirements: match.requirements,
      matchExplanation: match.explanation,
    };
  }

  /** The candidate's evidenced skills, indexed for matching. Empty when none are on record. */
  private async loadUserSkillIndex(userId: string): Promise<Map<string, SkillEvidenceMatch>> {
    if (mongoose.connection.readyState !== 1 || !mongoose.Types.ObjectId.isValid(userId)) {
      return new Map();
    }
    const docs = await UserSkill.find({ userId: new mongoose.Types.ObjectId(userId) }).populate('skillId');
    return buildUserSkillIndex(docs);
  }

  /**
   * Sorts opportunities based on match score, date, salary, or relevance.
   */
  private sortOpportunities(list: EnrichedOpportunity[], sortBy?: string): EnrichedOpportunity[] {
    const sorted = [...list];
    if (sortBy === 'date') {
      // Newest first; postings with no publication date go last
      const time = (o: EnrichedOpportunity) => (o.postedAt ? new Date(o.postedAt).getTime() : -Infinity);
      return sorted.sort((a, b) => time(b) - time(a));
    }
    if (sortBy === 'salary') {
      // Highest stated salary first; postings with no salary go last
      return sorted.sort((a, b) => (yearlyTop(b.salary) ?? -1) - (yearlyTop(a.salary) ?? -1));
    }
    if (sortBy === 'relevance') {
      return sorted;
    }
    // Default to match score; postings that could not be scored go last, in provider order
    return sorted.sort(
      (a, b) => (b.skillbridgeMatchScore ?? -1) - (a.skillbridgeMatchScore ?? -1)
    );
  }

  /**
   * Retrieves detailed opportunity by external ID.
   */
  async getOpportunityById(userId: string, externalId: string): Promise<EnrichedOpportunity | null> {
    // Postings are only available from the provider's search results, so look in recent
    // (cached) searches rather than running an unrelated new search, and score for this user.
    for (const entry of this.cache.values()) {
      const found = entry.data.find((opp) => opp.externalId === externalId);
      if (found) return this.enrich(found, await this.loadUserSkillIndex(userId));
    }
    return null;
  }

  /**
   * Saves an opportunity for persistent user bookmarking and application tracking.
   */
  async saveOpportunity(userId: string, oppData: Partial<EnrichedOpportunity>): Promise<ISavedOpportunity> {
    if (!oppData.externalId || !oppData.title || !oppData.company) {
      throw new AppError('Opportunity ID, title, and company are required.', 400);
    }

    const safeUrl = sanitizeUrl(oppData.applicationUrl);
    if (!safeUrl) {
      throw new AppError('Valid http/https application URL is required.', 400);
    }

    const provider = oppData.provider || 'JSearch API';
    const salaryStr = formatSalary(oppData.salary);

    // The same role from the same employer in the same place, already tracked under another id
    // (a re-post, or the same job from a second source), is not tracked twice
    const key = repostKey({ title: sanitizeText(oppData.title), company: sanitizeText(oppData.company), location: sanitizeText(oppData.location || 'Location not stated') });
    const tracked = await SavedOpportunity.find({ userId }).select('title company location provider externalId');
    const twin = tracked.find(s => !(s.provider === provider && s.externalId === oppData.externalId) && repostKey(s) === key);
    if (twin) {
      const existing = await SavedOpportunity.findById(twin._id);
      if (existing) {
        (existing as ISavedOpportunity & { alreadyTracked?: boolean }).alreadyTracked = true;
        return existing;
      }
    }

    const saved = await SavedOpportunity.findOneAndUpdate(
      { userId, provider, externalId: oppData.externalId },
      {
        $set: {
          title: sanitizeText(oppData.title),
          company: sanitizeText(oppData.company),
          location: sanitizeText(oppData.location || 'Location not stated'),
          salary: salaryStr,
          applicationUrl: safeUrl,
          postedAt: oppData.postedAt || undefined,
          skillbridgeMatchScore:
            typeof oppData.skillbridgeMatchScore === 'number' ? oppData.skillbridgeMatchScore : null,
          matchedSkills: oppData.matchedSkills || [],
          missingSkills: oppData.missingSkills || [],
          description: sanitizeText(oppData.description || ''),
          isSample: Boolean(oppData.isSample),
          remote: typeof oppData.remote === 'boolean' ? oppData.remote : undefined,
          employmentType: sanitizeText(oppData.employmentType || ''),
          matchExplanation: sanitizeText(oppData.matchExplanation || ''),
          savedAt: new Date(),
        },
        $setOnInsert: {
          status: 'saved',
          notes: '',
          statusHistory: [{ status: 'saved', changedAt: new Date(), recordedAt: new Date(), dateSource: 'recorded_at_change', note: '' }],
        },
      },
      { upsert: true, new: true, runValidators: true }
    );

    return saved;
  }

  /**
   * Removes one of the caller's saved opportunities. Like every saved-opportunity operation it is
   * scoped to the caller and reports 404 when the caller has no such record, whether the id is
   * unknown or belongs to someone else.
   */
  async unsaveOpportunity(userId: string, externalId: string): Promise<void> {
    const res = await SavedOpportunity.deleteOne({ userId, externalId });
    if (res.deletedCount === 0) {
      throw new AppError('Saved opportunity not found.', 404, 'SAVED_OPPORTUNITY_NOT_FOUND');
    }
  }

  /**
   * Updates the notes and follow-up reminder of a saved opportunity without changing its status.
   */
  async updateSavedDetails(
    userId: string,
    externalId: string,
    update: SavedOpportunityDetailsUpdate
  ): Promise<ISavedOpportunity> {
    const doc = await SavedOpportunity.findOne({ userId, externalId });
    if (!doc) throw new AppError('Saved opportunity not found.', 404, 'SAVED_OPPORTUNITY_NOT_FOUND');

    if (typeof update.notes === 'string') doc.notes = sanitizeText(update.notes).slice(0, 2000);
    if (update.reminderAt === null) {
      doc.reminderAt = null;
      doc.reminderNote = '';
    } else if (typeof update.reminderAt === 'string') {
      const when = new Date(update.reminderAt);
      if (Number.isNaN(when.getTime())) throw new AppError('Reminder date is not a valid date.', 400, 'VALIDATION_ERROR');
      if (when.getTime() < Date.now() - 60 * 1000) {
        throw new AppError('Reminder date must be in the future.', 400, 'VALIDATION_ERROR');
      }
      doc.reminderAt = when;
    }
    if (typeof update.reminderNote === 'string' && doc.reminderAt) {
      doc.reminderNote = sanitizeText(update.reminderNote).slice(0, 300);
    }

    await doc.save();
    return doc;
  }

  /**
   * Retrieves all saved opportunities for a user.
   */
  async getSavedOpportunities(userId: string): Promise<ISavedOpportunity[]> {
    return SavedOpportunity.find({ userId }).sort({ savedAt: -1 });
  }

  /**
   * Updates application pipeline status for a saved opportunity.
   */
  async updateSavedStatus(
    userId: string,
    externalId: string,
    status: ApplicationStatus,
    notes?: string
  ): Promise<ISavedOpportunity> {
    const validStatuses: ApplicationStatus[] = ['saved', 'applied', 'interviewing', 'offer', 'rejected', 'withdrawn'];
    if (!validStatuses.includes(status)) {
      throw new AppError(`Invalid application status: ${status}`, 400);
    }

    const doc = await SavedOpportunity.findOne({ userId, externalId });
    if (!doc) throw new AppError('Saved opportunity not found.', 404, 'SAVED_OPPORTUNITY_NOT_FOUND');

    const cleanNotes = typeof notes === 'string' ? sanitizeText(notes) : undefined;
    if (doc.status !== status) {
      // Every transition is recorded so the application's history can be shown
      const now = new Date();
      doc.statusHistory.push({ status, changedAt: now, recordedAt: now, dateSource: 'recorded_at_change', note: cleanNotes || '' });
      if (status === 'applied' && !doc.appliedAt) doc.appliedAt = new Date();
      doc.status = status;
    }
    if (cleanNotes !== undefined) doc.notes = cleanNotes;

    await doc.save();
    return doc;
  }

  /**
   * Retrieves persistent application telemetry metrics.
   */
  async getSavedTelemetry(userId: string): Promise<{
    savedCount: number;
    appliedCount: number;
    interviewingCount: number;
    offerCount: number;
    rejectedCount: number;
    withdrawnCount: number;
    /** Follow-up reminders whose time has arrived. */
    remindersDue: number;
  }> {
    const docs = await SavedOpportunity.find({ userId });
    return {
      savedCount: docs.filter((d) => d.status === 'saved').length,
      appliedCount: docs.filter((d) => d.status === 'applied').length,
      interviewingCount: docs.filter((d) => d.status === 'interviewing').length,
      offerCount: docs.filter((d) => d.status === 'offer').length,
      rejectedCount: docs.filter((d) => d.status === 'rejected').length,
      withdrawnCount: docs.filter((d) => d.status === 'withdrawn').length,
      remindersDue: docs.filter((d) => d.reminderAt && d.reminderAt.getTime() <= Date.now()).length,
    };
  }
}

export default new OpportunityService();
