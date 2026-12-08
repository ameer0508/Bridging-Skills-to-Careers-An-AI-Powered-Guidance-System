import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import CareerScenarioService from '../services/CareerScenarioService.js';
import SkillFreshnessService from '../services/SkillFreshnessService.js';
import SkillAssessmentService from '../services/SkillAssessmentService.js';
import RecalculationService from '../services/RecalculationService.js';
import { Career } from '../models/Career.js';
import { AppError } from '../middlewares/errorHandler.js';
import { marketEvidenceForCareers } from '../services/CareerMarketEvidence.js';

const objectId = z.string().refine(value => mongoose.Types.ObjectId.isValid(value), { message: 'is not a valid id' });
const skillName = z.string().trim().min(1).max(80);
const skillList = z.array(skillName).min(1).max(10);
const label = z.string().trim().max(120).optional();

const changeSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('add_skill'), skill: skillName }).strict(),
  z.object({ type: z.literal('remove_skill'), skill: skillName }).strict(),
  z.object({ type: z.literal('pass_assessment'), skill: skillName }).strict(),
  z.object({ type: z.literal('add_project'), skills: skillList, name: label }).strict(),
  z.object({ type: z.literal('add_certification'), skills: skillList, name: label }).strict(),
  z.object({ type: z.literal('add_experience'), skills: skillList, name: label }).strict()
]);

const compareSchema = z.object({ careerIds: z.array(objectId).min(2).max(4) }).strict();
const whatIfSchema = z.object({ changes: z.array(changeSchema).min(1).max(10), careerIds: z.array(objectId).min(1).max(20).optional() }).strict();
const planSchema = z.object({ targetCareerId: objectId }).strict();
const revalidateSchema = z.object({ note: z.string().max(200).optional() }).strict();
const startAssessmentSchema = z.object({ skill: skillName }).strict();
const submitAssessmentSchema = z.object({ answers: z.array(z.number().int().min(0).max(3).nullable()).min(1).max(20) }).strict();

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body ?? {});
  if (!parsed.success) {
    const detail = parsed.error.issues.map(i => `${i.path.join('.') || 'request'} ${i.message}`).join('; ');
    throw new AppError(`Invalid request: ${detail}`, 400, 'VALIDATION_ERROR');
  }
  return parsed.data;
}

const userIdOf = (req: Request): string => {
  const userId = req.user?.userId;
  if (!userId) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  return userId;
};

type Handler = (req: Request, res: Response) => Promise<void>;
const handle = (fn: Handler) => (req: Request, res: Response, next: NextFunction): void => {
  fn(req, res).catch(next);
};

/** Career comparison, what-if analysis, counterfactuals, transition plans, skill freshness. */
class CareerLabController {
  /** Lists the 15 database-backed career domains with their roles (including user's custom roles). */
  listDomains = handle(async (req, res) => {
    const userId = userIdOf(req);
    const uid = new mongoose.Types.ObjectId(userId);
    const { CareerDomain } = await import('../models/CareerDomain.js');
    const [domains, careers] = await Promise.all([
      CareerDomain.find({ isActive: { $ne: false } }).sort({ name: 1 }).lean(),
      Career.find({
        isActive: { $ne: false },
        $or: [{ createdBy: { $exists: false } }, { createdBy: null }, { createdBy: uid }]
      })
        .sort({ title: 1 })
        .select('title category domain description experienceLevel createdBy')
        .lean(),
    ]);

    const rolesByDomain = new Map<string, Array<{
      id: string;
      title: string;
      category: string;
      domain: string;
      description: string;
      experienceLevel: string;
      isCustom: boolean;
    }>>();

    for (const c of careers) {
      const dom = c.domain || 'Software Engineering';
      if (!rolesByDomain.has(dom)) rolesByDomain.set(dom, []);
      rolesByDomain.get(dom)!.push({
        id: c._id.toString(),
        title: c.title,
        category: c.category,
        domain: dom,
        description: c.description,
        experienceLevel: c.experienceLevel || 'All Levels',
        isCustom: Boolean(c.createdBy),
      });
    }

    res.status(200).json({
      success: true,
      data: {
        domains: domains.map(d => ({
          id: d.slug,
          name: d.name,
          description: d.description,
          specializations: d.specializations || [],
          roles: rolesByDomain.get(d.name) || [],
        })),
      },
    });
  });

