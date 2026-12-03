import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {
  PortfolioEntry,
  PortfolioShare,
  type GithubCheckStatus,
  type IGithubCheck,
  type IGithubLanguage,
  type IPortfolioEntry,
  type PortfolioVisibility
} from '../models/PortfolioEntry.js';
import LearningProject from '../models/LearningProject.js';
import { User } from '../models/User.js';
import { UserSkill, type IEvidence, type IUserSkill } from '../models/UserSkill.js';
import EvidenceCalculator, { EVIDENCE_POINTS } from './EvidenceCalculator.js';
import RecalculationService from './RecalculationService.js';
import { findOrCreateCanonicalSkill, recogniseSkill } from '../utils/canonicalSkill.js';
import { withUserLock } from '../utils/userLock.js';
import { creditedProjectKeys, linkIdentitiesIn, linkIdentity, projectKey, projectTitleOf } from '../utils/projectIdentity.js';
import { Resume } from '../models/Resume.js';
import { ParsedResume } from '../models/ParsedResume.js';
import { AppError } from '../middlewares/errorHandler.js';
import LearningActivityService from './LearningActivityService.js';
import { EventType } from '../models/ProgressEvent.js';
import GithubRepositoryProof, { describeShare, mapLanguagesToSkills, parseGithubRepoUrl } from './GithubRepositoryProof.js';
import logger from '../config/logger.js';

/**
 * The user's portfolio: finished work recorded as evidence of skills.
 *
 * An entry with a link counts like a project on a resume: the same points, on the same
 * diminishing scale, continuing after the resume's own projects. Both are the user's statement;
 * neither is checked. An entry without a link is kept and dated but earns no points.
 *
 * Portfolio evidence is rebuilt from the entries whenever they or the resume change, so the
 * entries are the single record of it.
 *
 * When the link is to a public GitHub repository, SkillBridge can read the repository's language
 * breakdown (GithubRepositoryProof). The main languages become `github_repository` evidence,
 * verification `source_checked`, built from the entry's stored githubProof like the rest.
 */
export const PORTFOLIO_LIMITS = { entries: 30, skillsPerEntry: 8 } as const;
export const PORTFOLIO_SOURCE = 'portfolio_project' as const;
export const GITHUB_SOURCE = 'github_repository' as const;

/** The result of checking an entry's GitHub link, as returned by POST /portfolio/:entryId/github-check. */
export interface GithubCheckResult {
  status: GithubCheckStatus;
  repo?: string;
  languages: IGithubLanguage[];
  skillsAdded: string[];
  checkedAt: string;
  message: string;
  fork?: boolean;
}

/** Statuses that say nothing about the repository itself; the previous reading stays in force. */
const PASSING_FAILURES = new Set<GithubCheckStatus>(['rate_limited', 'unavailable', 'disabled_by_policy']);

export interface PortfolioInput {
  title: string;
  description?: string;
  skills: string[];
  completedOn: string;
  evidenceUrl?: string | null;
  sourceProjectId?: string | null;
  visibility?: PortfolioVisibility;
}

const stepped = (steps: readonly number[], occurrence: number): number => steps[Math.min(occurrence, steps.length - 1)];
/** Evidence kinds rebuilt from the entries by syncEvidence. */
const isRebuiltHere = (sourceType: string): boolean => sourceType === PORTFOLIO_SOURCE || sourceType === GITHUB_SOURCE;
/** Projects already counted for a skill: resume projects, and portfolio or repository records that earned points. */
const creditedProjects = (evidences: IEvidence[]): number =>
  evidences.filter(e => e.sourceType === 'resume_projects' || (isRebuiltHere(e.sourceType) && (e.points || 0) > 0)).length;
const clean = (text: string): string => text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

/** An https address without embedded credentials, or null. Throws on anything else. */
function normaliseUrl(value: string | null | undefined): string | null {
  if (value === null || value === undefined || value.trim() === '') return null;
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new AppError('Invalid request: evidenceUrl is not a web address.', 400, 'VALIDATION_ERROR');
  }
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new AppError('Invalid request: evidenceUrl must be an https address without a user name or password in it.', 400, 'VALIDATION_ERROR');
  }
  return url.toString();
}

