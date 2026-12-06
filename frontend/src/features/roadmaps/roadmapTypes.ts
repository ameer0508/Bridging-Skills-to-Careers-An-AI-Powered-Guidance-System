/** Roadmap shapes shared by the roadmap page (LearningJourneyWorkspace). */
export type ItemStatus = 'not_started' | 'in_progress' | 'completed' | 'skipped';

/** A roadmap item as GET /roadmap/:careerId returns it (backend LearningRoadmap model). */
export interface JourneyItem {
  _id: string;
  title: string;
  description?: string;
  category?: string;
  priority?: string;
  prerequisites?: string[];
  careerRelevance?: string;
  expectedOutcome?: string;
  completionCriteria?: string;
  status: ItemStatus;
  targetSkill?: string;
  actionLink?: string;
}
export interface JourneyPhase {
  _id?: string;
  order: number;
  title: string;
  objective?: string;
  skillsGained?: string[];
  items: JourneyItem[];
}
/** Per-item figures from GET /roadmap/:careerId/schedule (RoadmapScheduler). */
export interface ScheduleItem {
  itemId: string;
  effort: { lowHours: number; highHours: number; basis: string };
  blockedBy: string[];
}

