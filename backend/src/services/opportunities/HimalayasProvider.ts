import {
  CanonicalOpportunity,
  OpportunityProvider,
  OpportunityProviderHealth,
  OpportunitySearchQuery,
} from './OpportunityProvider.js';
import logger from '../../config/logger.js';
import { checkLiveCall, guardedFetch, redactSecrets } from '../../config/costPolicy.js';

export interface HimalayasJobRaw {
  title?: string;
  excerpt?: string;
  companyName?: string;
  companySlug?: string;
  companyLogo?: string;
  employmentType?: string;
  minSalary?: number | null;
  maxSalary?: number | null;
  salaryPeriod?: string | null;
  currency?: string | null;
  seniority?: string[];
  locationRestrictions?: string[];
  timezoneRestrictions?: number[];
  categories?: string[];
  parentCategories?: string[];
  description?: string;
  pubDate?: number | string | null;
  expiryDate?: number | string | null;
  applicationLink?: string;
  guid?: string;
}

export interface HimalayasSearchResponse {
  jobs?: HimalayasJobRaw[];
  totalCount?: number;
  offset?: number;
  limit?: number;
  nextCursor?: string | null;
}

const HIMALAYAS_SEARCH_URL = 'https://himalayas.app/jobs/api/search';
const HIMALAYAS_BROWSE_URL = 'https://himalayas.app/jobs/api';

function toIsoFromEpochOrString(val: number | string | null | undefined): string | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number' && Number.isFinite(val)) {
    const ms = val > 1e12 ? val : val * 1000;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  const d = new Date(String(val));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function safeHttpsUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const t = raw.trim();
  if (/^https?:\/\//i.test(t)) return t;
  return '';
}

function normalizeSalary(raw: HimalayasJobRaw): CanonicalOpportunity['salary'] {
  const min = typeof raw.minSalary === 'number' && raw.minSalary > 0 ? raw.minSalary : undefined;
  const max = typeof raw.maxSalary === 'number' && raw.maxSalary > 0 ? raw.maxSalary : undefined;
  if (min === undefined && max === undefined) return null;
  return {
    ...(min !== undefined ? { min } : {}),
    ...(max !== undefined ? { max } : {}),
    currency: raw.currency || 'USD',
    // Preserve stated salaryPeriod; never assume annual if hourly/monthly/etc.
    period: raw.salaryPeriod || 'unspecified',
  };
}

export class HimalayasProvider implements OpportunityProvider {
  public name = 'himalayas';
  public lastNextCursor: string | null = null;
  public lastTotalCount: number | null = null;
  public lastRetryAfterSec: number | null = null;