class PortfolioService {
  // ------------------------------------------------------------------------------------------
  // Entries
  // ------------------------------------------------------------------------------------------

  public async list(userId: string) {
    const uid = new mongoose.Types.ObjectId(userId);
    const [entries, userSkills] = await Promise.all([
      PortfolioEntry.find({ userId: uid }).sort({ completedOn: -1, _id: -1 }),
      UserSkill.find({ userId: uid }).populate('skillId')
    ]);
    return {
      entries: entries.map(entry => this.present(entry, userSkills)),
      limits: PORTFOLIO_LIMITS,
      note:
        'Portfolio entries are your own statement. SkillBridge does not check the work. An entry with a link counts like a project on a resume; an entry without one is kept but earns no points. For a link to a public GitHub repository, SkillBridge can read which languages the code is written in; that shows the repository is public, not who wrote it.'
    };
  }

  public create(userId: string, input: PortfolioInput) {
    return withUserLock(`portfolio:${userId}`, async () => {
      const uid = new mongoose.Types.ObjectId(userId);
      if ((await PortfolioEntry.countDocuments({ userId: uid })) >= PORTFOLIO_LIMITS.entries) {
        throw new AppError(`A portfolio holds at most ${PORTFOLIO_LIMITS.entries} entries.`, 409, 'PORTFOLIO_FULL');
      }
      const fields = await this.validated(userId, input);
      if (fields.sourceProjectId && (await PortfolioEntry.exists({ userId: uid, sourceProjectId: fields.sourceProjectId }))) {
        throw new AppError('That practice project is already in your portfolio.', 409, 'PROJECT_ALREADY_IN_PORTFOLIO');
      }
      const entry = await PortfolioEntry.create({ userId: uid, ...fields });
      await LearningActivityService.recordActivity(userId, EventType.PORTFOLIO_ENTRY_ADDED, { title: entry.title }, entry._id.toString());
      const recalculation = await this.syncAndRecalculate(userId, entry._id.toString());
      const githubCheckQueued = await this.queueGithubCheck(userId, entry);
      return { entry: this.present(entry, await UserSkill.find({ userId: uid }).populate('skillId')), recalculation, githubCheckQueued };
    });
  }

  public update(userId: string, entryId: string, input: PortfolioInput) {
    return withUserLock(`portfolio:${userId}`, async () => {
      const entry = await this.owned(userId, entryId);
      const fields = await this.validated(userId, input, entry);
      const repoBefore = parseGithubRepoUrl(entry.evidenceUrl)?.key ?? null;
      const repoAfter = parseGithubRepoUrl(fields.evidenceUrl)?.key ?? null;
      const linkChanged = repoBefore !== repoAfter || (!repoAfter && (entry.evidenceUrl ?? null) !== fields.evidenceUrl);
      entry.set(fields);
      // Evidence read from the old link no longer applies: it is removed by the sync below
      if (linkChanged) entry.set({ githubCheck: null, githubProof: null });
      await entry.save();
      const recalculation = await this.syncAndRecalculate(userId, entryId);
      const githubCheckQueued = linkChanged || !entry.githubCheck ? await this.queueGithubCheck(userId, entry) : false;
      return { entry: this.present(entry, await UserSkill.find({ userId: entry.userId }).populate('skillId')), recalculation, githubCheckQueued };
    });
  }

  public remove(userId: string, entryId: string) {
    return withUserLock(`portfolio:${userId}`, async () => {
      const entry = await this.owned(userId, entryId);
      await entry.deleteOne();
      return { recalculation: await this.syncAndRecalculate(userId, entryId) };
    });
  }

  private async owned(userId: string, entryId: string): Promise<IPortfolioEntry> {
    const notFound = new AppError('Portfolio entry not found.', 404, 'PORTFOLIO_ENTRY_NOT_FOUND');
    if (!mongoose.Types.ObjectId.isValid(entryId)) throw notFound;
    const entry = await PortfolioEntry.findOne({ _id: new mongoose.Types.ObjectId(entryId), userId: new mongoose.Types.ObjectId(userId) });
    if (!entry) throw notFound;
    return entry;
  }