  /** Every career that can be compared or targeted (public curated + user's custom roles). */
  listCareers = handle(async (req, res) => {
    const userId = userIdOf(req);
    const uid = new mongoose.Types.ObjectId(userId);
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const domain = typeof req.query.domain === 'string' ? req.query.domain.trim() : '';

    const filter: Record<string, unknown> = {
      isActive: { $ne: false },
      $or: [{ createdBy: { $exists: false } }, { createdBy: null }, { createdBy: uid }]
    };
    if (domain && domain !== 'All') {
      filter.domain = domain;
    }
    if (q) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.title = new RegExp(escaped, 'i');
    }

    const careers = await Career.find(filter)
      .sort({ title: 1 })
      .select('title category domain description experienceLevel specializations relatedPaths roadmapCategories createdBy');

    res.status(200).json({
      success: true,
      data: {
        careers: careers.map(c => ({
          id: c._id.toString(),
          title: c.title,
          category: c.category,
          domain: c.domain,
          description: c.description,
          experienceLevel: c.experienceLevel || 'All Levels',
          specializations: c.specializations || [],
          relatedPaths: c.relatedPaths || [],
          roadmapCategories: c.roadmapCategories || [],
          isCustom: Boolean(c.createdBy)
        }))
      }
    });
  });

  /** Creates a custom career role scoped to the authenticated user (or returns an existing match). */
  createCustomCareer = handle(async (req, res) => {
    const userId = userIdOf(req);
    const body = parse(
      z.object({
        title: z.string().trim().min(2, 'Role name must be at least 2 characters.').max(80),
        domain: z.string().trim().max(80).optional(),
        description: z.string().trim().max(400).optional(),
        experienceLevel: z.string().trim().max(50).optional()
      }),
      req.body
    );

    const { default: CareerService } = await import('../services/CareerService.js');
    const result = await CareerService.createCustomCareer(userId, body);
    const c = result.career;

    res.status(result.alreadyExists ? 200 : 201).json({
      success: true,
      data: {
        alreadyExists: result.alreadyExists,
        suggestedDomain: result.suggestedDomain,
        career: {
          id: c._id.toString(),
          title: c.title,
          category: c.category,
          domain: c.domain,
          description: c.description,
          experienceLevel: c.experienceLevel || 'All Levels',
          specializations: c.specializations || [],
          relatedPaths: c.relatedPaths || [],
          roadmapCategories: c.roadmapCategories || [],
          isCustom: Boolean(c.createdBy)
        }
      }
    });
  });

  compare = handle(async (req, res) => {
    const { careerIds } = parse(compareSchema, req.body);
    if (new Set(careerIds).size !== careerIds.length) throw new AppError('Choose different careers to compare.', 400, 'VALIDATION_ERROR');
    res.status(200).json({ success: true, data: await CareerScenarioService.compare(userIdOf(req), careerIds) });
  });

  whatIf = handle(async (req, res) => {
    const { changes, careerIds } = parse(whatIfSchema, req.body);
    res.status(200).json({ success: true, data: await CareerScenarioService.whatIf(userIdOf(req), changes, careerIds) });
  });

  counterfactuals = handle(async (req, res) => {
    const careerId = parse(objectId, req.params.careerId);
    const raw = req.query.targetScore;
    const targetScore = raw === undefined ? undefined : Number(raw);
    if (targetScore !== undefined && (!Number.isFinite(targetScore) || targetScore < 0 || targetScore > 100)) {
      throw new AppError('targetScore must be a number from 0 to 100.', 400, 'VALIDATION_ERROR');
    }
    res.status(200).json({ success: true, data: await CareerScenarioService.counterfactuals(userIdOf(req), careerId, targetScore) });
  });

  /** What may be shown about the job market for one career: a sourced count, or why there is none. */
  marketEvidence = handle(async (req, res) => {
    userIdOf(req);
    const careerId = parse(objectId, req.params.careerId);
    const career = await Career.findById(careerId).select('title');
    if (!career) throw new AppError('Career not found.', 404, 'CAREER_NOT_FOUND');
    const evidence = await marketEvidenceForCareers([{ id: careerId, title: career.title }]);
    res.status(200).json({ success: true, data: evidence.get(careerId) });
  });

  createPlan = handle(async (req, res) => {
    const userId = userIdOf(req);
    const { targetCareerId } = parse(planSchema, req.body);
    await CareerScenarioService.buildTransitionPlan(userId, targetCareerId);
    const plans = await CareerScenarioService.listTransitionPlans(userId);
    res.status(201).json({ success: true, data: { plan: plans.find(p => p.targetCareerId === targetCareerId) } });
  });

  listPlans = handle(async (req, res) => {
    res.status(200).json({ success: true, data: { plans: await CareerScenarioService.listTransitionPlans(userIdOf(req)) } });
  });

  deletePlan = handle(async (req, res) => {
    await CareerScenarioService.deleteTransitionPlan(userIdOf(req), req.params.planId);
    res.status(200).json({ success: true, data: { deleted: true } });
  });

  freshness = handle(async (req, res) => {
    res.status(200).json({ success: true, data: await SkillFreshnessService.list(userIdOf(req)) });
  });

  revalidate = handle(async (req, res) => {
    const userId = userIdOf(req);
    const { note } = parse(revalidateSchema, req.body);
    const skill = await SkillFreshnessService.revalidate(userId, req.params.userSkillId, note);
    // A confirmation adds no points, so the service records that nothing needed recomputing
    const run = await RecalculationService.run(userId, 'skill_evidence_changed', req.params.userSkillId);
    res.status(200).json({ success: true, data: { skill, recalculation: { status: run.status, modulesRecomputed: run.modulesRecomputed } } });
  });

  assessments = handle(async (req, res) => {
    res.status(200).json({ success: true, data: await SkillAssessmentService.overview(userIdOf(req)) });
  });

  /** Role-specific skill verification breakdown grounded in the user's authoritative target career & domain. */
  verifySkillsContext = handle(async (req, res) => {
    const userId = userIdOf(req);
    const uid = new mongoose.Types.ObjectId(userId);
    const { resolveTargetCareer } = await import('../utils/targetCareerResolver.js');
    const { UserSkill } = await import('../models/UserSkill.js');
    const { default: AssessmentAttempt } = await import('../models/AssessmentAttempt.js');
    const { assessableSkill } = await import('../services/SkillAssessmentService.js');

    const resolved = await resolveTargetCareer(userId);
    if (!resolved.careerId) {
      res.status(200).json({
        success: true,
        data: {
          hasCareerContext: false,
          targetCareer: null,
          summary: { total: 0, verified: 0, userStated: 0, insufficient: 0, missing: 0 },
          skills: [],
        },
      });
      return;
    }

    const { CareerRequirement } = await import('../models/CareerRequirement.js');
    const [career, requirements, userSkills, passedAttempts] = await Promise.all([
      Career.findById(resolved.careerId).select('title domain category').lean(),
      CareerRequirement.find({ careerId: new mongoose.Types.ObjectId(resolved.careerId) }).sort({ weight: -1 }).lean(),
      UserSkill.find({ userId: uid }).populate('skillId', 'canonicalName category').lean(),
      AssessmentAttempt.find({ userId: uid, passed: true }).select('skillName').lean(),
    ]);

    const passedSet = new Set(passedAttempts.map(a => a.skillName.toLowerCase()));
    const userSkillMap = new Map<string, {
      evidenceScore: number;
      evidences: Array<{ sourceType?: string; referenceText?: string }>;
      category?: string;
    }>();
    for (const us of userSkills) {
      const pop = us.skillId as unknown as { canonicalName?: string; category?: string } | null;
      const name = pop?.canonicalName;
      if (!name) continue;
      userSkillMap.set(name.toLowerCase(), {
        evidenceScore: us.evidenceScore ?? 0,
        evidences: (us.evidences || []) as Array<{ sourceType?: string; referenceText?: string }>,
        category: pop?.category,
      });
    }

    type VerificationCategory = 'verified' | 'user_stated' | 'insufficient' | 'missing';
    const items = requirements.map(reqItem => {
      const key = reqItem.skillName.toLowerCase();
      const us = userSkillMap.get(key);
      const isAssessed = passedSet.has(key) || Boolean(us?.evidences.some(e => e.sourceType === 'assessment'));
      const hasApplied = Boolean(
        us?.evidences.some(e => ['projects', 'experience', 'portfolio', 'certification'].includes(e.sourceType || ''))
      );
      const hasStated = Boolean(us?.evidences.some(e => ['listed', 'manual'].includes(e.sourceType || '')));
      const score = us?.evidenceScore ?? 0;

      let verificationStatus: VerificationCategory = 'missing';
      let evidenceSummary = 'Not yet evidenced on your resume or portfolio.';
      if (isAssessed || (hasApplied && score >= 25)) {
        verificationStatus = 'verified';
        evidenceSummary = isAssessed
          ? 'Verified via SkillBridge skill check and supporting evidence.'
          : 'Directly evidenced in applied projects, work experience, or portfolio.';
      } else if (hasStated || hasApplied) {
        if (score >= 10 && !hasApplied) {
          verificationStatus = 'user_stated';
          evidenceSummary = 'Listed on your resume or profile without applied project or assessment proof.';
        } else {
          verificationStatus = 'insufficient';
          evidenceSummary = 'Limited or partial evidence; add a project, experience entry, or skill check.';
        }
      } else if (score > 0) {
        verificationStatus = 'insufficient';
        evidenceSummary = 'Mentioned weakly without strong supporting evidence.';
      }

      const quizSkill = assessableSkill(reqItem.skillName);
      const actions: Array<{ label: string; kind: 'assessment' | 'route'; target: string }> = [];
      if (quizSkill && !isAssessed) {
        actions.push({ label: 'Take Skill Check', kind: 'assessment', target: quizSkill });
      }
      if (verificationStatus !== 'verified') {
        actions.push({ label: 'Add Project Evidence', kind: 'route', target: '/portfolio' });
        actions.push({ label: 'Review Resume', kind: 'route', target: '/resume' });
      } else {
        actions.push({ label: 'Review Evidence', kind: 'route', target: '/resume' });
      }

      return {
        skill: reqItem.skillName,
        importance: reqItem.importance,
        category: us?.category || 'Core Competency',
        verificationStatus,
        evidenceScore: score,
        evidenceSummary,
        assessableSkill: quizSkill || null,
        actions,
      };
    });

    const summary = {
      total: items.length,
      verified: items.filter(i => i.verificationStatus === 'verified').length,
      userStated: items.filter(i => i.verificationStatus === 'user_stated').length,
      insufficient: items.filter(i => i.verificationStatus === 'insufficient').length,
      missing: items.filter(i => i.verificationStatus === 'missing').length,
    };

    res.status(200).json({
      success: true,
      data: {
        hasCareerContext: true,
        targetCareer: {
          id: resolved.careerId,
          title: career?.title || resolved.title,
          domain: career?.domain || '',
        },
        summary,
        skills: items,
      },
    });
  });

  startAssessment = handle(async (req, res) => {
    const userId = userIdOf(req);
    const { skill } = parse(startAssessmentSchema, req.body);
    const attempt = await SkillAssessmentService.start(userId, skill);
    res.status(attempt.resumed ? 200 : 201).json({ success: true, data: { attempt } });
  });

  submitAssessment = handle(async (req, res) => {
    const userId = userIdOf(req);
    const { answers } = parse(submitAssessmentSchema, req.body);
    res.status(200).json({ success: true, data: await SkillAssessmentService.submit(userId, req.params.attemptId, answers) });
  });

  /** What each event changed: the audit trail of recalculations. */
  intelligenceHistory = handle(async (req, res) => {
    const runs = await RecalculationService.history(userIdOf(req));
    res.status(200).json({
      success: true,
      data: {
        runs: runs.map(run => ({
          id: run._id.toString(),
          at: run.createdAt,
          trigger: run.trigger,
          status: run.status,
          modulesRecomputed: run.modulesRecomputed,
          modulesSkipped: run.modulesSkipped,
          before: run.before,
          after: run.after,
          scoringVersion: run.scoringVersion,
          taxonomyVersion: run.taxonomyVersion,
          durationMs: run.durationMs
        }))
      }
    });
  });
}

export default new CareerLabController();
