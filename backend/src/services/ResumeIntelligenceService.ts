import mongoose from 'mongoose';
import { UserSkill, type IEvidence, type IUserSkill } from '../models/UserSkill.js';
import { CareerRequirement } from '../models/CareerRequirement.js';
import type { ISkill } from '../models/Skill.js';
import { resolveTargetCareer } from '../utils/targetCareerResolver.js';
import { skillKeys } from '../utils/skillMatching.js';
import CareerScoringEngine from './CareerScoringEngine.js';
import AIClientService from './AIClientService.js';
import { AppError } from '../middlewares/errorHandler.js';

export type EvidenceVerificationStatus =
  | 'Directly Evidenced'
  | 'Contextually Supported'
  | 'Inferred'
  | 'User-Stated — Unverified'
  | 'Insufficient Evidence'
  | 'Conflicting Evidence';

export interface ReviewedSkillEvidence {
  id: string;
  name: string;
  category: string;
  evidenceScore: number;
  status: EvidenceVerificationStatus;
  statusReason: string;
  careerRelevant: boolean;
  requirementImportance: string | null;
  supportingExcerpts: string[];
  missingEvidence: string | null;
  recommendedNextStep: string;
  evidences: IEvidence[];
}

const WEAK_VERBS = [
  'worked on',
  'helped',
  'assisted',
  'handled',
  'was responsible for',
  'did',
  'made',
  'tried',
  'participated in',
  'used',
];

const STRONG_VERB_MAP: Record<string, string> = {
  'worked on': 'Engineered',
  'helped': 'Collaborated to build',
  'assisted': 'Contributed to',
  'handled': 'Managed and optimized',
  'was responsible for': 'Owned and delivered',
  'did': 'Executed',
  'made': 'Built',
  'tried': 'Evaluated and implemented',
  'participated in': 'Contributed to',
  'used': 'Applied',
};

function classifyStatus(evidences: IEvidence[], evidenceScore: number): {
  status: EvidenceVerificationStatus;
  statusReason: string;
  missingEvidence: string | null;
  recommendedNextStep: string;
} {
  if (!evidences || evidences.length === 0 || evidenceScore <= 0) {
    return {
      status: 'Insufficient Evidence',
      statusReason: 'No supporting resume text, project, experience, certification, or assessment record was found.',
      missingEvidence: 'Missing project, work experience, or assessment proof.',
      recommendedNextStep: 'Add a project or work experience bullet describing how you applied this skill.',
    };
  }

  const hasAssessment = evidences.some(e => e.verification === 'assessed' || e.sourceType === 'assessment');
  const hasApplied = evidences.some(
    e =>
      !e.duplicateOf &&
      ['resume_experience', 'resume_projects', 'portfolio_project', 'manual_experience', 'manual_projects'].includes(
        e.sourceType
      )
  );
  const hasContextual = evidences.some(e =>
    ['resume_education', 'resume_certifications', 'manual_education', 'manual_certifications'].includes(e.sourceType)
  );
  const hasOnlyStated = evidences.every(e =>
    ['resume_skills', 'manual_skills', 'self_attested'].includes(e.sourceType)
  );

  if (hasAssessment && hasApplied) {
    return {
      status: 'Directly Evidenced',
      statusReason: 'Backed by both practical work/project application and a passed SkillBridge skill check.',
      missingEvidence: null,
      recommendedNextStep: 'Maintain currency with measurable project outcomes.',
    };
  }

  if (hasApplied || hasAssessment) {
    return {
      status: 'Directly Evidenced',
      statusReason: hasAssessment
        ? 'Verified through a passed SkillBridge skill assessment.'
        : 'Supported by practical application in your work experience or project descriptions.',
      missingEvidence: hasAssessment ? null : 'Optional: take a SkillBridge skill check for assessment verification.',
      recommendedNextStep: hasAssessment
        ? 'Highlight measurable outcomes in your experience bullets.'
        : 'Include concrete outcomes in your bullet or pass a skill check to strengthen proof.',
    };
  }

  if (hasContextual) {
    return {
      status: 'Contextually Supported',
      statusReason: 'Supported by your academic coursework or certifications, without direct work/project implementation yet.',
      missingEvidence: 'No applied project or work-experience bullet demonstrates hands-on use yet.',
      recommendedNextStep: 'Build and document a project using this skill to upgrade it to Directly Evidenced.',
    };
  }

  if (hasOnlyStated) {
    return {
      status: 'User-Stated — Unverified',
      statusReason: 'Listed in your skills section or manual profile without project, work, certification, or assessment evidence.',
      missingEvidence: 'No project description, work experience, certificate, or assessment backs this claim.',
      recommendedNextStep: 'Add a concrete project or work bullet showing how you used this skill.',
    };
  }

  return {
    status: 'Insufficient Evidence',
    statusReason: 'Only partial evidence was detected for this skill.',
    missingEvidence: 'Needs clearer applied context.',
    recommendedNextStep: 'Add specific implementation details in a project or experience entry.',
  };
}

