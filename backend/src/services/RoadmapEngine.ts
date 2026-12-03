import mongoose from 'mongoose';
import { Recommendation } from '../models/Recommendation.js';
import {
  LearningRoadmap,
  IRoadmapPhase,
  IRoadmapItem,
  RoadmapItemStatus
} from '../models/LearningRoadmap.js';
import { RoadmapHistory, type IRoadmapChanges } from '../models/RoadmapHistory.js';
import { UserSkill } from '../models/UserSkill.js';
import DependencyResolver from './DependencyResolver.js';
import {
  finishedOnOtherRoadmaps,
  hoursFor,
  passedSkillChecks,
  phaseObjectiveFor,
  phaseTitleFor,
  supportingTasksFor,
  taskKey,
  taskTypeFor
} from './RoadmapTasks.js';
import logger from '../config/logger.js';
import { withUserLock } from '../utils/userLock.js';

export class RoadmapEngine {
  /** Percentage of roadmap items that are completed or skipped. */
  public static calculateProgress(phases: IRoadmapPhase[]): number {
    const items = phases.flatMap(phase => phase.items);
    if (items.length === 0) return 0;
    const done = items.filter(i => i.status === 'completed' || i.status === 'skipped').length;
    return Math.round((done / items.length) * 100);
  }

  /** A phase is completed when all its items are done, in progress once any item has moved. */
  public static derivePhaseStatus(items: IRoadmapItem[]): RoadmapItemStatus {
    if (items.length === 0) return 'not_started';
    if (items.every(i => i.status === 'completed' || i.status === 'skipped')) return 'completed';
    if (items.some(i => i.status !== 'not_started')) return 'in_progress';
    return 'not_started';
  }

  /**
   * Generates or regenerates an adaptive learning roadmap for a user targeting a specific career.
   */
  public generateRoadmap(userId: string, careerId: string): Promise<void> {
    return withUserLock(`roadmap:${userId}:${careerId}`, () => this.runGeneration(userId, careerId));
  }

