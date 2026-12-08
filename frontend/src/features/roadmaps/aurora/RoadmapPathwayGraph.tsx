import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Compass,
  ExternalLink,
  Flag,
  Layers,
  Lock,
  Play,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ItemStatus, JourneyPhase, ScheduleItem } from './RoadmapJourney';
import { phaseName } from './phaseName';
import { auroraButtonClass } from '../../../design/aurora/buttonStyles';
import { cardClass } from '../../../design/aurora/ui';
import { quietButton } from '../../../design/aurora/labStyles';

export interface RoadmapPathwayGraphProps {
  careerTitle: string;
  progressPercentage: number | null;
  phases: JourneyPhase[];
  schedule: Map<string, ScheduleItem>;
  verifiedSkills?: Set<string>;
  focusSkill?: string | null;
  busyItem: string | null;
  onStatus: (itemId: string, status: ItemStatus) => void;
}

const isDone = (s: ItemStatus) => s === 'completed' || s === 'skipped';

function categoryIcon(cat: string) {
  if (cat === 'Projects') return Code2;
  if (cat === 'Certifications') return Award;
  return Layers;
}

export const RoadmapPathwayGraph: React.FC<RoadmapPathwayGraphProps> = ({
  careerTitle,
  progressPercentage,
  phases,
  schedule,
  verifiedSkills,
  focusSkill,
  busyItem,
  onStatus,
}) => {
  const [zoom, setZoom] = useState(1);
  const allItems = useMemo(() => phases.flatMap(p => p.items), [phases]);

  const defaultSelectedId = useMemo(() => {
    const active = allItems.find(i => i.status === 'in_progress');
    const next = allItems.find(i => !isDone(i.status));
    return (active || next || allItems[0])?._id ?? null;
  }, [allItems]);

  const [selectedId, setSelectedId] = useState<string | null>(defaultSelectedId);
  const effectiveSelectedId = allItems.some(i => i._id === selectedId) ? selectedId : defaultSelectedId;
  const selectedItem = allItems.find(i => i._id === effectiveSelectedId) ?? null;
  const selectedPhase = phases.find(p => p.items.some(i => i._id === effectiveSelectedId)) ?? null;
  const selectedSched = effectiveSelectedId ? schedule.get(effectiveSelectedId) : undefined;

  // Real downstream items: items in the roadmap whose prerequisites or blockedBy reference selectedItem's title
  const dependentItems = useMemo(() => {
    if (!selectedItem) return [];
    const targetTitle = selectedItem.title.toLowerCase();
    return allItems.filter(
      other =>
        other._id !== selectedItem._id &&
        ((other.prerequisites || []).some(p => p.toLowerCase() === targetTitle) ||
          (schedule.get(other._id)?.blockedBy || []).some(b => b.toLowerCase() === targetTitle))
    );
  }, [allItems, schedule, selectedItem]);

  if (phases.length === 0 || allItems.length === 0) {
    return (
      <section className={cardClass} aria-labelledby="pathway-graph-heading" data-testid="roadmap-pathway-graph">
        <div className="flex items-center gap-2">
          <Compass className="w-5 h-5 text-aurora-violet" aria-hidden="true" />
          <h2 id="pathway-graph-heading" className="text-base font-bold text-aurora-ink">
            Interactive learning pathway
          </h2>
        </div>
        <p className="text-sm text-aurora-muted mt-2">
          No roadmap milestones exist for {careerTitle} yet. Complete your profile or upload a resume to generate a dynamic learning pathway.
        </p>
      </section>
    );
  }

  return (
    <section className={cardClass} aria-labelledby="pathway-graph-heading" data-testid="roadmap-pathway-graph">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-aurora-line">
        <div>
          <h2 id="pathway-graph-heading" className="flex items-center gap-2 text-base font-bold text-aurora-ink">
            <Compass className="w-5 h-5 text-aurora-violet" aria-hidden="true" />
            Interactive learning pathway for {careerTitle}
          </h2>
          <p className="text-xs text-aurora-muted mt-0.5">
            Click any milestone node to inspect prerequisites, learning resources, skill checks, or update completion status.
          </p>
        </div>

        <div className="flex items-center gap-1.5" role="group" aria-label="Pathway graph zoom controls">
          <button
            type="button"
            onClick={() => setZoom(z => Math.max(0.75, Number((z - 0.1).toFixed(2))))}
            aria-label="Zoom out pathway"
            className={quietButton}
          >
            <ZoomOut className="w-4 h-4" aria-hidden="true" />
          </button>
          <span className="px-2 text-xs font-semibold text-aurora-muted tabular-nums">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => setZoom(z => Math.min(1.25, Number((z + 0.1).toFixed(2))))}
            aria-label="Zoom in pathway"
            className={quietButton}
          >
            <ZoomIn className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            aria-label="Reset pathway zoom"
            className={quietButton}
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Connected Phase-by-Phase Pathway Canvas */}
      <div className="overflow-x-auto py-4">
        <div
          className="inline-flex items-stretch gap-5 min-w-max origin-top-left transition-transform duration-200"
          style={{ transform: `scale(${zoom})` }}
        >
          {/* Starting Foundation Node */}
          <div className="flex flex-col justify-center shrink-0 w-44">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-1.5 shadow-sm">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> Foundation
              </span>
              <p className="text-xs font-bold text-aurora-ink">Current Profile &amp; Skills</p>
              <p className="text-[11px] text-aurora-muted">
                {verifiedSkills && verifiedSkills.size > 0
                  ? `${verifiedSkills.size} verified skill${verifiedSkills.size === 1 ? '' : 's'} active`
                  : 'Starting baseline'}
              </p>
            </div>
          </div>

          {phases.map((phase, pIdx) => {
            const phaseDone = phase.items.filter(i => isDone(i.status)).length;
            const phaseComplete = phaseDone === phase.items.length;
            return (
              <React.Fragment key={phase._id || phase.order}>
                {/* Connector Arrow */}
                <div className="flex items-center shrink-0 text-aurora-muted" aria-hidden="true">
                  <div className="w-6 h-0.5 bg-aurora-line" />
                  <div className="w-2 h-2 border-t-2 border-r-2 border-aurora-muted/60 rotate-45 -ml-1" />
                </div>

                {/* Phase Column */}
                <div className="w-64 shrink-0 rounded-2xl border border-aurora-line bg-aurora-canvas/50 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 pb-1 border-b border-aurora-line/70">
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-aurora-violet">
                        Phase {pIdx + 1}
                      </p>
                      <p className="text-xs font-bold text-aurora-ink truncate" title={phaseName(phase.title || '')}>
                        {phaseName(phase.title || '')}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        phaseComplete ? 'bg-emerald-100 text-emerald-800' : 'bg-white text-aurora-muted border border-aurora-line'
                      }`}
                    >
                      {phaseDone}/{phase.items.length}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {phase.items.map(item => {
                      const sched = schedule.get(item._id);
                      const blocked = (sched?.blockedBy?.length ?? 0) > 0 && !isDone(item.status);
                      const completed = isDone(item.status);
                      const inProgress = item.status === 'in_progress';
                      const selected = item._id === effectiveSelectedId;
                      const focused = Boolean(focusSkill && item.targetSkill?.toLowerCase() === focusSkill.toLowerCase());
                      const CatIcon = categoryIcon(item.category || '');

                      const stateClasses = completed
                        ? 'border-emerald-300 bg-emerald-50/70 text-emerald-950'
                        : inProgress
                          ? 'border-aurora-violet bg-indigo-50/70 text-aurora-ink ring-1 ring-aurora-violet/30'
                          : blocked
                            ? 'border-slate-200 bg-slate-50/80 text-aurora-muted'
                            : 'border-aurora-line bg-white text-aurora-ink hover:border-aurora-lavender';

                      return (
                        <button
                          key={item._id}
                          type="button"
                          onClick={() => setSelectedId(item._id)}
                          aria-pressed={selected}
                          data-testid={`pathway-node-${item._id}`}
                          data-status={item.status}
                          className={`w-full text-left rounded-xl border p-2.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aurora-violet ${stateClasses} ${
                            selected ? 'ring-2 ring-aurora-violet shadow-aurora-sm' : ''
                          } ${focused ? 'border-amber-400' : ''}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide opacity-80">
                              <CatIcon className="w-3 h-3 shrink-0" aria-hidden="true" />
                              {item.category === 'Learning Resources' ? 'Learn' : item.category}
                            </span>
                            {completed ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-label="Completed" />
                            ) : inProgress ? (
                              <Play className="w-3.5 h-3.5 text-aurora-violet shrink-0" aria-label="In progress" />
                            ) : blocked ? (
                              <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-label="Has prerequisites" />
                            ) : null}
                          </div>
                          <p className="text-xs font-bold leading-snug mt-1 line-clamp-2">{item.title}</p>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                            {item.targetSkill && (
                              <span className="rounded bg-white/80 border border-aurora-line/80 px-1.5 py-0.5 text-[10px] font-medium text-aurora-ink">
                                {item.targetSkill}
                              </span>
                            )}
                            {sched?.effort && (
                              <span className="text-[10px] text-aurora-muted">
                                {sched.effort.lowHours}–{sched.effort.highHours}h
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </React.Fragment>
            );
          })}

          {/* Connector to Target Milestone */}
          <div className="flex items-center shrink-0 text-aurora-muted" aria-hidden="true">
            <div className="w-6 h-0.5 bg-aurora-line" />
            <div className="w-2 h-2 border-t-2 border-r-2 border-aurora-muted/60 rotate-45 -ml-1" />
          </div>

          {/* Target Career Readiness Node */}
          <div className="flex flex-col justify-center shrink-0 w-48">
            <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50 to-violet-50 p-3.5 space-y-1.5 shadow-sm">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                <Flag className="w-3.5 h-3.5" aria-hidden="true" /> Career Goal
              </span>
              <p className="text-xs font-extrabold text-aurora-ink">{careerTitle}</p>
              <p className="text-[11px] font-semibold text-indigo-700">
                {progressPercentage !== null ? `${progressPercentage}% pathway complete` : 'Target readiness'}
              </p>
              <Link to="/readiness" className="inline-flex items-center gap-1 text-[11px] font-semibold text-aurora-violet hover:underline pt-1">
                View Readiness <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-aurora-muted pt-2 pb-4 border-b border-aurora-line">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Completed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-aurora-violet" /> In Progress
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-white border border-aurora-line" /> Ready / Upcoming
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Lock className="w-3 h-3 text-slate-400" /> Prerequisite Pending
        </span>
      </div>

      {/* Selected Node Detail Inspector */}
      {selectedItem && (
        <div className="mt-4 rounded-2xl border border-aurora-line bg-aurora-canvas/40 p-4 space-y-3" data-testid="pathway-selected-detail">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                {selectedPhase && (
                  <span className="text-[11px] font-bold uppercase tracking-wider text-aurora-violet">
                    {phaseName(selectedPhase.title || '')}
                  </span>
                )}
                <span className="rounded-full bg-white border border-aurora-line px-2.5 py-0.5 text-[11px] font-semibold text-aurora-ink">
                  {selectedItem.status.replace('_', ' ')}
                </span>
                {selectedItem.targetSkill && (
                  <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800">
                    Skill: {selectedItem.targetSkill}
                  </span>
                )}
              </div>
              <h3 className="text-base font-extrabold text-aurora-ink">{selectedItem.title}</h3>
              {selectedItem.description && <p className="text-xs text-aurora-muted">{selectedItem.description}</p>}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {selectedItem.status !== 'in_progress' && !isDone(selectedItem.status) && (
                <button
                  type="button"
                  disabled={busyItem === selectedItem._id}
                  onClick={() => onStatus(selectedItem._id, 'in_progress')}
                  className={auroraButtonClass('secondary', 'md')}
                >
                  <Play className="w-3.5 h-3.5" aria-hidden="true" /> Start
                </button>
              )}
              {!isDone(selectedItem.status) ? (
                <button
                  type="button"
                  disabled={busyItem === selectedItem._id}
                  onClick={() => onStatus(selectedItem._id, 'completed')}
                  className={auroraButtonClass('primary', 'md')}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> Mark Complete
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busyItem === selectedItem._id}
                  onClick={() => onStatus(selectedItem._id, 'not_started')}
                  className={auroraButtonClass('secondary', 'md')}
                >
                  Reopen
                </button>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 text-xs">
            <div className="rounded-xl bg-white border border-aurora-line p-3 space-y-1">
              <p className="font-bold text-aurora-ink">Prerequisites &amp; dependencies</p>
              {selectedSched?.blockedBy?.length ? (
                <p className="text-amber-800">Waiting on: {selectedSched.blockedBy.join(', ')}</p>
              ) : selectedItem.prerequisites?.length ? (
                <p className="text-aurora-muted">Prerequisites: {selectedItem.prerequisites.join(', ')}</p>
              ) : (
                <p className="text-aurora-muted">No blocking prerequisites — ready to work on.</p>
              )}
              {dependentItems.length > 0 && (
                <p className="text-aurora-muted pt-1">
                  Unlocks: {dependentItems.map(d => d.title).join(', ')}
                </p>
              )}
            </div>

            <div className="rounded-xl bg-white border border-aurora-line p-3 space-y-1.5">
              <p className="font-bold text-aurora-ink">Resources &amp; verification</p>
              {selectedItem.expectedOutcome && (
                <p className="text-aurora-muted">{selectedItem.expectedOutcome}</p>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
                {selectedItem.actionLink && /^https:\/\//i.test(selectedItem.actionLink) && (
                  <a
                    href={selectedItem.actionLink}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-aurora-violet hover:underline"
                  >
                    Open resource <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                )}
                {selectedItem.targetSkill && (
                  <Link
                    to="/career-lab?tab=verify"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" /> Verify {selectedItem.targetSkill}
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