class ResumeIntelligenceService {
  /**
   * Performs structured, career-aware evidence verification across all of the user's skills
   * without discarding non-target skills from the general inventory.
   */
  public async reviewSkillEvidence(userId: string) {
    const uid = new mongoose.Types.ObjectId(userId);
    const [userSkills, target] = await Promise.all([
      UserSkill.find({ userId: uid }).populate('skillId').lean(),
      resolveTargetCareer(userId),
    ]);

    const requirements = target.careerId
      ? await CareerRequirement.find({ careerId: new mongoose.Types.ObjectId(target.careerId) }).lean()
      : [];

    const reqMap = new Map<string, { importance: string; skillName: string }>();
    for (const r of requirements) {
      for (const k of skillKeys(r.skillName)) {
        reqMap.set(k, { importance: r.importance, skillName: r.skillName });
      }
    }

    const reviewed: ReviewedSkillEvidence[] = [];
    for (const us of userSkills) {
      const skill = us.skillId as unknown as ISkill | null;
      if (!skill?.canonicalName) continue;
      const evidences = (us.evidences || []) as IEvidence[];
      const classification = classifyStatus(evidences, us.evidenceScore);

      const keys = [skill.canonicalName, ...(skill.aliases || [])].flatMap(skillKeys);
      const matchedReq = keys.map(k => reqMap.get(k)).find(Boolean);

      reviewed.push({
        id: String(us._id),
        name: skill.canonicalName,
        category: skill.category || 'General',
        evidenceScore: Math.round(us.evidenceScore || 0),
        status: classification.status,
        statusReason: classification.statusReason,
        careerRelevant: Boolean(matchedReq),
        requirementImportance: matchedReq?.importance || null,
        supportingExcerpts: evidences.map(e => e.description).filter(Boolean).slice(0, 5),
        missingEvidence: classification.missingEvidence,
        recommendedNextStep: classification.recommendedNextStep,
        evidences,
      });
    }

    // Also evaluate career missing/inferred gaps via CareerScoringEngine for strict consistency
    let missingRelevantSkills: string[] = [];
    let inferredRelevantSkills: string[] = [];
    if (requirements.length > 0) {
      const engineInput = userSkills as unknown as IUserSkill[];
      const scored = CareerScoringEngine.calculateScore(requirements as never, engineInput);
      missingRelevantSkills = scored.breakdown
        .filter(b => b.status === 'missing')
        .map(b => b.skillName);
      inferredRelevantSkills = scored.breakdown
        .filter(b => b.status === 'inferred')
        .map(b => b.skillName);
    }

    reviewed.sort((a, b) => Number(b.careerRelevant) - Number(a.careerRelevant) || b.evidenceScore - a.evidenceScore);

    return {
      targetCareer: target.title
        ? { id: target.careerId, title: target.title, domain: target.career?.domain || null }
        : null,
      skills: reviewed,
      careerSummary: {
        relevantCount: reviewed.filter(s => s.careerRelevant).length,
        directlyEvidencedRelevantCount: reviewed.filter(s => s.careerRelevant && s.status === 'Directly Evidenced').length,
        unverifiedRelevantCount: reviewed.filter(s => s.careerRelevant && s.status === 'User-Stated — Unverified').length,
        missingRelevantSkills,
        inferredRelevantSkills,
      },
    };
  }

