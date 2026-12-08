import { Career } from '../models/Career.js';
import { CareerDomain } from '../models/CareerDomain.js';
import { CareerRequirement } from '../models/CareerRequirement.js';
import { CareerMatch } from '../models/CareerMatch.js';
import { CareerSimilarity } from '../models/CareerSimilarity.js';
import mongoose from 'mongoose';
import logger from '../config/logger.js';
import { CAREER_TAXONOMY } from '../seed/careerTaxonomy.js';
import {
  ALL_EXPANDED_CAREERS,
  EXPANDED_DOMAIN_CATALOGUE,
  normalizeCanonicalDomain,
} from '../seed/expandedDomainRoles.js';
import { AppError } from '../middlewares/errorHandler.js';

class CareerService {
  /**
   * Fetches top matched careers for a user along with similar careers.
   */
  public async getUserMatches(userId: string) {
    const matches = await CareerMatch.find({ userId: new mongoose.Types.ObjectId(userId) })
      .sort({ matchScore: -1, confidence: -1, _id: 1 })
      .populate('careerId', 'title category description source')
      .limit(10); // Top 10

    // Fetch related careers for the top 3 matches
    const enrichedMatches = await Promise.all(
      matches.map(async match => {
        const matchObj = match.toObject();
        const similarities = await CareerSimilarity.find({ sourceCareerId: match.careerId })
          .sort({ similarityScore: -1 })
          .populate('targetCareerId', 'title category')
          .limit(3);

        return {
          ...matchObj,
          // The client keys and compares matches by `id`; toObject() only carries `_id`.
          id: String(matchObj._id),
          relatedCareers: similarities.map(s => ({
            career: s.targetCareerId,
            score: s.similarityScore
          }))
        };
      })
    );

    return enrichedMatches;
  }

  /**
   * Ensures the curated career taxonomy (careers, requirements, similarities) exists.
   */
  public async seedInitialTaxonomy(): Promise<void> {
    try {
      // Allow per-user custom roles with the same title while keeping curated roles unique
      await Career.collection.dropIndex('title_1').catch(() => {});
      let createdCareers = 0;
      let createdRequirements = 0;
      const careerIdByTitle = new Map<string, mongoose.Types.ObjectId>();

      // Seed the 15 canonical CareerDomains
      for (const dom of EXPANDED_DOMAIN_CATALOGUE) {
        await CareerDomain.updateOne(
          { slug: dom.slug },
          {
            $set: {
              name: dom.name,
              description: dom.description,
              specializations: dom.specializations,
              isActive: true,
            },
          },
          { upsert: true }
        );
      }

      // Merge CAREER_TAXONOMY (preserving O*NET sources & similarities) with ALL_EXPANDED_CAREERS (152 roles)
      const expandedByTitle = new Map(ALL_EXPANDED_CAREERS.map(c => [c.title, c]));
      const mergedTaxonomy = [
        ...CAREER_TAXONOMY.map(entry => {
          const exp = expandedByTitle.get(entry.title);
          return {
            ...entry,
            domain: exp ? exp.domain : normalizeCanonicalDomain(entry.domain),
            experienceLevel: exp?.experienceLevel || entry.experienceLevel,
            specializations: exp?.specializations || entry.specializations,
            roadmapCategories: exp?.roadmapCategories || entry.roadmapCategories,
          };
        }),
        ...ALL_EXPANDED_CAREERS.filter(
          exp => !CAREER_TAXONOMY.some(base => base.title === exp.title)
        ),
      ];

      // Idempotent: only fills in what is missing, so it also repairs partially seeded databases
      for (const entry of mergedTaxonomy) {
        let career = await Career.findOne({ title: entry.title });
        const relatedPaths = entry.similar.map(s => s.title);
        if (!career) {
          career = await Career.create({
            title: entry.title,
            category: entry.category,
            domain: entry.domain,
            description: entry.description,
            experienceLevel: entry.experienceLevel || 'All Levels',
            specializations: entry.specializations || [],
            relatedPaths,
            roadmapCategories: entry.roadmapCategories || [],
            ...(entry.source ? { source: entry.source } : {})
          });
          createdCareers++;
        } else {
          // Backfill new taxonomy metadata & canonical domain without disturbing existing matches/scores
          const patch: Record<string, unknown> = {};
          if (career.domain !== entry.domain) patch.domain = entry.domain;
          if (!career.experienceLevel && entry.experienceLevel) patch.experienceLevel = entry.experienceLevel;
          if ((!career.specializations || career.specializations.length === 0) && entry.specializations?.length) {
            patch.specializations = entry.specializations;
          }
          if ((!career.relatedPaths || career.relatedPaths.length === 0) && relatedPaths.length) {
            patch.relatedPaths = relatedPaths;
          }
          if ((!career.roadmapCategories || career.roadmapCategories.length === 0) && entry.roadmapCategories?.length) {
            patch.roadmapCategories = entry.roadmapCategories;
          }
          if (Object.keys(patch).length > 0) {
            await Career.updateOne({ _id: career._id }, { $set: patch });
          }
        }
        careerIdByTitle.set(entry.title, career._id);

        const existingCount = await CareerRequirement.countDocuments({ careerId: career._id });
        if (existingCount === 0) {
          await CareerRequirement.insertMany(
            entry.requirements.map(r => ({
              careerId: career._id,
              skillName: r.skill,
              importance: r.importance,
              weight: r.weight
            }))
          );
          createdRequirements += entry.requirements.length;
        }
      }

      for (const entry of CAREER_TAXONOMY) {
        const sourceCareerId = careerIdByTitle.get(entry.title);
        for (const link of entry.similar) {
          const targetCareerId = careerIdByTitle.get(link.title);
          if (!sourceCareerId || !targetCareerId) continue;
          await CareerSimilarity.updateOne(
            { sourceCareerId, targetCareerId },
            { $setOnInsert: { similarityScore: link.score } },
            { upsert: true }
          );
        }
      }

      if (createdCareers > 0 || createdRequirements > 0) {
        logger.info(
          `Career taxonomy ensured: ${createdCareers} careers and ${createdRequirements} requirements added.`
        );
      }
    } catch (err: unknown) {
      const error = err as Error;
      logger.error(`Failed to seed Career Taxonomy: ${error.message}`);
    }
  }

