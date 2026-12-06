import mongoose from 'mongoose';
import { Career } from '../models/Career.js';
import { CareerRequirement } from '../models/CareerRequirement.js';
import { CareerMatch } from '../models/CareerMatch.js';
import { CareerReadiness } from '../models/CareerReadiness.js';
import { UserSkill } from '../models/UserSkill.js';
import { AppError } from '../middlewares/errorHandler.js';
import CareerScoringEngine, {
  IMPORTANCE_MULTIPLIER,
  MISSING_REQUIRED_PENALTY,
  PRESENCE_CREDIT,
  matchCredit
} from './CareerScoringEngine.js';
import ReadinessCalculator, { FRESHER_PROJECT_EXPERIENCE_CREDIT, READINESS_WEIGHTS, EDUCATION_DIMENSION_SPLIT } from './ReadinessCalculator.js';
import { EDUCATION_POINTS } from './EducationScorer.js';
import { loadReadinessProfile } from './ReadinessProfileLoader.js';
import { buildUserSkillIndex, findUserSkill, INFERENCE_DISCOUNT } from '../utils/skillMatching.js';
import { SCORING_VERSION } from '../utils/versions.js';

const r2 = (n: number) => Math.round(n * 100) / 100;
const pct = (n: number) => `${Math.round(n * 100)}%`;

/**
 * "Why this score?": the match and readiness scores for one career, worked out line by line with
 * the student's own numbers. Computed now with the same functions that produce the stored
 * scores, so every figure can be checked by hand against docs/SCORING.md.
 */