  /**
   * Evaluates and rewrites a resume/project bullet using the STAR framework and target career context.
   * Never fabricates metrics, numbers, team sizes, or achievements not provided by the user.
   */
  public async optimizeBullet(userId: string, rawBullet: string, requestedRole?: string) {
    const bullet = rawBullet.trim();
    if (bullet.length < 8 || bullet.length > 600) {
      throw new AppError('Bullet point must be between 8 and 600 characters.', 400, 'VALIDATION_ERROR');
    }

    const target = await resolveTargetCareer(userId);
    const targetRole = (requestedRole || '').trim() || target.title || 'Software Engineer';

    const lower = bullet.toLowerCase();
    const weakVerbsFound = WEAK_VERBS.filter(v => new RegExp(`\\b${v.replace(/\s+/g, '\\s+')}\\b`, 'i').test(lower));
    const inputNumbers = bullet.match(/\b\d+(?:\.\d+)?[%x+]?\b/gi) || [];
    const hasMetrics = inputNumbers.length > 0;

    const hasSituationOrTask = /\b(for|to|during|across|within|in order to|aiming to)\b/i.test(bullet);
    const hasAction = weakVerbsFound.length === 0 && /^[A-Z]?[a-z]+(ed|t)\b/.test(bullet);
    const hasResult = /\b(reduc|improv|increas|acceler|enabl|deliver|achiev|ensur|reliab|accura|perform)\w*/i.test(lower) || hasMetrics;

    let score = 92;
    if (weakVerbsFound.length > 0) score -= 25;
    if (!hasMetrics) score -= 25;
    if (!hasResult) score -= 15;
    if (!hasSituationOrTask) score -= 10;
    score = Math.max(25, score);

    const suggestedMetricsToMeasure = hasMetrics
      ? []
      : targetRole.toLowerCase().includes('ai') || targetRole.toLowerCase().includes('data')
        ? ['model accuracy / F1 score', 'dataset size or row count', 'inference latency or runtime improvement']
        : targetRole.toLowerCase().includes('cloud') || targetRole.toLowerCase().includes('devops')
          ? ['deployment frequency or build duration', 'uptime / error-rate reduction', 'infrastructure cost or provisioning time saved']
          : ['response latency or throughput', 'active users or requests handled', 'defect/manual-effort reduction'];

    // Deterministic metric-free fallback rewrite (never invents numbers)
    let fallbackRewrite = bullet;
    for (const wv of weakVerbsFound) {
      const rx = new RegExp(`^${wv.replace(/\s+/g, '\\s+')}\\s+`, 'i');
      if (rx.test(fallbackRewrite)) {
        fallbackRewrite = fallbackRewrite.replace(rx, `${STRONG_VERB_MAP[wv] || 'Engineered'} `);
        break;
      }
    }
    if (fallbackRewrite === bullet && weakVerbsFound.length > 0) {
      const wv = weakVerbsFound[0];
      fallbackRewrite = fallbackRewrite.replace(
        new RegExp(`\\b${wv.replace(/\s+/g, '\\s+')}\\b`, 'i'),
        (STRONG_VERB_MAP[wv] || 'Engineered').toLowerCase()
      );
    }
    fallbackRewrite = fallbackRewrite.charAt(0).toUpperCase() + fallbackRewrite.slice(1).replace(/\.+$/, '');
    if (!hasResult) {
      fallbackRewrite += ` to improve system reliability and maintainability for ${targetRole} workflows.`;
    } else {
      fallbackRewrite += '.';
    }

    let improved = fallbackRewrite;
    let explanation =
      weakVerbsFound.length > 0
        ? `Replaced passive phrasing ("${weakVerbsFound.join('", "')}") with stronger ownership aligned to ${targetRole}, without adding unverified numbers.`
        : `Clarified action and outcome framing for ${targetRole} while preserving only your factual details.`;
    let aiPowered = false;

    const prompt = `You are a technical resume editor for a candidate targeting "${targetRole}".
Rewrite the single resume bullet below using the STAR framework (Situation, Task, Action, Result).

STRICT RULES:
1. Preserve ONLY facts present in the original bullet.
2. NEVER invent any numbers, percentages, user counts, latencies, team sizes, or results not stated by the user.
3. Replace weak verbs (e.g. "worked on", "helped", "used") with a strong technical action verb.
4. Keep the rewrite to 1 concise, impactful sentence.
5. Return ONLY valid JSON with keys: "improved" (string) and "explanation" (1-2 sentence string).

Original bullet: "${bullet}"`;

    try {
      const aiRes = await AIClientService.generateChat(prompt);
      const jsonMatch = aiRes.text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]) as { improved?: string; explanation?: string };
        const candidate = (parsed.improved || '').trim();
        if (candidate.length >= 12) {
          // Guardrail: reject AI output if it hallucinated numbers absent from the input
          const allowedNums = new Set(inputNumbers.map(n => n.toLowerCase()));
          const candidateNums = candidate.match(/\b\d+(?:\.\d+)?[%x+]?\b/gi) || [];
          const inventedNum = candidateNums.some(n => !allowedNums.has(n.toLowerCase()));
          if (!inventedNum) {
            improved = candidate;
            if (parsed.explanation?.trim()) explanation = parsed.explanation.trim();
            aiPowered = true;
          }
        }
      }
    } catch {
      // Honest deterministic STAR fallback used when Ollama/Qwen3 is unavailable
    }

    return {
      original: bullet,
      improved,
      explanation,
      targetRole,
      score,
      aiPowered,
      weakVerbsFound,
      hasMetrics,
      suggestedMetricsToMeasure,
      starBreakdown: {
        situation: hasSituationOrTask ? 'Present (context stated)' : 'Missing or implicit — clarify why/for whom this was built',
        task: hasSituationOrTask || bullet.length > 25 ? 'Present' : 'Clarify the engineering objective',
        action: hasAction ? 'Strong technical action verb' : 'Strengthen passive verb to show direct technical ownership',
        result: hasResult ? 'Outcome present' : 'Add a verified outcome or measurable impact',
      },
    };
  }
}

export default new ResumeIntelligenceService();
