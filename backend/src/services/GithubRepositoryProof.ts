import { checkLiveCall, guardedFetch, ProviderBlockedError } from '../config/costPolicy.js';
import { lookupSkill } from '../utils/skillLexicon.js';
import logger from '../config/logger.js';
import type { GithubCheckStatus, IGithubLanguage } from '../models/PortfolioEntry.js';

/**
 * Reads the language breakdown of a public GitHub repository linked from a portfolio entry, and
 * maps the main languages to skills in the shared lexicon (docs/SCORING.md section 15).
 *
 * What a successful check shows: the repository exists, is public, and most of its code is in
 * the named languages. It does not show who wrote the code, how good it is, or that the user
 * took part; GitHub accounts are not linked to SkillBridge accounts.
 *
 * Calls go through the zero-cost policy (provider `github_rest_public`, unauthenticated, off
 * until SKILLBRIDGE_ENABLE_GITHUB_REST_PUBLIC=true). No token is ever sent. Results are cached
 * and SkillBridge keeps under its own request limit, as the provider registry requires.
 */

export const GITHUB_PROVIDER = 'github_rest_public';

export const GITHUB_PROOF_RULES = {
  /** A language below this share of the repository's code bytes is ignored (a stray script or config file). */
  minShare: 0.05,
  /** ...and so is one with fewer bytes than this, however large its share of a tiny repository. */
  minBytes: 1000,
  /** One deadline for both requests of a check. */
  timeoutMs: 5000,
  /** Answers are reused for this long (registry condition: cache responses). */
  cacheMs: 15 * 60 * 1000,
  /** Self-imposed request limits from ai/app/cost_policy/provider_registry.json. */
  perMinute: 5,
  perDay: 1000
} as const;

/**
 * GitHub language names that are never read as a skill, whatever the lexicon says. A notebook can
 * hold Python, R or Julia, so "Jupyter Notebook" says nothing about which language was used.
 */
const NEVER_A_SKILL = new Set(['jupyter notebook']);

/** First path parts of github.com pages that are not repositories. */
const RESERVED_OWNERS = new Set([
  'about', 'apps', 'collections', 'contact', 'customer-stories', 'enterprise', 'explore', 'features', 'gist', 'issues',
  'login', 'marketplace', 'new', 'notifications', 'orgs', 'organizations', 'pricing', 'pulls', 'search', 'settings',
  'site', 'sponsors', 'topics', 'trending', 'users'
]);
const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;
const REPO = /^[A-Za-z0-9._-]{1,100}$/;

export interface GithubRepoRef {
  owner: string;
  repo: string;
  /** "owner/repo" as written in the link. */
  slug: string;
  /** Lower-cased slug, for comparing two links (GitHub names are case-insensitive). */
  key: string;
}

/**
 * The repository a link points to, or null when it is not a link to a public GitHub repository.
 * Accepted: https://github.com/<owner>/<repo>, optionally with ".git", a trailing slash, a
 * /tree/... or /blob/... view, a query string or a fragment. Anything else (other hosts, http,
 * profiles, gists, issues, pull requests, user names or passwords in the link) is rejected.
 */
export function parseGithubRepoUrl(value: string | null | undefined): GithubRepoRef | null {
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== 'https:' || (host !== 'github.com' && host !== 'www.github.com') || url.port || url.username || url.password) return null;
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts.length < 2) return null;
  const owner = parts[0];
  let repo = parts[1];
  const rest = parts.slice(2);
  if (repo.toLowerCase().endsWith('.git')) {
    if (rest.length > 0) return null;
    repo = repo.slice(0, -4);
  }
  if (!OWNER.test(owner) || RESERVED_OWNERS.has(owner.toLowerCase())) return null;
  if (!REPO.test(repo) || repo === '.' || repo === '..') return null;
  if (rest.length > 0 && !((rest[0] === 'tree' || rest[0] === 'blob') && rest.length >= 2)) return null;
  const slug = `${owner}/${repo}`;
  return { owner, repo, slug, key: slug.toLowerCase() };
}

export interface MappedSkill {
  skill: string;
  /** The GitHub language(s) the skill was read from, largest first. */
  languages: string[];
  /** Combined share of those languages, 0-1. */
  share: number;
}