  private async validated(userId: string, input: PortfolioInput, existing?: IPortfolioEntry) {
    const title = clean(input.title);
    if (title.length < 3) throw new AppError('Invalid request: title must be at least 3 characters.', 400, 'VALIDATION_ERROR');

    const skills: string[] = [];
    for (const raw of input.skills) {
      const name = await recogniseSkill(raw);
      if (!name) throw new AppError(`"${raw.trim().slice(0, 80)}" is not a skill SkillBridge recognises.`, 400, 'UNKNOWN_SKILL');
      if (!skills.includes(name)) skills.push(name);
    }

    const completedOn = new Date(`${input.completedOn}T00:00:00.000Z`);
    const today = new Date();
    if (Number.isNaN(completedOn.getTime()) || completedOn.getTime() > today.getTime() || completedOn.getUTCFullYear() < 1990) {
      throw new AppError('Invalid request: completedOn must be a date that is not in the future.', 400, 'VALIDATION_ERROR');
    }

    // Only a practice project the user has marked complete can be recorded as finished work
    let sourceProjectId: mongoose.Types.ObjectId | null = existing?.sourceProjectId ?? null;
    if (input.sourceProjectId !== undefined && (input.sourceProjectId || null) !== (existing?.sourceProjectId?.toString() ?? null)) {
      sourceProjectId = null;
      if (input.sourceProjectId) {
        const project = await LearningProject.findOne({ _id: new mongoose.Types.ObjectId(input.sourceProjectId), userId: new mongoose.Types.ObjectId(userId) });
        if (!project) throw new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND');
        if (project.status !== 'completed') {
          throw new AppError('Mark the practice project complete before adding it to your portfolio.', 409, 'PROJECT_NOT_COMPLETED');
        }
        sourceProjectId = project._id;
      }
    }

    return {
      title: title.slice(0, 120),
      description: clean(input.description || '').slice(0, 1000),
      skills,
      completedOn,
      evidenceUrl: normaliseUrl(input.evidenceUrl),
      sourceProjectId,
      visibility: input.visibility ?? existing?.visibility ?? 'private'
    };
  }

  private present(entry: IPortfolioEntry, userSkills: IUserSkill[]) {
    const id = entry._id.toString();
    return {
      id,
      title: entry.title,
      description: entry.description,
      completedOn: entry.completedOn.toISOString().slice(0, 10),
      evidenceUrl: entry.evidenceUrl ?? null,
      sourceProjectId: entry.sourceProjectId ? entry.sourceProjectId.toString() : null,
      visibility: entry.visibility,
      // How far the entry itself has been checked: not at all. A GitHub check reads only the
      // linked repository's languages; it is reported separately in githubCheck.
      verification: 'self_reported' as const,
      countsTowardsScores: Boolean(entry.evidenceUrl),
      githubCheck: entry.githubCheck ? this.presentCheck(entry.githubCheck) : null,
      // Skills credited from the linked repository's languages, which need not be the skills the entry names
      githubEvidence: userSkills.flatMap(userSkill => {
        const evidence = userSkill.evidences.find(e => e.sourceType === GITHUB_SOURCE && e.sourceId === id);
        const skill = (userSkill.skillId as unknown as { canonicalName?: string } | null)?.canonicalName;
        if (!evidence || !skill) return [];
        return [{
          skill,
          points: evidence.points ?? 0,
          description: evidence.description,
          countedElsewhere: evidence.duplicateOf ?? null,
          countedElsewhereBecause: evidence.duplicateReason ?? null
        }];
      }),
      skills: entry.skills.map(skill => {
        const userSkill = userSkills.find(us => (us.skillId as unknown as { canonicalName?: string } | null)?.canonicalName?.toLowerCase() === skill.toLowerCase());
        const evidence = userSkill?.evidences.find(e => e.sourceType === PORTFOLIO_SOURCE && e.sourceId === id);
        return {
          skill,
          points: evidence?.points ?? 0,
          // Set when the same project is already credited elsewhere, so this entry adds no points for the skill
          countedElsewhere: evidence?.duplicateOf ?? null,
          // Why it was recognised as the same project: the same title, or a link to the same repository or page
          countedElsewhereBecause: evidence?.duplicateReason ?? null,
          // Verified separately, by a skill check; never because of this entry
          verifiedBySkillCheck: Boolean(userSkill?.evidences.some(e => e.sourceType === 'assessment')),
          // The linked public repository's code is mainly in this language
          checkedOnGithub: Boolean(userSkill?.evidences.some(e => e.sourceType === GITHUB_SOURCE && e.sourceId === id))
        };
      })
    };
  }