class ScoreReceiptService {
  public async getReceipt(userId: string, careerId: string) {
    if (!mongoose.Types.ObjectId.isValid(careerId)) throw new AppError('A valid career ID is required.', 400, 'VALIDATION_ERROR');
    const uid = new mongoose.Types.ObjectId(userId);
    const cid = new mongoose.Types.ObjectId(careerId);

    const [career, requirements, userSkills, profile, storedMatch, storedReadiness] = await Promise.all([
      Career.findById(cid).lean(),
      CareerRequirement.find({ careerId: cid }),
      UserSkill.find({ userId: uid }).populate('skillId'),
      loadReadinessProfile(userId),
      CareerMatch.findOne({ userId: uid, careerId: cid }).select('matchScore updatedAt').lean(),
      CareerReadiness.findOne({ userId: uid, careerId: cid }).select('overallScore updatedAt').lean()
    ]);
    if (!career) throw new AppError('Career not found.', 404, 'CAREER_NOT_FOUND');

    // === Match ==================================================================================
    const match = CareerScoringEngine.calculateScore(requirements, userSkills);
    const index = buildUserSkillIndex(userSkills);
    const matchLines = requirements.map(req => {
      const multiplier = IMPORTANCE_MULTIPLIER[req.importance] ?? 1;
      const possible = req.weight * multiplier;
      const found = findUserSkill(index, req.skillName);
      if (!found) {
        return {
          skillName: req.skillName,
          importance: req.importance,
          weight: req.weight,
          multiplier,
          pointsPossible: possible,
          status: 'missing' as const,
          evidenceScore: 0,
          credit: 0,
          pointsEarned: 0,
          working: `${req.weight} × ${multiplier} = ${possible} possible; not on your profile, so 0`
        };
      }
      const credit = matchCredit(found);
      const sourceEvidence = found.inferredFrom ? found.userSkill.evidenceScore : found.evidenceScore;
      const creditText = `${PRESENCE_CREDIT} + ${1 - PRESENCE_CREDIT} × ${r2(sourceEvidence / 100)}`;
      const row = match.breakdown.find(b => b.skillName === req.skillName);
      return {
        skillName: req.skillName,
        importance: req.importance,
        weight: req.weight,
        multiplier,
        pointsPossible: possible,
        status: row?.status ?? 'listed',
        evidenceScore: found.evidenceScore,
        inferredFrom: found.inferredFrom,
        credit: r2(credit),
        pointsEarned: r2(possible * credit),
        working: found.inferredFrom
          ? `${possible} × ${INFERENCE_DISCOUNT} × (${creditText}) = ${r2(possible * credit)}: inferred from ${found.inferredFrom} (evidence ${sourceEvidence})`
          : `${possible} × (${creditText}) = ${r2(possible * credit)}: evidence ${sourceEvidence}`
      };
    });
    const earned = matchLines.reduce((sum, l) => sum + l.pointsEarned, 0);
    const possibleTotal = matchLines.reduce((sum, l) => sum + l.pointsPossible, 0);
    const matchPenalty = match.requiredCount > 0 ? MISSING_REQUIRED_PENALTY * (match.missingRequiredCount / match.requiredCount) : 0;

    // === Readiness ==============================================================================
    const readiness = ReadinessCalculator.calculate(requirements, userSkills, { ...profile, careerDomain: career.domain });
    const w = readiness.working;
    const edu = w.education;
    const educationParts = [
      `degree ${edu.hasDegree ? EDUCATION_POINTS.degree : 0}`,
      `relevant branch ${edu.relevantBranch ? EDUCATION_POINTS.branch : 0}`,
      `grade ${EDUCATION_POINTS.grade} × ${r2(edu.gradeCredit)}`
    ];

    return {
      careerId: String(career._id),
      careerTitle: career.title,
      computedAt: new Date(),
      scoringVersion: SCORING_VERSION,
      // The stored scores were computed at the last recalculation; they equal the figures below
      // unless something changed since and the recalculation has not finished yet
      stored: {
        matchScore: storedMatch?.matchScore ?? null,
        readinessScore: storedReadiness?.overallScore ?? null
      },
      match: {
        score: match.totalScore,
        formula: 'match = 100 × points earned ÷ points possible × (1 − penalty)',
        lines: matchLines,
        pointsEarned: r2(earned),
        pointsPossible: possibleTotal,
        penalty: {
          rate: MISSING_REQUIRED_PENALTY,
          requiredMissing: match.missingRequiredCount,
          requiredTotal: match.requiredCount,
          value: r2(matchPenalty)
        },
        working: `100 × ${r2(earned)} ÷ ${possibleTotal} × (1 − ${r2(matchPenalty)}) = ${match.totalScore}`
      },
      readiness: {
        score: readiness.overallScore,
        tier: readiness.tier,
        formula: `readiness = (skills × ${READINESS_WEIGHTS.technical} + experience × ${READINESS_WEIGHTS.experience} + projects × ${READINESS_WEIGHTS.projects} + education × ${READINESS_WEIGHTS.education}) × (1 − penalty)`,
        dimensions: readiness.dimensions.map(d => ({
          name: d.name,
          score: d.score,
          weight: d.weight,
          contribution: r2(d.score * d.weight),
          detail: d.detail ?? null
        })),
        lines: w.lines.map(l => ({ ...l, credit: r2(l.credit) })),
        education: {
          source: profile.educationSource,
          degree: profile.education?.degree ?? null,
          branch: profile.education?.branch ?? null,
          grade: profile.education?.grade ?? null,
          hasDegree: edu.hasDegree,
          relevantBranch: edu.relevantBranch,
          gradeCredit: r2(edu.gradeCredit),
          record: edu.score,
          certifiedShare: r2(w.certifiedShare),
          working: `${EDUCATION_DIMENSION_SPLIT.education} × (${educationParts.join(' + ')}) + ${EDUCATION_DIMENSION_SPLIT.certifications} × ${pct(w.certifiedShare)} certified`
        },
        rules: {
          weights: READINESS_WEIGHTS,
          fresherProjectExperienceCredit: FRESHER_PROJECT_EXPERIENCE_CREDIT,
          experienceLevel: profile.experienceLevel ?? 'entry'
        },
        weightedSum: r2(w.weightedSum),
        penalty: {
          rate: MISSING_REQUIRED_PENALTY,
          requiredMissing: w.requiredMissing,
          requiredTotal: w.requiredTotal,
          value: r2(w.penalty)
        },
        working: `${r2(w.weightedSum)} × (1 − ${r2(w.penalty)}) = ${readiness.overallScore}`
      },
      note: 'Worked out from your stored evidence with the formulas in docs/SCORING.md. It describes your evidence; it does not predict hiring.'
    };
  }
}

export default new ScoreReceiptService();