  private async runGeneration(userId: string, careerId: string): Promise<void> {
    try {
      logger.info(`Generating roadmap for user ${userId} and career ${careerId}`);

      // 1. Fetch active (uncompleted) recommendations for this career
      // Sorted by priorityScore descending to ensure highest impact items are surfaced first
      const recommendations = await Recommendation.find({
        userId: new mongoose.Types.ObjectId(userId),
        careerId: new mongoose.Types.ObjectId(careerId),
        status: { $in: ['active', 'accepted', 'saved_for_later', 'completed'] },
        category: { $in: ['Learning Resources', 'Projects', 'Certifications'] }
      })
        .sort({ priorityScore: -1 })
        .lean();

      // 2. Fetch existing roadmap to preserve what the user has done
      const existingRoadmap = await LearningRoadmap.findOne({
        userId: new mongoose.Types.ObjectId(userId),
        careerId: new mongoose.Types.ObjectId(careerId)
      });

      if (recommendations.length === 0 && !existingRoadmap) {
        logger.info(`No recommendations to build a roadmap from for user ${userId}.`);
        return;
      }

      // Recommendations are regenerated with new ids, so items are recognised by title
      const previousItemsByTitle = new Map<string, IRoadmapItem>();
      const previousPhaseOrder = new Map<string, number>();
      if (existingRoadmap) {
        existingRoadmap.phases.forEach(phase => {
          phase.items.forEach(item => {
            previousItemsByTitle.set(item.title, item);
            previousPhaseOrder.set(item.title, phase.order);
          });
        });
      }

      // 3. Resolve Dependencies and create tiers
      const tiers = recommendations.length > 0 ? DependencyResolver.resolveTiers(recommendations) : [];

      // 4. Map tiers to phases. Each recommended task is tagged with its kind and hours, and is
      // followed by the task that turns it into evidence (a skill check after learning a skill
      // that has one, the resume after a project). Phases are named after what is in them.
      const uid = new mongoose.Types.ObjectId(userId);
      const cid = new mongoose.Types.ObjectId(careerId);
      const finishedElsewhere = await finishedOnOtherRoadmaps(uid, cid);
      const passedChecks = await passedSkillChecks(uid);
      const carriedOver: NonNullable<IRoadmapChanges['carriedOver']> = [];

      /** Status for a task: what the student did here first, then work finished elsewhere. */
      const withProgress = (item: IRoadmapItem): IRoadmapItem => {
        const previous = previousItemsByTitle.get(item.title);
        const result: IRoadmapItem = {
          ...item,
          // The same item keeps its id, so a link or an open page still points at it
          ...(previous?._id ? { _id: previous._id } : {}),
          status: previous?.status ?? 'not_started',
          startedAt: previous?.startedAt,
          completedAt: previous?.completedAt,
          carriedOver: previous?.carriedOver ?? null
        };
        // A skill check already passed is done, whichever roadmap it was taken from
        if (result.taskType === 'skill_check' && result.status !== 'completed' && result.status !== 'skipped') {
          const checkSkill = (item.title.match(/^Take the (.+) skill check$/) || [])[1];
          const passedAt = checkSkill ? passedChecks.get(checkSkill.toLowerCase()) : undefined;
          if (passedAt !== undefined) return { ...result, status: 'completed', completedAt: passedAt ?? new Date() };
        }
        // Finished on another career's roadmap: done here too, saying where it was done.
        // Skipping is the student's choice for this career and is left alone.
        if (result.status === 'not_started' || result.status === 'in_progress') {
          const elsewhere = finishedElsewhere.get(taskKey(item.title));
          if (elsewhere) {
            carriedOver.push({ title: item.title, fromCareerTitle: elsewhere.fromCareerTitle });
            return {
              ...result,
              status: 'completed',
              completedAt: elsewhere.completedAt ?? undefined,
              carriedOver: { ...elsewhere }
            };
          }
        }
        return result;
      };

      const phases: IRoadmapPhase[] = [];
      let phaseOrder = 1;

      for (let i = 0; i < tiers.length; i++) {
        const tier = tiers[i];
        if (!tier || tier.length === 0) continue;

        const phaseItems: IRoadmapItem[] = [];
        for (const rec of tier as Array<Record<string, unknown>>) {
          const category = rec.category as string;
          const base: IRoadmapItem = {
            recommendationId: rec._id as mongoose.Types.ObjectId,
            title: rec.title as string,
            description: rec.description as string,
            category,
            priority: rec.priority as string,
            estimatedDuration: rec.estimatedTime as string,
            difficulty: rec.difficulty as string,
            prerequisites: rec.dependencies as string[],
            careerRelevance: rec.reason as string,
            expectedOutcome: `Demonstrated capability in ${(rec.targetSkill as string) || 'this area'}`,
            completionCriteria: 'Complete associated resources or verify via new evidence',
            status: 'not_started',
            targetSkill: rec.targetSkill as string,
            actionLink: (rec.actionLink as string) || '',
            taskType: taskTypeFor(category)
          };
          const task = { ...base, ...hoursFor(base) };
          phaseItems.push(withProgress(task));
          for (const supporting of supportingTasksFor(task)) {
            if (!phaseItems.some(existing => existing.title === supporting.title)) phaseItems.push(withProgress(supporting));
          }
        }

        phases.push({
          title: phaseTitleFor(phaseItems),
          status: RoadmapEngine.derivePhaseStatus(phaseItems),
          order: phaseOrder++,
          objective: phaseObjectiveFor(phaseItems),
          skillsGained: Array.from(new Set(phaseItems.map(item => item.targetSkill).filter((s): s is string => !!s))),
          expectedReadinessImprovement: '',
          estimatedCompletionTime: `About ${Math.round(phaseItems.reduce((sum, item) => sum + (item.estimatedHours ?? 0), 0))} hours`,
          items: phaseItems
        });
      }

      // Work the user has started or finished stays on the roadmap even when the recommendation
      // behind it is gone, for example because new evidence closed that gap
      const currentTitles = new Set(phases.flatMap(phase => phase.items.map(item => item.title)));
      let preserved = 0;
      const removed: IRoadmapChanges['removed'] = [];
      const evidenced = new Set(
        (await UserSkill.find({ userId: new mongoose.Types.ObjectId(userId) }).populate('skillId'))
          .map(us => ((us.skillId as unknown as { canonicalName?: string } | null)?.canonicalName || '').toLowerCase())
          .filter(Boolean)
      );
      for (const [title, item] of previousItemsByTitle.entries()) {
        if (item.status !== 'not_started') preserved++;
        if (currentTitles.has(title)) continue;
        if (item.status === 'not_started') {
          const targetSkill = item.targetSkill || '';
          removed.push({ title, targetSkill, reason: targetSkill && evidenced.has(targetSkill.toLowerCase()) ? 'evidenced' : 'no_longer_recommended' });
          continue;
        }
        const kept = ((item as unknown as { toObject?: () => IRoadmapItem }).toObject?.() ?? { ...item }) as IRoadmapItem;
        let phase = phases.find(p => p.order === previousPhaseOrder.get(title)) || phases[phases.length - 1];
        if (!phase) {
          phase = { title: 'Completed earlier', order: 1, objective: 'Work you did before the roadmap was last updated.', skillsGained: [], items: [] };
          phases.push(phase);
        }
        phase.items.push(kept);
        phase.status = RoadmapEngine.derivePhaseStatus(phase.items);
      }
      const added = [...currentTitles].filter(title => !previousItemsByTitle.has(title));
      const changes: IRoadmapChanges = { added, removed, preserved, carriedOver };
      const describe = (): string => {
        const parts: string[] = [];
        if (added.length > 0) parts.push(`Added: ${added.join('; ')}.`);
        if (removed.length > 0) {
          parts.push(`No longer needed: ${removed.map(r => (r.reason === 'evidenced' ? `${r.title} (${r.targetSkill} is now on your profile)` : r.title)).join('; ')}.`);
        }
        if (parts.length === 0) parts.push('No items were added or removed.');
        if (preserved > 0) parts.push(`${preserved} item${preserved === 1 ? '' : 's'} you had started or finished ${preserved === 1 ? 'was' : 'were'} kept.`);
        if (carriedOver.length > 0) {
          parts.push(`Marked done because you finished ${carriedOver.length === 1 ? 'it' : 'them'} for another career: ${carriedOver.map(c => `${c.title} (${c.fromCareerTitle})`).join('; ')}.`);
        }
        return parts.join(' ');
      };

      // 5. Save Roadmap
      let finalRoadmapId: mongoose.Types.ObjectId;

      const progressPercentage = RoadmapEngine.calculateProgress(phases);

      if (existingRoadmap) {
        existingRoadmap.phases = phases;
        existingRoadmap.progressPercentage = progressPercentage;
        existingRoadmap.status = progressPercentage === 100 ? 'completed' : 'active';
        await existingRoadmap.save();
        finalRoadmapId = existingRoadmap._id;

        await RoadmapHistory.create({
          userId: new mongoose.Types.ObjectId(userId),
          careerId: new mongoose.Types.ObjectId(careerId),
          roadmapId: finalRoadmapId,
          action: 'regenerated',
          details: `Roadmap updated. ${describe()}`,
          changes
        });
      } else {
        const newRoadmap = await LearningRoadmap.create({
          userId: new mongoose.Types.ObjectId(userId),
          careerId: new mongoose.Types.ObjectId(careerId),
          phases,
          progressPercentage
        });
        finalRoadmapId = newRoadmap._id;

        await RoadmapHistory.create({
          userId: new mongoose.Types.ObjectId(userId),
          careerId: new mongoose.Types.ObjectId(careerId),
          roadmapId: finalRoadmapId,
          action: 'created',
          details:
            carriedOver.length > 0
              ? `Roadmap created. ${carriedOver.length} task${carriedOver.length === 1 ? '' : 's'} you finished for another career ${carriedOver.length === 1 ? 'is' : 'are'} already marked done: ${carriedOver.map(c => `${c.title} (${c.fromCareerTitle})`).join('; ')}.`
              : 'Roadmap created.',
          changes: { added: [...currentTitles], removed: [], preserved: 0, carriedOver }
        });
      }

      logger.info(`Roadmap generation complete for user ${userId}`);
    } catch (error: unknown) {
      const err = error as Error;
      logger.error(`Error generating roadmap for user ${userId}: ${err.message}`);
    }
  }
}

export default new RoadmapEngine();