  private presentCheck(check: IGithubCheck): GithubCheckResult {
    return {
      status: check.status,
      ...(check.repo ? { repo: check.repo } : {}),
      languages: (check.languages ?? []).map(l => ({ name: l.name, bytes: l.bytes, share: l.share })),
      skillsAdded: [...(check.skillsAdded ?? [])],
      checkedAt: new Date(check.checkedAt).toISOString(),
      message: check.message ?? '',
      ...(check.fork ? { fork: true } : {})
    };
  }

  // ------------------------------------------------------------------------------------------
  // Evidence
  // ------------------------------------------------------------------------------------------

  /**
   * Rebuilds portfolio evidence on the user's skills from their entries. Idempotent. Returns
   * true when any skill's evidence score changed.
   */
  public async syncEvidence(userId: string): Promise<boolean> {
    const uid = new mongoose.Types.ObjectId(userId);
    const entries = await PortfolioEntry.find({ userId: uid }).sort({ completedOn: 1, _id: 1 });
    const docs = await UserSkill.find({ userId: uid }).populate('skillId');
    const bySkill = new Map<string, IUserSkill>();
    const before = new Map<string, number>();
    const basePoints = new Map<string, number>();

    for (const doc of docs) {
      const name = (doc.skillId as unknown as { canonicalName?: string } | null)?.canonicalName;
      if (!name) continue;
      const previous = doc.evidences.filter(e => isRebuiltHere(e.sourceType));
      const others = doc.evidences.filter(e => !isRebuiltHere(e.sourceType));
      // Records made before points were stored per evidence fall back to the stored score
      const base = others.every(e => typeof e.points === 'number')
        ? others.reduce((sum, e) => sum + (e.points || 0), 0)
        : Math.max(0, doc.evidenceScore - previous.reduce((sum, e) => sum + (e.points || 0), 0));
      doc.evidences = others;
      bySkill.set(name.toLowerCase(), doc);
      before.set(doc._id.toString(), doc.evidenceScore);
      basePoints.set(doc._id.toString(), base);
    }

    // Links written in the active resume's projects, by project title: a portfolio entry that links
    // to the same repository or page is that resume project, whatever it is called
    const resumeProjectLinks = await this.resumeProjectLinks(uid);

    const now = new Date();
    const creditedLinks = new Map<string, Set<string>>();
    for (const entry of entries) {
      for (const skillName of entry.skills) {
        let doc = bySkill.get(skillName.toLowerCase());
        if (!doc) {
          // An entry without a link earns nothing, so it does not put a new skill on the profile
          if (!entry.evidenceUrl) continue;
          const skill = await findOrCreateCanonicalSkill(skillName);
          doc = new UserSkill({ userId: uid, skillId: skill._id, category: skill.category || 'General', evidenceScore: 0, evidences: [] });
          bySkill.set(skillName.toLowerCase(), doc);
          basePoints.set(doc._id.toString(), 0);
        }
        const projectsSoFar = creditedProjects(doc.evidences);
        // The same project already credited for this skill, from the resume or an earlier entry,
        // is not credited again. The entry is kept and dated; it simply earns nothing here.
        const titleKey = projectKey(entry.title);
        const urlKey = linkIdentity(entry.evidenceUrl);
        const docLinks = creditedLinks.get(doc._id.toString()) ?? new Set<string>();
        creditedLinks.set(doc._id.toString(), docLinks);
        const resumeEvidence = doc.evidences.filter(e => e.sourceType === 'resume_projects');
        const resumeKeys = creditedProjectKeys(resumeEvidence);
        const resumeLinks = new Set(resumeEvidence.flatMap(e => resumeProjectLinks.get(projectKey(projectTitleOf(e)) ?? '') ?? []));
        const portfolioKeys = creditedProjectKeys(doc.evidences.filter(e => e.sourceType === PORTFOLIO_SOURCE));
        let duplicateOf: IEvidence['duplicateOf'];
        let duplicateReason: IEvidence['duplicateReason'];
        if (entry.evidenceUrl) {
          if (titleKey && resumeKeys.has(titleKey)) [duplicateOf, duplicateReason] = ['resume_project', 'same_title'];
          else if (urlKey && resumeLinks.has(urlKey)) [duplicateOf, duplicateReason] = ['resume_project', 'same_link'];
          else if (titleKey && portfolioKeys.has(titleKey)) [duplicateOf, duplicateReason] = ['portfolio_entry', 'same_title'];
          else if (urlKey && docLinks.has(urlKey)) [duplicateOf, duplicateReason] = ['portfolio_entry', 'same_link'];
        }
        const why = duplicateReason === 'same_link' ? ' (it links to the same repository or page)' : '';
        const evidence: IEvidence = {
          sourceType: PORTFOLIO_SOURCE,
          sourceId: entry._id.toString(),
          description:
            `Portfolio project: ${entry.title}${entry.evidenceUrl ? '' : ' (no link given)'}. Your own record, not checked` +
            (duplicateOf === 'resume_project' ? `. The same project is on your resume${why}, so it is counted once` : duplicateOf === 'portfolio_entry' ? `. The same project is in another portfolio entry${why}, so it is counted once` : ''),
          weight: 0.6,
          points: entry.evidenceUrl && !duplicateOf ? stepped(EVIDENCE_POINTS.projects, projectsSoFar) : 0,
          observedAt: entry.completedOn,
          verification: 'self_attested',
          recordedAt: now,
          label: entry.title,
          ...(duplicateOf ? { duplicateOf, duplicateReason } : {})
        };
        // A duplicate stands for a project that is credited, so its link identifies that project too
        if (urlKey && ((evidence.points || 0) > 0 || duplicateOf)) docLinks.add(urlKey);
        doc.evidences.push(evidence);
      }

      // The languages read from the linked public GitHub repository, when it was checked
      const proof = entry.githubProof;
      const linked = parseGithubRepoUrl(entry.evidenceUrl);
      if (!proof || !linked || parseGithubRepoUrl(proof.url)?.key !== linked.key) continue;
      for (const mapped of mapLanguagesToSkills(proof.languages)) {
        let doc = bySkill.get(mapped.skill.toLowerCase());
        if (!doc) {
          const skill = await findOrCreateCanonicalSkill(mapped.skill);
          doc = new UserSkill({ userId: uid, skillId: skill._id, category: skill.category || 'General', evidenceScore: 0, evidences: [] });
          bySkill.set(mapped.skill.toLowerCase(), doc);
          basePoints.set(doc._id.toString(), 0);
        }
        const id = entry._id.toString();
        const docLinks = creditedLinks.get(doc._id.toString()) ?? new Set<string>();
        creditedLinks.set(doc._id.toString(), docLinks);
        // One project, one credit: the repository is this entry's project. When the entry already
        // credits the skill, or the project is credited elsewhere, the check confirms it but adds nothing.
        const own = doc.evidences.find(e => e.sourceType === PORTFOLIO_SOURCE && e.sourceId === id);
        let duplicateOf: IEvidence['duplicateOf'];
        let duplicateReason: IEvidence['duplicateReason'];
        let sameEntry = false;
        if (own && (own.points || 0) > 0) {
          sameEntry = true;
        } else if (own?.duplicateOf) {
          [duplicateOf, duplicateReason] = [own.duplicateOf, own.duplicateReason];
        } else {
          const titleKey = projectKey(entry.title);
          const urlKey = linkIdentity(entry.evidenceUrl);
          const resumeEvidence = doc.evidences.filter(e => e.sourceType === 'resume_projects');
          const resumeKeys = creditedProjectKeys(resumeEvidence);
          const resumeLinks = new Set(resumeEvidence.flatMap(e => resumeProjectLinks.get(projectKey(projectTitleOf(e)) ?? '') ?? []));
          const portfolioKeys = creditedProjectKeys(doc.evidences.filter(e => e.sourceType === PORTFOLIO_SOURCE));
          if (titleKey && resumeKeys.has(titleKey)) [duplicateOf, duplicateReason] = ['resume_project', 'same_title'];
          else if (urlKey && resumeLinks.has(urlKey)) [duplicateOf, duplicateReason] = ['resume_project', 'same_link'];
          else if (titleKey && portfolioKeys.has(titleKey)) [duplicateOf, duplicateReason] = ['portfolio_entry', 'same_title'];
          else if (urlKey && docLinks.has(urlKey)) [duplicateOf, duplicateReason] = ['portfolio_entry', 'same_link'];
        }
        const why = duplicateReason === 'same_link' ? ' (it links to the same repository or page)' : '';
        const credited = !sameEntry && !duplicateOf;
        const evidence: IEvidence = {
          sourceType: GITHUB_SOURCE,
          sourceId: id,
          description:
            `Public GitHub repository ${proof.repo}: ${describeShare(mapped)}` +
            (sameEntry
              ? '. Confirms this portfolio project, which is already counted, so it adds no points'
              : duplicateOf === 'resume_project'
                ? `. The same project is on your resume${why}, so it is counted once`
                : duplicateOf === 'portfolio_entry'
                  ? `. The same project is in another portfolio entry${why}, so it is counted once`
                  : ''),
          weight: 0.6,
          points: credited ? stepped(EVIDENCE_POINTS.projects, creditedProjects(doc.evidences)) : 0,
          observedAt: proof.pushedAt ?? null,
          verification: 'source_checked',
          recordedAt: proof.checkedAt,
          label: proof.repo,
          ...(duplicateOf ? { duplicateOf, duplicateReason } : sameEntry ? { duplicateOf: 'portfolio_entry' as const, duplicateReason: 'same_link' as const } : {})
        };
        const urlKey = linkIdentity(entry.evidenceUrl);
        if (urlKey) docLinks.add(urlKey);
        doc.evidences.push(evidence);
      }
    }

    let changed = false;
    for (const doc of bySkill.values()) {
      const id = doc._id.toString();
      if (doc.evidences.length === 0) {
        if (!doc.isNew) await doc.deleteOne();
        changed = true;
        continue;
      }
      const portfolioPoints = doc.evidences.filter(e => isRebuiltHere(e.sourceType)).reduce((sum, e) => sum + (e.points || 0), 0);
      doc.evidenceScore = Math.min(100, (basePoints.get(id) ?? 0) + portfolioPoints);
      doc.proficiency = EvidenceCalculator.estimateProficiency(doc.evidenceScore);
      if (doc.isNew || before.get(id) !== doc.evidenceScore) changed = true;
      await doc.save();
    }
    return changed;
  }

