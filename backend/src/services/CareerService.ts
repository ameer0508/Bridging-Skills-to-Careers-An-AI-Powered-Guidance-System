import { Career } from '../models/Career.js';
import { CareerRequirement } from '../models/CareerRequirement.js';
import { CareerMatch } from '../models/CareerMatch.js';
import { CareerSimilarity } from '../models/CareerSimilarity.js';
import { User } from '../models/User.js';
import mongoose from 'mongoose';
import logger from '../config/logger.js';
import { CAREER_TAXONOMY } from '../seed/careerTaxonomy.js';

class CareerService {
  /**
   * Fetches top matched careers for a user along with similar careers.
   */
  public async getUserMatches(userId: string) {
    const uid = new mongoose.Types.ObjectId(userId);
    const matches = await CareerMatch.find({ userId: uid })
      .sort({ matchScore: -1, confidence: -1, _id: 1 })
      .populate('careerId', 'title category domain description source')
      .limit(10); // Top 10

    // The student's target career is always listed, even when it ranks below the top 10
    const user = await User.findById(uid).select('targetCareerId').lean();
    const targetId = user?.targetCareerId ? String(user.targetCareerId) : '';
    if (targetId && !matches.some(m => String((m.careerId as unknown as { _id?: unknown } | null)?._id ?? m.careerId) === targetId)) {
      const targetMatch = await CareerMatch.findOne({ userId: uid, careerId: user!.targetCareerId }).populate('careerId', 'title category domain description source');
      if (targetMatch) matches.push(targetMatch);
    }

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
   * Ensures the curated career taxonomy (careers, requirements, similarities) exists and that
   * stored requirements match the taxonomy seed.
   */
  public async seedInitialTaxonomy(): Promise<void> {
    try {
      let createdCareers = 0;
      let createdRequirements = 0;
      let updatedRequirements = 0;
      let removedRequirements = 0;
      const careerIdByTitle = new Map<string, mongoose.Types.ObjectId>();

      // Idempotent: running it twice changes nothing, and it also repairs partially seeded databases
      for (const entry of CAREER_TAXONOMY) {
        let career = await Career.findOne({ title: entry.title });
        if (!career) {
          career = await Career.create({
            title: entry.title,
            category: entry.category,
            domain: entry.domain,
            description: entry.description,
            ...(entry.source ? { source: entry.source } : {})
          });
          createdCareers++;
        } else if (
          career.category !== entry.category ||
          career.domain !== entry.domain ||
          career.description !== entry.description
        ) {
          await Career.updateOne(
            { _id: career._id },
            { $set: { category: entry.category, domain: entry.domain, description: entry.description } }
          );
        }
        careerIdByTitle.set(entry.title, career._id);

        // The taxonomy is the source of truth for its careers' requirements: new ones are added,
        // changed importance or weight is updated, and requirements dropped from it are removed.
        // Scores stored before the change are refreshed by the next recalculation.
        const existing = await CareerRequirement.find({ careerId: career._id });
        const existingByName = new Map(existing.map(r => [r.skillName.toLowerCase(), r]));
        const wanted = new Set(entry.requirements.map(r => r.skill.toLowerCase()));
        for (const r of entry.requirements) {
          const stored = existingByName.get(r.skill.toLowerCase());
          if (!stored) {
            await CareerRequirement.create({ careerId: career._id, skillName: r.skill, importance: r.importance, weight: r.weight });
            createdRequirements++;
          } else if (stored.importance !== r.importance || stored.weight !== r.weight || stored.skillName !== r.skill) {
            await CareerRequirement.updateOne(
              { _id: stored._id },
              { $set: { skillName: r.skill, importance: r.importance, weight: r.weight } }
            );
            updatedRequirements++;
          }
        }
        const dropped = existing.filter(r => !wanted.has(r.skillName.toLowerCase())).map(r => r._id);
        if (dropped.length) {
          await CareerRequirement.deleteMany({ _id: { $in: dropped } });
          removedRequirements += dropped.length;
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

      if (createdCareers > 0 || createdRequirements > 0 || updatedRequirements > 0 || removedRequirements > 0) {
        logger.info(
          `Career taxonomy ensured: ${createdCareers} careers and ${createdRequirements} requirements added, ` +
            `${updatedRequirements} updated, ${removedRequirements} removed.`
        );
      }
    } catch (err: unknown) {
      const error = err as Error;
      logger.error(`Failed to seed Career Taxonomy: ${error.message}`);
    }
  }
}

export default new CareerService();