  private headers(): Record<string, string> {
    const h: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': 'SkillBridge-CareerGuidance/1.0',
    };
    const key = process.env.HIMALAYAS_API_KEY?.trim();
    if (key) {
      h['Authorization'] = `Bearer ${key}`;
    }
    return h;
  }

  public normalizeJob(raw: HimalayasJobRaw, nowMs = Date.now()): CanonicalOpportunity | null {
    const title = (raw.title || '').trim();
    const guid = (raw.guid || '').trim();
    const applicationLink = safeHttpsUrl(raw.applicationLink);
    if (!title || !guid || !applicationLink) return null;

    const expiryIso = toIsoFromEpochOrString(raw.expiryDate);
    if (expiryIso && new Date(expiryIso).getTime() <= nowMs) {
      // Remove expired or closed listings
      return null;
    }

    const plainDesc = stripHtml(raw.description || raw.excerpt || '');
    const skills: string[] = [];
    const locs = Array.isArray(raw.locationRestrictions) && raw.locationRestrictions.length > 0
      ? raw.locationRestrictions.join(', ')
      : 'Remote (Worldwide)';

    return {
      externalId: guid,
      provider: 'himalayas',
      title,
      company: (raw.companyName || 'Remote Company').trim(),
      description: plainDesc.slice(0, 2000),
      location: locs,
      remote: true,
      employmentType: (raw.employmentType || 'Full Time').trim(),
      salary: normalizeSalary(raw),
      postedAt: toIsoFromEpochOrString(raw.pubDate),
      applicationUrl: applicationLink,
      sourceUrl: guid.startsWith('http') ? guid : 'https://himalayas.app/jobs',
      skills,
      fetchedAt: new Date(nowMs).toISOString(),
      companyLogo: safeHttpsUrl(raw.companyLogo) || undefined,
      companySlug: raw.companySlug || undefined,
      seniority: Array.isArray(raw.seniority) ? raw.seniority : undefined,
      locationRestrictions: Array.isArray(raw.locationRestrictions) ? raw.locationRestrictions : [],
      timezoneRestrictions: Array.isArray(raw.timezoneRestrictions) ? raw.timezoneRestrictions : [],
      categories: Array.isArray(raw.categories) ? raw.categories : [],
      expiryDate: expiryIso,
    };
  }

  public async search(query: OpportunitySearchQuery): Promise<CanonicalOpportunity[]> {
    const hasSearchFilters = Boolean(
      query.keywords?.trim() ||
        query.country?.trim() ||
        query.worldwide !== undefined ||
        query.excludeWorldwide !== undefined ||
        query.seniority?.trim() ||
        query.employmentType?.trim() ||
        query.company?.trim() ||
        query.timezone?.trim() ||
        query.sort?.trim()
    );

    const url = new URL(hasSearchFilters || !query.cursor ? HIMALAYAS_SEARCH_URL : HIMALAYAS_BROWSE_URL);
    if (hasSearchFilters || !query.cursor) {
      if (query.keywords?.trim()) url.searchParams.set('q', query.keywords.trim());
      if (query.country?.trim()) url.searchParams.set('country', query.country.trim());
      if (query.worldwide !== undefined) url.searchParams.set('worldwide', String(query.worldwide));
      if (query.excludeWorldwide !== undefined) url.searchParams.set('exclude_worldwide', String(query.excludeWorldwide));
      if (query.seniority?.trim()) url.searchParams.set('seniority', query.seniority.trim());
      if (query.employmentType?.trim()) url.searchParams.set('employment_type', query.employmentType.trim());
      if (query.company?.trim()) url.searchParams.set('company', query.company.trim());
      if (query.timezone?.trim()) url.searchParams.set('timezone', query.timezone.trim());
      if (query.sort?.trim()) url.searchParams.set('sort', query.sort.trim());
      url.searchParams.set('page', String(Math.max(1, query.page || 1)));
    } else {
      url.searchParams.set('limit', String(Math.min(20, Math.max(1, query.limit || 20))));
      if (query.cursor) url.searchParams.set('cursor', query.cursor);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await guardedFetch('himalayas', url.toString(), {
        method: 'GET',
        headers: this.headers(),
        signal: controller.signal,
      });

      if (res.status === 429) {
        const retryAfter = Number(res.headers.get('retry-after')) || 60;
        this.lastRetryAfterSec = retryAfter;
        throw new Error(`Himalayas rate limit reached (429). Retry after ${retryAfter}s.`);
      }
      if (!res.ok) {
        throw new Error(`Himalayas API responded with HTTP ${res.status}`);
      }

      const payload = (await res.json()) as HimalayasSearchResponse;
      this.lastNextCursor = payload.nextCursor ?? null;
      this.lastTotalCount = typeof payload.totalCount === 'number' ? payload.totalCount : null;
      this.lastRetryAfterSec = null;

      const nowMs = Date.now();
      const seenGuids = new Set<string>();
      const out: CanonicalOpportunity[] = [];
      for (const raw of payload.jobs || []) {
        const norm = this.normalizeJob(raw, nowMs);
        if (!norm) continue;
        if (seenGuids.has(norm.externalId)) continue;
        seenGuids.add(norm.externalId);
        out.push(norm);
      }
      return out;
    } catch (err) {
      const safeMsg = redactSecrets(err instanceof Error ? err.message : String(err));
      logger.warn(`HimalayasProvider search error: ${safeMsg}`);
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  public async getById(externalId: string): Promise<CanonicalOpportunity | null> {
    if (!externalId) return null;
    const targetUrl = externalId.startsWith('http')
      ? externalId.replace('https://himalayas.app/companies/', 'https://himalayas.app/jobs/api?url=')
      : `${HIMALAYAS_BROWSE_URL}/${encodeURIComponent(externalId)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await guardedFetch('himalayas', targetUrl, { headers: this.headers(), signal: controller.signal });
      if (!res.ok) return null;
      const data = (await res.json()) as HimalayasJobRaw | { jobs?: HimalayasJobRaw[] };
      const raw = 'jobs' in data ? data.jobs?.[0] : (data as HimalayasJobRaw);
      return raw ? this.normalizeJob(raw) : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  public async healthCheck(): Promise<OpportunityProviderHealth> {
    const decision = checkLiveCall('himalayas');
    if (!decision.allowed) {
      return {
        status: 'DOWN',
        provider: 'himalayas',
        message: decision.message,
      };
    }
    const hasKey = Boolean(process.env.HIMALAYAS_API_KEY?.trim());
    return {
      status: 'UP',
      provider: 'himalayas',
      message: hasKey
        ? 'Himalayas Remote Jobs API (authenticated Bearer tier active; up to 20 jobs per page).'
        : 'Himalayas Remote Jobs API (public unauthenticated tier; up to 20 jobs per page).',
    };
  }
}

export default new HimalayasProvider();