  /** Title key -> identities of the links written in that project of the active resume. */
  private async resumeProjectLinks(uid: mongoose.Types.ObjectId): Promise<Map<string, string[]>> {
    const active = await Resume.findOne({ userId: uid, isActive: true }).select('_id').lean();
    const parsed = active ? await ParsedResume.findOne({ resumeId: active._id }).select('projects').lean() : null;
    const links = new Map<string, string[]>();
    for (const project of parsed?.projects ?? []) {
      const key = projectKey(project.name?.value);
      if (!key) continue;
      const text = [project.name?.value, project.description?.value, ...(project.contributions ?? []).map(c => c?.value), ...(project.technologies ?? []).map(t => t?.value)].join(' ');
      const found = linkIdentitiesIn(text);
      if (found.length) links.set(key, [...(links.get(key) ?? []), ...found]);
    }
    return links;
  }

  private async syncAndRecalculate(userId: string, ref: string) {
    await this.syncEvidence(userId);
    const run = await RecalculationService.run(userId, 'skill_evidence_changed', ref);
    return { status: run.status, modulesRecomputed: run.modulesRecomputed };
  }

  // ------------------------------------------------------------------------------------------
  // GitHub repository check
  // ------------------------------------------------------------------------------------------

  private pendingChecks = new Set<Promise<unknown>>();