/** Shares of the repository's code by language, largest first. Invalid values are dropped. */
export function languageShares(raw: Record<string, unknown>): IGithubLanguage[] {
  const valid = Object.entries(raw || {}).filter(
    (entry): entry is [string, number] => typeof entry[1] === 'number' && Number.isFinite(entry[1]) && entry[1] > 0
  );
  const total = valid.reduce((sum, [, bytes]) => sum + bytes, 0);
  if (total === 0) return [];
  return valid
    .map(([name, bytes]) => ({ name, bytes, share: Math.round((bytes / total) * 10000) / 10000 }))
    .sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name));
}

/**
 * The lexicon skills a repository's main languages correspond to. A language counts when it has
 * at least minShare of the code and minBytes bytes, and its GitHub name is a lexicon skill name or
 * alias (exact casing for skills whose names are ordinary words, such as Go or R). Nothing is
 * guessed: "Shell", "Dockerfile" or "HCL" map to nothing because the lexicon has no such alias.
 */
export function mapLanguagesToSkills(languages: IGithubLanguage[]): MappedSkill[] {
  const bySkill = new Map<string, MappedSkill>();
  for (const language of languages) {
    if (language.share < GITHUB_PROOF_RULES.minShare || language.bytes < GITHUB_PROOF_RULES.minBytes) continue;
    if (NEVER_A_SKILL.has(language.name.toLowerCase())) continue;
    const skill = lookupSkill(language.name);
    if (!skill) continue;
    // The same casing rules as the text matcher: names that are ordinary words match exactly
    const lower = language.name.toLowerCase();
    const named =
      (skill.caseSensitive ? skill.name === language.name : skill.name.toLowerCase() === lower) ||
      skill.aliases.some(alias => alias.toLowerCase() === lower) ||
      skill.exactAliases.includes(language.name);
    if (!named) continue;
    const existing = bySkill.get(skill.name);
    if (existing) {
      existing.languages.push(language.name);
      existing.share = Math.round((existing.share + language.share) * 10000) / 10000;
    } else {
      bySkill.set(skill.name, { skill: skill.name, languages: [language.name], share: language.share });
    }
  }
  return [...bySkill.values()].sort((a, b) => b.share - a.share || a.skill.localeCompare(b.skill));
}

/** "62% of code is TypeScript", for evidence descriptions. */
export function describeShare(mapped: MappedSkill): string {
  const percent = Math.max(1, Math.round(mapped.share * 100));
  return `${percent}% of code is ${mapped.languages.join(' and ')}`;
}

export type RepositoryReading =
  | { status: 'ok'; fullName: string; fork: boolean; pushedAt: Date | null; languages: IGithubLanguage[] }
  | { status: Exclude<GithubCheckStatus, 'verified' | 'no_matching_skills' | 'not_github'>; message: string };

type FetchLike = typeof fetch;

const API = 'https://api.github.com';

class GithubRepositoryProof {
  private fetchStub: FetchLike | null = null;
  private cache = new Map<string, { at: number; reading: RepositoryReading }>();
  private requestTimes: number[] = [];

  /** Tests replace the network with a stub; without one, nothing is fetched while tests run. */
  setFetchForTests(stub: FetchLike | null): void {
    this.fetchStub = stub;
    this.resetForTests();
  }

  resetForTests(): void {
    this.cache.clear();
    this.requestTimes = [];
  }

  /** Whether a check may reach GitHub now; the reason when it may not. */
  policy(): { allowed: boolean; message: string } {
    if (process.env.NODE_ENV === 'test' && !this.fetchStub) {
      return { allowed: false, message: 'Live calls to GitHub are off while tests run.' };
    }
    const decision = checkLiveCall(GITHUB_PROVIDER);
    return decision.allowed
      ? { allowed: true, message: decision.message }
      : { allowed: false, message: `Checking GitHub repositories is switched off by the zero-cost policy (${decision.reason}).` };
  }

