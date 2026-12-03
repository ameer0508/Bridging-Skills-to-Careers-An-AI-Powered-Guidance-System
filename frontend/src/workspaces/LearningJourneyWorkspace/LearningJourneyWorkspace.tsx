import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import apiClient from '../../lib/axios';
import { messageOf } from '../../lib/collections';
import { useAuthStore } from '../../store/authStore';
import { StudyPlanPanel } from '../../features/roadmaps/components/StudyPlan';
import { PracticeProjectsPanel } from '../../features/roadmaps/components/PracticeProjects';
import { FreeResourcesPanel } from '../../features/roadmaps/components/FreeResources';
import { phaseName } from '../../features/roadmaps/aurora/phaseName';
import type { ItemStatus, JourneyItem, JourneyPhase, ScheduleItem } from '../../features/roadmaps/aurora/RoadmapJourney';
import { pickCareer, useCareerMatches } from '../../features/careers/careersApi';
import {
  REMOVED_REASON_TEXT,
  TASK_TYPE_TEXT,
  historyActionText,
  isPlanChange,
  roadmapApi,
  type RoadmapHistoryEntry,
  type RoadmapTaskType,
} from '../../features/roadmaps/roadmapApi';
import { Badge, Button, ButtonLink, Card, EmptyState, Notice, Page, PageHeader, PageLoading, ProgressBar, SkeletonBlock, cx, formatDate, inputClass } from '../../design/sb';
import { useToast } from '../../components/composite/Toast';
import { JourneyTimeline } from '../../features/journey/components/JourneyTimeline';

/** A roadmap item with the fields the adaptive roadmap adds; all optional on older roadmaps. */
interface RoadmapItem extends JourneyItem {
  taskType?: RoadmapTaskType;
  estimatedHours?: number | null;
  carriedOver?: { fromCareerTitle: string; completedAt: string | null };
}
interface RoadmapPhase extends Omit<JourneyPhase, 'items'> {
  items: RoadmapItem[];
}
interface RoadmapResponse {
  _id: string;
  phases: RoadmapPhase[];
  progressPercentage: number;
  updatedAt?: string;
}
interface ScheduleResponse {
  schedule: { items: ScheduleItem[]; remainingHours: { low: number; high: number }; remainingItems: number };
}

const done = (s: ItemStatus) => s === 'completed' || s === 'skipped';

/** One tick or untick; `from` is the status before it, so Undo can put it back exactly. */
interface TaskChange {
  itemId: string;
  status: ItemStatus;
  from: ItemStatus;
  title: string;
  isUndo?: boolean;
}

/** Hours for a task: the roadmap's own estimate, else the scheduler's range; nothing when neither exists. */
const hoursText = (item: RoadmapItem, schedule?: ScheduleItem): string | null => {
  if (typeof item.estimatedHours === 'number' && item.estimatedHours > 0) return `${item.estimatedHours} h`;
  const e = schedule?.effort;
  if (e && e.highHours > 0) return e.lowHours === e.highHours ? `${e.highHours} h` : `${e.lowHours}–${e.highHours} h`;
  return null;
};