  /** Resolves once every queued background check has finished (used by tests). */
  public async githubChecksIdle(): Promise<void> {
    while (this.pendingChecks.size > 0) await Promise.allSettled([...this.pendingChecks]);
  }

  /**
   * Called inside the portfolio lock after an entry with a new link is saved. When GitHub may be
   * called, the check runs in the background so the response does not wait on the network; when
   * it may not, the outcome is known at once and recorded on the entry. Returns true when queued.
   */
  private async queueGithubCheck(userId: string, entry: IPortfolioEntry): Promise<boolean> {
    if (!parseGithubRepoUrl(entry.evidenceUrl)) return false;
    const policy = GithubRepositoryProof.policy();
    if (!policy.allowed) {
      entry.set({ githubCheck: { status: 'disabled_by_policy', repo: parseGithubRepoUrl(entry.evidenceUrl)?.slug ?? null, url: entry.evidenceUrl, languages: [], skillsAdded: [], message: policy.message, checkedAt: new Date() } });
      await entry.save();
      return false;
    }
    const entryId = entry._id.toString();
    const task = this.runGithubCheck(userId, entryId)
      .catch(err => logger.error(`Background GitHub check failed for portfolio entry ${entryId}: ${(err as Error).message}`))
      .finally(() => this.pendingChecks.delete(task));
    this.pendingChecks.add(task);
    return true;
  }