  /** The repository's metadata and language bytes, or an honest reason why they could not be read. */
  async read(ref: GithubRepoRef): Promise<RepositoryReading> {
    const policy = this.policy();
    if (!policy.allowed) return { status: 'disabled_by_policy', message: policy.message };

    const now = Date.now();
    const cached = this.cache.get(ref.key);
    if (cached && now - cached.at < GITHUB_PROOF_RULES.cacheMs) return cached.reading;

    this.requestTimes = this.requestTimes.filter(t => now - t < 24 * 60 * 60 * 1000);
    const lastMinute = this.requestTimes.filter(t => now - t < 60 * 1000).length;
    // A check makes two requests; both must fit inside the limits
    if (lastMinute + 2 > GITHUB_PROOF_RULES.perMinute || this.requestTimes.length + 2 > GITHUB_PROOF_RULES.perDay) {
      return { status: 'rate_limited', message: 'SkillBridge has reached its own limit on requests to GitHub. Try again in a minute.' };
    }

    const signal = AbortSignal.timeout(GITHUB_PROOF_RULES.timeoutMs);
    const get = async (path: string): Promise<Response> => {
      this.requestTimes.push(Date.now());
      return guardedFetch(
        GITHUB_PROVIDER,
        `${API}${path}`,
        // Unauthenticated on purpose: no Authorization header, ever
        { method: 'GET', headers: { 'User-Agent': 'SkillBridge', Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, signal, redirect: 'follow' },
        process.env,
        this.fetchStub ?? fetch
      );
    };
    const base = `/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}`;

    let reading: RepositoryReading;
    try {
      const repoRes = await get(base);
      const repoFailure = await this.failureOf(repoRes);
      if (repoFailure) {
        reading = repoFailure;
      } else {
        const meta = (await repoRes.json()) as { full_name?: unknown; fork?: unknown; pushed_at?: unknown; private?: unknown };
        const langRes = await get(`${base}/languages`);
        const langFailure = await this.failureOf(langRes);
        if (langFailure) {
          reading = langFailure;
        } else {
          const raw = (await langRes.json()) as unknown;
          if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
            reading = { status: 'unavailable', message: 'GitHub sent an answer SkillBridge could not read.' };
          } else if (meta.private === true) {
            reading = { status: 'not_found_or_private', message: 'The repository is private.' };
          } else {
            const pushed = typeof meta.pushed_at === 'string' ? new Date(meta.pushed_at) : null;
            reading = {
              status: 'ok',
              fullName: typeof meta.full_name === 'string' && /^[^/\s]+\/[^/\s]+$/.test(meta.full_name) ? meta.full_name : ref.slug,
              fork: meta.fork === true,
              pushedAt: pushed && !Number.isNaN(pushed.getTime()) ? pushed : null,
              languages: languageShares(raw as Record<string, unknown>)
            };
          }
        }
      }
    } catch (err) {
      if (err instanceof ProviderBlockedError) return { status: 'disabled_by_policy', message: err.decision.message };
      const name = (err as Error)?.name;
      const timedOut = name === 'TimeoutError' || name === 'AbortError';
      logger.warn(`GitHub check for ${ref.slug} failed: ${timedOut ? 'timed out' : (err as Error)?.message}`);
      return {
        status: 'unavailable',
        message: timedOut ? `GitHub did not answer within ${GITHUB_PROOF_RULES.timeoutMs / 1000} seconds.` : 'GitHub could not be reached.'
      };
    }

    // Lasting answers are cached; passing failures are not, so a retry can succeed
    if (reading.status === 'ok' || reading.status === 'not_found_or_private') this.cache.set(ref.key, { at: now, reading });
    return reading;
  }

  private async failureOf(res: Response): Promise<Exclude<RepositoryReading, { status: 'ok' }> | null> {
    if (res.ok) return null;
    if (res.status === 404 || res.status === 410 || res.status === 451) {
      return { status: 'not_found_or_private', message: 'GitHub reports no public repository at that address. It may be private, renamed or deleted.' };
    }
    if (res.status === 429) return { status: 'rate_limited', message: 'GitHub is limiting requests from SkillBridge. Try again later.' };
    if (res.status === 403) {
      const body = await res.text().catch(() => '');
      const limited = res.headers.get('x-ratelimit-remaining') === '0' || res.headers.has('retry-after') || /rate limit/i.test(body);
      return limited
        ? { status: 'rate_limited', message: 'GitHub is limiting requests from SkillBridge. Try again later.' }
        : { status: 'not_found_or_private', message: 'GitHub refused access to the repository.' };
    }
    return { status: 'unavailable', message: `GitHub answered with an error (HTTP ${res.status}).` };
  }
}

export default new GithubRepositoryProof();