const ChangeSummary: React.FC<{ entry: RoadmapHistoryEntry }> = ({ entry }) => {
  const c = entry.changes;
  if (!c) return null;
  return (
    <div className="mt-2 space-y-2 text-sm">
      {c.added.length > 0 && (
        <div>
          <p className="font-medium text-sb-ink">Added</p>
          <ul className="list-disc pl-5 text-sb-muted">
            {c.added.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      )}
      {c.removed.length > 0 && (
        <div>
          <p className="font-medium text-sb-ink">Removed</p>
          <ul className="list-disc pl-5 text-sb-muted">
            {c.removed.map((r) => (
              <li key={`${r.title}-${r.targetSkill}`}>
                {r.title}: {REMOVED_REASON_TEXT[r.reason] ?? r.reason}
              </li>
            ))}
          </ul>
        </div>
      )}
      {c.preserved > 0 && (
        <p className="text-sb-muted">
          {c.preserved} task{c.preserved === 1 ? '' : 's'} you had started or finished {c.preserved === 1 ? 'was' : 'were'} kept.
        </p>
      )}
    </div>
  );
};

/** Roadmap: phases of checkable tasks for one career, the last automatic change and why the plan changed. */
export const LearningJourneyWorkspace: React.FC = () => {
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const user = useAuthStore((s) => s.user);
  const [selectedCareerId, setSelectedCareerId] = useState<string | null>(null);
  const [announce, setAnnounce] = useState('');
  // The tick shows in the same frame as the click; the cache update in onMutate follows a tick later
  const [ticking, setTicking] = useState<Record<string, ItemStatus>>({});
  const clearTicking = (itemId: string) =>
    setTicking((t) => {
      const next = { ...t };
      delete next[itemId];
      return next;
    });

  const matches = useCareerMatches();
  const focus = pickCareer(matches.data?.matches, user?.targetCareerId, user?.targetRole);
  const careerId = selectedCareerId || focus?.careerId || null;
  const careerTitle = matches.data?.matches.find((m) => m.careerId._id === careerId)?.careerId.title ?? (careerId === focus?.careerId ? focus?.title : null);

  const roadmapQuery = useQuery<RoadmapResponse | null>({
    queryKey: ['roadmap', careerId],
    queryFn: async () => (careerId ? (await apiClient.get(`/roadmap/${careerId}`)).data.data.roadmap : null),
    enabled: !!careerId,
  });
  const scheduleQuery = useQuery<ScheduleResponse>({
    queryKey: ['roadmap', careerId, 'schedule'],
    queryFn: async () => (await apiClient.get(`/roadmap/${careerId}/schedule`)).data.data,
    enabled: !!careerId && !!roadmapQuery.data,
  });
  const history = useQuery<RoadmapHistoryEntry[] | null>({
    queryKey: ['roadmap', careerId, 'history'],
    queryFn: () => roadmapApi.history(careerId!),
    enabled: !!careerId && !!roadmapQuery.data,
    retry: false,
  });

  const invalidate = () => {
    for (const key of [['roadmap', careerId], ['readiness'], ['careers', 'matches'], ['career-snapshot'], ['next-actions'], ['userProfile', 'record'], ['journey'], ['activity']]) {
      queryClient.invalidateQueries({ queryKey: key });
    }
  };
  // The tick shows at once; if the server refuses, the task goes back as it was and a toast says so
  const updateItem = useMutation({
    mutationFn: async ({ itemId, status }: TaskChange) => {
      await apiClient.patch(`/roadmap/${careerId}/items/${itemId}/status`, { status });
    },
    onMutate: async (vars) => {
      const key = ['roadmap', careerId];
      await queryClient.cancelQueries({ queryKey: key, exact: true });
      const previous = queryClient.getQueryData<RoadmapResponse | null>(key);
      queryClient.setQueryData<RoadmapResponse | null>(key, (old) =>
        old ? { ...old, phases: old.phases.map((p) => ({ ...p, items: p.items.map((i) => (String(i._id) === vars.itemId ? { ...i, status: vars.status } : i)) })) } : old
      );
      return { previous, key };
    },
    onError: (err, vars, context) => {
      if (context) queryClient.setQueryData(context.key, context.previous);
      addToast({ type: 'error', message: `“${vars.title}” could not be saved, so it is back as it was. ${messageOf(err, '')}`.trim() });
    },
    onSuccess: (_d, vars) => {
      setAnnounce(vars.status === 'completed' ? `${vars.title} marked done.` : `${vars.title} marked not done.`);
      if (vars.status === 'completed' && !vars.isUndo) {
        addToast({
          type: 'success',
          message: `Marked “${vars.title}” done.`,
          action: { label: 'Undo', onClick: () => updateItem.mutate({ itemId: vars.itemId, status: vars.from, from: 'completed', title: vars.title, isUndo: true }) },
        });
      }
    },
    onSettled: (_d, _e, vars) => {
      clearTicking(vars.itemId);
      invalidate();
    },
  });
  const regenerate = useMutation({
    mutationFn: async () => (await apiClient.post(`/roadmap/${careerId}/regenerate`)).data.data.roadmap,
    onSuccess: () => {
      setAnnounce('Roadmap rebuilt.');
      invalidate();
    },
  });

  const phases = useMemo<RoadmapPhase[]>(
    () =>
      [...(roadmapQuery.data?.phases ?? [])]
        .sort((a, b) => a.order - b.order)
        .map((p) => ({ ...p, items: (p.items ?? []).map((i) => ({ ...i, _id: String(i._id), status: (i.status || 'not_started') as ItemStatus })) })),
    [roadmapQuery.data]
  );
  const scheduleMap = useMemo(() => new Map((scheduleQuery.data?.schedule.items ?? []).map((i) => [i.itemId, i])), [scheduleQuery.data]);
  const allItems = phases.flatMap((p) => p.items);
  const doneCount = allItems.filter((i) => done(i.status)).length;
  const progress = roadmapQuery.data?.progressPercentage ?? null;
  const planChanges = (history.data ?? []).filter(isPlanChange);
  const lastChange = planChanges.find((h) => h.action !== 'created') ?? null;

  if (matches.isLoading || (careerId && roadmapQuery.isLoading)) return <PageLoading label="Loading your roadmap" />;

  const header = (
    <PageHeader
      title="Roadmap"
      lead={careerTitle ? `Your plan for ${careerTitle}, in phases of tasks built from your gaps. Tick a task when you have done it.` : 'A plan of tasks built from the gaps between your evidence and a career.'}
      actions={
        careerId ? (
          <>
            {(matches.data?.matches.length ?? 0) > 1 && (
              <label className="flex items-center gap-2 text-sm text-sb-muted">
                <span className="shrink-0">Career</span>
                <select value={careerId} onChange={(e) => setSelectedCareerId(e.target.value)} className={cx(inputClass, 'w-auto max-w-[220px]')} aria-label="Roadmap for career">
                  {focus?.isTarget && !matches.data!.matches.some((m) => m.careerId._id === focus.careerId) && <option value={focus.careerId}>{focus.title}</option>}
                  {matches.data!.matches.map((m) => (
                    <option key={m.careerId._id} value={m.careerId._id}>
                      {m.careerId.title}
                      {m.careerId._id === user?.targetCareerId ? ' (target)' : ''}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <Button onClick={() => regenerate.mutate()} disabled={regenerate.isPending} title="Rebuild the roadmap from your current gaps">
              {regenerate.isPending ? 'Rebuilding…' : 'Rebuild'}
            </Button>
          </>
        ) : undefined
      }
    />
  );

  if (!careerId) {
    return (
      <Page>
        {header}
        <EmptyState title="No roadmap yet" action={<ButtonLink to="/resume" variant="primary">Upload a resume</ButtonLink>}>
          A roadmap is built from the gaps between your evidence and a career. Upload a resume so SkillBridge can match you, then choose a target on Careers.
        </EmptyState>
      </Page>
    );
  }

  if (roadmapQuery.isError) {
    return (
      <Page>
        {header}
        <Notice tone="danger" title="Your roadmap could not be loaded." action={<Button size="sm" onClick={() => roadmapQuery.refetch()}>Try again</Button>}>
          {messageOf(roadmapQuery.error, 'Please try again.')}
        </Notice>
      </Page>
    );
  }

  return (
    <Page testId="roadmap-page">
      <p className="sr-only" role="status" aria-live="polite">
        {announce}
      </p>
      {header}

      {regenerate.isError && <Notice tone="danger">{messageOf(regenerate.error, 'The roadmap could not be rebuilt.')}</Notice>}

      {lastChange && (
        <Notice tone="info" title={`Your plan changed on ${formatDate(lastChange.createdAt)}`} testId="roadmap-last-change">
          {lastChange.details || historyActionText(lastChange.action)}
          {lastChange.changes && (
            <>
              {' '}
              {lastChange.changes.added.length} task{lastChange.changes.added.length === 1 ? '' : 's'} added, {lastChange.changes.removed.length} removed
              {lastChange.changes.preserved > 0 ? `, ${lastChange.changes.preserved} you had started or finished kept` : ''}. See “Why the plan changed”.
            </>
          )}
        </Notice>
      )}

      {phases.length === 0 ? (
        <EmptyState title="No roadmap tasks yet" action={<Button variant="primary" onClick={() => regenerate.mutate()} disabled={regenerate.isPending}>Rebuild</Button>}>
          No gap was found to build tasks from for this career, or the roadmap has not been generated yet.
        </EmptyState>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-12">
          <div className="min-w-0 space-y-4 lg:col-span-8">
            <Card testId="roadmap-progress-card">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="text-[13px] font-medium text-sb-muted">Progress</p>
                  <p className="font-sb-heading text-[28px] font-semibold leading-tight">{progress === null ? <span className="text-base text-sb-muted">Not measured yet</span> : `${progress}%`}</p>
                </div>
                <p className="text-sm text-sb-muted" data-testid="roadmap-progress">
                  {doneCount} of {allItems.length} tasks done
                  {scheduleQuery.data && scheduleQuery.data.schedule.remainingItems > 0
                    ? ` · ${scheduleQuery.data.schedule.remainingHours.low} to ${scheduleQuery.data.schedule.remainingHours.high} hours left`
                    : ''}
                </p>
              </div>
              {progress !== null && (
                <div className="mt-3">
                  <ProgressBar value={progress} label="Roadmap progress" />
                </div>
              )}
            </Card>

            {phases.map((phase, pi) => {
              const phaseDone = phase.items.filter((i) => done(i.status)).length;
              return (
                <Card
                  key={phase._id ?? phase.order}
                  title={phaseName(phase.title)}
                  description={phase.objective}
                  actions={<Badge tone={phaseDone === phase.items.length ? 'success' : 'neutral'}>{`Phase ${pi + 1} · ${phaseDone}/${phase.items.length}`}</Badge>}
                  testId="roadmap-phase"
                >
                  <ul className="divide-y divide-sb-line">
                    {phase.items.map((item) => {
                      const hours = hoursText(item, scheduleMap.get(item._id));
                      const busy = updateItem.isPending && updateItem.variables?.itemId === item._id;
                      const inputId = `task-${item._id}`;
                      const shown = ticking[item._id] ?? item.status;
                      return (
                        <li key={item._id} className="flex gap-3 py-3" data-testid="roadmap-item" data-status={item.status}>
                          <input
                            id={inputId}
                            type="checkbox"
                            className="mt-1 h-4 w-4 shrink-0 accent-[#0f766e]"
                            checked={shown === 'completed' || shown === 'skipped'}
                            disabled={busy || item.status === 'skipped'}
                            onChange={(e) => {
                              const status: ItemStatus = e.target.checked ? 'completed' : 'not_started';
                              setTicking((t) => ({ ...t, [item._id]: status }));
                              updateItem.mutate({ itemId: item._id, status, from: item.status, title: item.title });
                            }}
                          />
                          <div className="min-w-0 flex-1">
                            <label htmlFor={inputId} className={cx('block break-words text-sm font-medium', done(item.status) ? 'text-sb-muted line-through' : 'text-sb-ink')}>
                              {item.title}
                            </label>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-sb-muted">
                              {item.taskType && <Badge tone="accent">{TASK_TYPE_TEXT[item.taskType] ?? item.taskType}</Badge>}
                              {hours && <Badge>{hours}</Badge>}
                              {item.targetSkill && <span>for {item.targetSkill}</span>}
                              {item.status === 'in_progress' && <Badge tone="warning">In progress</Badge>}
                              {item.status === 'skipped' && <Badge>Skipped</Badge>}
                              {item.carriedOver && (
                                <Badge tone="success">
                                  Done for {item.carriedOver.fromCareerTitle}
                                  {formatDate(item.carriedOver.completedAt) ? ` on ${formatDate(item.carriedOver.completedAt)}` : ''}
                                </Badge>
                              )}
                            </div>
                            {item.careerRelevance && <p className="mt-1 text-xs text-sb-muted">{item.careerRelevance}</p>}
                            {item.actionLink && /^https?:\/\//.test(item.actionLink) && (
                              <a href={item.actionLink} target="_blank" rel="noreferrer" className="mt-1 inline-block rounded-sm text-xs font-semibold text-sb-accent underline-offset-2 hover:underline">
                                Open resource<span className="sr-only"> for {item.title} (opens in a new tab)</span>
                              </a>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </Card>
              );
            })}
          </div>

          <aside className="min-w-0 space-y-4 lg:sticky lg:top-4 lg:col-span-4">
            {history.data !== null && (
              <Card title="Why the plan changed" description="Each time the roadmap was rebuilt, what was added and removed, and why." testId="roadmap-history">
                {history.isLoading ? (
                  <SkeletonBlock label="Loading the plan's history" lines={4} />
                ) : history.isError ? (
                  <p className="text-sm text-sb-muted">
                    The history could not be loaded.{' '}
                    <Button size="sm" variant="ghost" onClick={() => history.refetch()}>
                      Try again
                    </Button>
                  </p>
                ) : planChanges.length === 0 ? (
                  <p className="text-sm text-sb-muted">No changes to this plan yet.</p>
                ) : (
                  <ol className="space-y-4">
                    {planChanges.map((h) => (
                      <li key={`${h.action}-${h.createdAt}`} className="border-l-2 border-sb-line pl-3">
                        <p className="text-sm font-semibold text-sb-ink">{historyActionText(h.action)}</p>
                        <p className="text-xs text-sb-muted">{formatDate(h.createdAt)}</p>
                        {h.details && <p className="mt-1 text-sm text-sb-muted">{h.details}</p>}
                        <ChangeSummary entry={h} />
                      </li>
                    ))}
                  </ol>
                )}
              </Card>
            )}
          </aside>
        </div>
      )}

      {/* Without a career picked here, the server follows the target (else the closest match) and says which */}
      <JourneyTimeline variant="full" careerId={selectedCareerId} />

      {phases.length > 0 && <StudyPlanPanel careerId={careerId} />}
      <PracticeProjectsPanel careerId={careerId} />
      <FreeResourcesPanel careerId={careerId} />
    </Page>
  );
};

export default LearningJourneyWorkspace;