  /** POST /portfolio/:entryId/github-check: checks the entry's link now and returns the outcome. */
  public async checkGithub(userId: string, entryId: string) {
    await this.owned(userId, entryId);
    return this.runGithubCheck(userId, entryId);
  }

  /**
   * Reads the repository (outside the lock: it waits on the network), then records the outcome
   * on the entry, rebuilds the evidence and recalculates, inside the lock. An outcome for a link
   * the entry no longer has, or for a deleted entry, is returned but not recorded.
   */
  private async runGithubCheck(userId: string, entryId: string): Promise<GithubCheckResult & { recalculation?: { status: string; modulesRecomputed: string[] } }> {
    const before = await PortfolioEntry.findOne({ _id: new mongoose.Types.ObjectId(entryId), userId: new mongoose.Types.ObjectId(userId) });
    const url = before?.evidenceUrl ?? null;
    const ref = parseGithubRepoUrl(url);
    const reading = ref ? await GithubRepositoryProof.read(ref) : null;
    const checkedAt = new Date();

    return withUserLock(`portfolio:${userId}`, async () => {
      const entry = await PortfolioEntry.findOne({ _id: new mongoose.Types.ObjectId(entryId), userId: new mongoose.Types.ObjectId(userId) });
      const current = entry ? parseGithubRepoUrl(entry.evidenceUrl) : null;
      const stale = !entry || (entry.evidenceUrl ?? null) !== url;

      let check: IGithubCheck;
      let proof = entry?.githubProof ?? null;
      if (!ref || !reading) {
        check = { status: 'not_github', repo: null, url, languages: [], skillsAdded: [], message: url ? 'The link is not to a public GitHub repository (https://github.com/<owner>/<repo>).' : 'The entry has no link.', checkedAt };
        proof = null;
      } else if (reading.status !== 'ok') {
        check = { status: reading.status, repo: ref.slug, url, languages: [], skillsAdded: [], message: reading.message, checkedAt };
        if (!PASSING_FAILURES.has(reading.status)) proof = null;
        else if (proof) check.message += ' The result of the last successful check still counts.';
      } else {
        const mapped = mapLanguagesToSkills(reading.languages);
        const base = { repo: reading.fullName, url, languages: reading.languages, checkedAt };
        if (reading.fork) {
          check = { ...base, status: 'no_matching_skills', skillsAdded: [], fork: true, message: 'The repository is a fork, so most of its code was written elsewhere. It is not used as evidence.' };
          proof = null;
        } else if (mapped.length === 0) {
          check = { ...base, status: 'no_matching_skills', skillsAdded: [], message: 'None of the repository\'s main languages is a skill SkillBridge recognises.' };
          proof = null;
        } else {
          const skills = mapped.map(m => m.skill);
          check = { ...base, status: 'verified', skillsAdded: skills, message: `Read from GitHub: ${mapped.map(describeShare).join('; ')}. This shows the repository is public and what its code is written in, not who wrote it.` };
          proof = { url: url as string, repo: reading.fullName, languages: reading.languages, skills, pushedAt: reading.pushedAt, checkedAt };
        }
      }

      const result: GithubCheckResult = this.presentCheck(check);
      if (stale || !entry || (current?.key ?? null) !== (ref?.key ?? null)) return result;

      const hadProof = Boolean(entry.githubProof);
      entry.set({ githubCheck: check, githubProof: proof });
      await entry.save();
      // Evidence can only have changed when there was or now is a reading; a repeat with the same
      // inputs is recorded by the recalculation as a skipped duplicate
      if (!hadProof && !proof) return result;
      return { ...result, recalculation: await this.syncAndRecalculate(userId, entryId) };
    });
  }