  /**
   * Suggests a canonical career domain (from the 15 primary domains) for a custom role name.
   */
  public suggestDomainForRole(title: string): string {
    const t = title.toLowerCase();
    if (/(devops|sre|reliability|cloud|kubernetes|terraform|infrastructure|iac)/.test(t)) {
      return 'Cloud & DevOps';
    }
    if (/(ai\b|artificial intelligence|machine learning|mlops|deep learning|nlp|computer vision|llm|rag|generative)/.test(t)) {
      return 'Artificial Intelligence & Machine Learning';
    }
    if (/(data\b|analytics|bi\b|intelligence|warehouse|etl|decision scientist|database)/.test(t)) {
      return 'Data Science & Analytics';
    }
    if (/(security|cyber|penetration|soc\b|appsec|infosec|forensics|vulnerability)/.test(t)) {
      return 'Cybersecurity';
    }
    if (/(react|angular|vue|node\.js|full stack|web\b|frontend|ui engineer)/.test(t)) {
      return 'Web & Full Stack Development';
    }
    if (/(android|ios|swift|kotlin|flutter|mobile)/.test(t)) {
      return 'Mobile Development';
    }
    if (/(product manager|product owner|product analyst|product operations)/.test(t)) {
      return 'Product Management';
    }
    if (/(design|ux|ui\b|wireframe|prototype|figma)/.test(t)) {
      return 'UI/UX & Design';
    }
    if (/(consultant|consulting|business analyst|operations analyst|strategy analyst|enterprise architect)/.test(t)) {
      return 'Business & Consulting';
    }
    if (/(finance|financial|quant|fintech|trading|risk|investment|fraud|blockchain)/.test(t)) {
      return 'Finance & Fintech';
    }
    if (/(research|academic|scientist|r&d|computational)/.test(t)) {
      return 'Research & Academia';
    }
    if (/(marketing|seo|sem|campaign|growth analyst|content strategist)/.test(t)) {
      return 'Digital Marketing & Analytics';
    }
    if (/(embedded|iot|firmware|hardware|fpga|vlsi|robotics|rtos|electronics)/.test(t)) {
      return 'Electronics & Embedded Systems';
    }
    if (/(health|medical|clinical|ehr|informatics)/.test(t)) {
      return 'Healthcare Informatics';
    }
    return 'Software Engineering';
  }

  /**
   * Creates or resolves a custom career role scoped to the authenticated user,
   * preventing duplicates against both the curated catalogue and the user's own custom roles.
   */
  public async createCustomCareer(
    userId: string,
    input: { title: string; domain?: string; description?: string; experienceLevel?: string }
  ) {
    const cleanTitle = input.title.trim().replace(/\s+/g, ' ');
    if (cleanTitle.length < 2 || cleanTitle.length > 80) {
      throw new AppError('Role name must be between 2 and 80 characters.', 400, 'VALIDATION_ERROR');
    }

    const uid = new mongoose.Types.ObjectId(userId);
    const escaped = cleanTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const existing = await Career.findOne({
      title: new RegExp(`^${escaped}$`, 'i'),
      isActive: { $ne: false },
      $or: [{ createdBy: { $exists: false } }, { createdBy: null }, { createdBy: uid }]
    });

    if (existing) {
      return {
        career: existing,
        alreadyExists: true,
        suggestedDomain: existing.domain
      };
    }

    const domain = (input.domain || '').trim() || this.suggestDomainForRole(cleanTitle);
    const slug = cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

    // Seed starter requirements from the closest curated career in the same domain
    // so downstream readiness, gaps, and roadmap features work seamlessly for custom roles.
    const templateCareer = await Career.findOne({
      domain,
      createdBy: { $exists: false },
      isActive: { $ne: false }
    }).sort({ title: 1 });

    let career;
    try {
      career = await Career.create({
        title: cleanTitle,
        slug: `${slug}-${userId.slice(-6)}`,
        category: 'Custom Role',
        domain,
        description:
          (input.description || '').trim() ||
          `Custom target role in ${domain} tailored to your career goals.`,
        experienceLevel: input.experienceLevel || 'All Levels',
        specializations: [],
        relatedPaths: templateCareer ? [templateCareer.title] : [],
        roadmapCategories: [domain],
        createdBy: uid,
        isActive: true
      });
    } catch (err: unknown) {
      const mongoErr = err as { code?: number };
      if (mongoErr?.code === 11000) {
        throw new AppError(
          `A role named "${cleanTitle}" already exists in the catalogue.`,
          409,
          'DUPLICATE_ROLE'
        );
      }
      throw err;
    }

    if (templateCareer) {
      const templateReqs = await CareerRequirement.find({ careerId: templateCareer._id }).lean();
      if (templateReqs.length > 0) {
        await CareerRequirement.insertMany(
          templateReqs.map(r => ({
            careerId: career._id,
            skillName: r.skillName,
            importance: r.importance,
            weight: r.weight
          }))
        );
      }
    }

    return {
      career,
      alreadyExists: false,
      suggestedDomain: domain
    };
  }
}

export default new CareerService();