  // ------------------------------------------------------------------------------------------
  // Sharing
  // ------------------------------------------------------------------------------------------

  public async shareSettings(userId: string) {
    const share = await PortfolioShare.findOne({ userId: new mongoose.Types.ObjectId(userId) });
    const sharedEntries = await PortfolioEntry.countDocuments({ userId: new mongoose.Types.ObjectId(userId), visibility: 'shared' });
    return { enabled: Boolean(share?.enabled), token: share?.enabled ? share.token : null, showName: Boolean(share?.showName), sharedEntries };
  }

  /** Switching sharing on always issues a new link, so an old link stops working for good. */
  public async updateShare(userId: string, change: { enabled?: boolean; showName?: boolean }) {
    const uid = new mongoose.Types.ObjectId(userId);
    const share = (await PortfolioShare.findOne({ userId: uid })) || new PortfolioShare({ userId: uid });
    if (change.showName !== undefined) share.showName = change.showName;
    if (change.enabled !== undefined && change.enabled !== share.enabled) {
      share.enabled = change.enabled;
      share.token = change.enabled ? crypto.randomBytes(24).toString('hex') : null;
    }
    await share.save();
    return this.shareSettings(userId);
  }

  /** What anyone with the link can see: shared entries only, and the owner's name only if allowed. */
  public async publicView(token: string) {
    const notFound = new AppError('This portfolio link is not active.', 404, 'PORTFOLIO_NOT_FOUND');
    if (!/^[0-9a-f]{48}$/.test(token)) throw notFound;
    const share = await PortfolioShare.findOne({ token, enabled: true });
    if (!share) throw notFound;
    const [entries, userSkills, user] = await Promise.all([
      PortfolioEntry.find({ userId: share.userId, visibility: 'shared' }).sort({ completedOn: -1, _id: -1 }),
      UserSkill.find({ userId: share.userId }).populate('skillId'),
      share.showName ? User.findById(share.userId).select('fullName name') : null
    ]);
    return {
      ownerName: user ? user.fullName || user.name || null : null,
      entries: entries.map(entry => {
        const shown = this.present(entry, userSkills);
        return {
          title: shown.title,
          description: shown.description,
          completedOn: shown.completedOn,
          evidenceUrl: shown.evidenceUrl,
          skills: shown.skills.map(s => ({ skill: s.skill, verifiedBySkillCheck: s.verifiedBySkillCheck })),
          // Only a successful reading is shown publicly: the repository and its languages, nothing scored
          ...(shown.githubCheck?.status === 'verified'
            ? { githubCheck: { repo: shown.githubCheck.repo ?? null, languages: shown.githubCheck.languages, checkedAt: shown.githubCheck.checkedAt } }
            : {})
        };
      }),
      note: 'Entries are the owner\'s own record. SkillBridge has not checked the linked work; where a public GitHub repository is shown as checked, SkillBridge read only which languages its code is in, not who wrote it. "Verified by skill check" means the owner passed a short SkillBridge quiz on that skill; it is not a professional certification.'
    };
  }
}

export default new PortfolioService();
