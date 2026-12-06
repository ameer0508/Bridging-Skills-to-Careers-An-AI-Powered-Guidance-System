import React, { useMemo, useState } from 'react';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import apiClient from '../../lib/axios';
import { messageOf } from '../../lib/collections';
import { useAuthStore } from '../../store/authStore';
import { flattenSkills, proofCounts, type SkillWithEvidence } from '../../lib/proof';
import { Badge, Button, ButtonLink, Card, EmptyState, Notice, Page, PageHeader, PageLoading, ProgressBar, SkeletonBlock, StatCard, formatDate } from '../../design/sb';
import { ScoreButton, ScoreReceiptView } from '../../features/careers/components/ScoreReceipt';
import { JourneyTimeline } from '../../features/journey/components/JourneyTimeline';
import { NextActionExplanationPanel } from '../../features/careers/aurora/GuidanceExplanationPanels';
import { CareerFocusLine } from '../../features/careers/components/CareerFocusLine';
import { useCareerFocus, useReadinessList } from '../../features/careers/careersApi';
import { ACTION_LINK_TEXT, NEXT_ACTIONS_KEY, fetchNextActions, type ActivityOverview, type NextActions } from '../../features/home/nextActions';
import { bestActionFor } from '../../features/home/aurora/bestAction';
import type { UnifiedCareerSnapshot } from '../../features/home/aurora/types';
import { historyActionText, isPlanChange, roadmapApi, type RoadmapHistoryEntry } from '../../features/roadmaps/roadmapApi';

export type { UnifiedCareerSnapshot } from '../../features/home/aurora/types';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** "Your next step": the top ranked next-best action, with the reasons the ranking gives. */
const NextStepHero: React.FC<{ next: UseQueryResult<NextActions>; snapshot: UnifiedCareerSnapshot | undefined }> = ({ next, snapshot }) => {
  const [why, setWhy] = useState(false);
  if (next.isLoading) {
    return (
      <Card title="Your next step">
        <SkeletonBlock label="Working out your next step" lines={3} />
      </Card>
    );
  }
  if (next.isError || !next.data) {
    return (
      <Card title="Your next step">
        <Notice tone="danger" title="Your next step could not be loaded." action={<Button size="sm" onClick={() => next.refetch()}>Try again</Button>}>
          {messageOf(next.error, 'Please try again.')}
        </Notice>
      </Card>
    );
  }
  const data = next.data;
  if (!data.hasProfile) {
    return (
      <Card title="Your next step" testId="next-steps">
        <p className="font-sb-heading text-xl font-semibold text-sb-ink">Upload your resume</p>
        <p className="mt-1 text-sm text-sb-muted" data-testid="next-steps-empty">Your skills are read from it, and every figure on this page starts there.</p>
        <div className="mt-4">
          <ButtonLink to="/resume" variant="primary">
            Upload a resume
          </ButtonLink>
        </div>
      </Card>
    );
  }
  const top = data.actions[0];
  if (!top) {
    // Nothing in the ranked catalogue; fall back to the snapshot's own rule when it gives one
    const fallback = snapshot?.nextBestAction ? bestActionFor(snapshot) : null;
    return (
      <Card title="Your next step" testId="next-steps">
        {fallback ? (
          <>
            <p className="font-sb-heading text-xl font-semibold text-sb-ink">{fallback.title}</p>
            <p className="mt-1 text-sm text-sb-muted">{fallback.why}</p>
            <div className="mt-4">
              <ButtonLink to={fallback.route} variant="primary">
                {fallback.label}
              </ButtonLink>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-sb-muted" data-testid="next-steps-empty">
              Nothing in the catalogue would raise this match further right now. Your roadmap lists what is left to learn.
            </p>
            <div className="mt-4">
              <ButtonLink to="/roadmap" variant="primary">
                Open your roadmap
              </ButtonLink>
            </div>
          </>
        )}
      </Card>
    );
  }
  const hours = top.factors.effortHours;
  return (
    <Card title="Your next step" description={data.career ? `Towards ${data.career.title}. Ranked by what it would add to your evidence.` : undefined} testId="next-steps">
      <div data-testid="next-step" data-action={top.id} data-after={top.factors.scoreAfter} className="space-y-3">
        <p className="font-sb-heading text-xl font-semibold text-sb-ink">{top.title}</p>
        {top.reasons[0] && <p className="text-sm text-sb-muted">{top.reasons[0]}</p>}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {top.skills.map((s) => (
            <Badge key={s} tone="accent">
              {s}
            </Badge>
          ))}
          {hours && hours.high > 0 && <Badge>{hours.low === hours.high ? `About ${hours.high} h` : `About ${hours.low} to ${hours.high} h`}</Badge>}
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          <ButtonLink to={top.link} variant="primary">
            {ACTION_LINK_TEXT[top.kind]}
          </ButtonLink>
          <Button variant="ghost" aria-expanded={why} onClick={() => setWhy((w) => !w)}>
            {why ? 'Hide why' : 'Why this step?'}
          </Button>
        </div>
        {why && (
          <div className="space-y-3 rounded-sb border border-sb-line bg-sb-page p-4" data-testid="next-step-why">
            <ul className="list-disc space-y-1 pl-5 text-sm text-sb-muted">
              {top.reasons.slice(1).map((r) => (
                <li key={r}>{r}</li>
              ))}
              <li>
                Could change your match from {top.factors.scoreBefore} to {top.factors.scoreAfter} once done. This is an estimate, not a guarantee.
              </li>
              <li>{top.factors.market.note}</li>
            </ul>
            {data.career && <NextActionExplanationPanel key={`next-${data.career.id}`} careerId={data.career.id} />}
          </div>
        )}
        {data.totalCandidates > 1 && (
          <p className="text-xs text-sb-muted">
            First of {data.totalCandidates} possible actions. <span data-testid="next-steps-note">{data.note}</span>
          </p>
        )}
      </div>
    </Card>
  );
};

/** Home: the next step, three figures, what changed this week, interview practice and applications. */
export const HomeWorkspace: React.FC = () => {
  const user = useAuthStore((s) => s.user);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const snapshotQuery = useQuery<UnifiedCareerSnapshot>({
    queryKey: ['career-snapshot'],
    queryFn: async () => (await apiClient.get('/users/me/career-snapshot')).data.data,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
  });
  const next = useQuery<NextActions>({ queryKey: NEXT_ACTIONS_KEY, queryFn: fetchNextActions });
  const skills = useQuery<{ categories?: Record<string, SkillWithEvidence[]>; totalSkills: number }>({
    queryKey: ['skills', 'me'],
    queryFn: async () => (await apiClient.get('/skills/me')).data.data,
  });
  const activity = useQuery<ActivityOverview>({ queryKey: ['activity'], queryFn: async () => (await apiClient.get('/activity')).data.data });
  const readiness = useReadinessList();
  const { focus } = useCareerFocus();
  const history = useQuery<RoadmapHistoryEntry[] | null>({
    queryKey: ['roadmap', focus?.careerId, 'history'],
    queryFn: () => roadmapApi.history(focus!.careerId),
    enabled: !!focus?.careerId,
    retry: false,
  });

  const snapshot = snapshotQuery.data;
  const allSkills = useMemo(() => flattenSkills(skills.data), [skills.data]);
  const counts = useMemo(() => proofCounts(allSkills), [allSkills]);
  const readinessRecord = useMemo(() => {
    const list = readiness.data ?? [];
    return (focus && list.find((r) => r.careerId?._id === focus.careerId)) || (focus?.isTarget ? null : list[0] ?? null);
  }, [readiness.data, focus]);

  // Only real events from the last seven days: learning activity and changes to the roadmap
  const thisWeek = useMemo(() => {
    const since = Date.now() - WEEK_MS;
    const events: Array<{ at: string; text: string; key: string }> = [];
    for (const e of activity.data?.recent ?? []) {
      if (new Date(e.at).getTime() >= since) events.push({ at: e.at, text: e.label, key: `a-${e.type}-${e.at}` });
    }
    for (const h of history.data ?? []) {
      if (!isPlanChange(h) || new Date(h.createdAt).getTime() < since) continue;
      const added = h.changes?.added.length ?? 0;
      const removed = h.changes?.removed.length ?? 0;
      const summary = h.changes ? ` (${added} task${added === 1 ? '' : 's'} added, ${removed} removed)` : '';
      events.push({ at: h.createdAt, text: `${historyActionText(h.action)}${summary}${h.details ? `: ${h.details}` : ''}`, key: `h-${h.createdAt}` });
    }
    return events.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  }, [activity.data, history.data]);

  if (snapshotQuery.isLoading) return <PageLoading label="Loading Home" />;

  const name = user?.fullName?.split(' ')[0] || user?.email?.split('@')[0] || '';
  const roadmap = snapshot?.roadmap;
  const interviews = snapshot?.interviews;
  const pipeline = snapshot?.opportunities;

  return (
    <Page testId="home">
      <PageHeader title={name ? `Welcome back, ${name}` : 'Home'} lead="Your next step, where you stand, and what changed this week. Every figure comes from your own records.">
        <CareerFocusLine focus={focus} />
      </PageHeader>

      {user?.primaryCareerDomain && !user.targetCareerId && (
        <Notice title="Choose your target career" testId="choose-target-prompt" action={<ButtonLink to="/careers" size="sm" variant="primary">Choose a target</ButtonLink>}>
          You chose {user.primaryCareerDomain} but no target career yet. Until you do, Home, Roadmap, Interview prep and Jobs use your closest match.
        </Notice>
      )}

      {snapshotQuery.isError && (
        <Notice tone="danger" title="Part of Home could not be loaded." action={<Button size="sm" onClick={() => snapshotQuery.refetch()}>Try again</Button>}>
          {messageOf(snapshotQuery.error, 'Please try again.')}
        </Notice>
      )}

      <NextStepHero next={next} snapshot={snapshot} />

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard
          label={focus?.isTarget ? 'Readiness for your target' : 'Readiness'}
          value={
            readinessRecord ? (
              readinessRecord.careerId?._id ? (
                <ScoreButton
                  label={`Readiness ${readinessRecord.overallScore}%. Why this score?`}
                  expanded={receiptOpen}
                  onClick={() => setReceiptOpen(true)}
                  testId="home-readiness-why"
                >
                  {readinessRecord.overallScore}%
                </ScoreButton>
              ) : (
                `${readinessRecord.overallScore}%`
              )
            ) : null
          }
          testId="home-readiness"
          detail={
            readinessRecord ? (
              <>
                {readinessRecord.careerId?.title ?? focus?.title}
                {readinessRecord.readinessTier ? ` · ${readinessRecord.readinessTier}` : ''}
                {!focus?.isTarget && ' (closest match; no target set)'}
              </>
            ) : focus?.isTarget ? (
              `For ${focus.title}`
            ) : (
              'Upload a resume and choose a target career.'
            )
          }
          footer={<ButtonLink to="/careers" size="sm" variant="ghost">{focus?.isTarget ? 'See careers' : 'Choose a target'}</ButtonLink>}
        />
        <StatCard
          label="Skill proof"
          testId="home-skill-proof"
          emptyText="No skills yet"
          value={
            allSkills.length > 0 ? (
              <span className="grid grid-cols-3 gap-2">
                {([
                  ['verified', 'Verified'],
                  ['used', 'Used'],
                  ['listed', 'Listed only'],
                ] as const).map(([k, label]) => (
                  <span key={k} className="flex flex-col">
                    <span data-testid={`home-proof-${k}`}>{counts[k]}</span>
                    <span className="font-sb-body text-xs font-medium text-sb-muted">{label}</span>
                  </span>
                ))}
              </span>
            ) : null
          }
          detail={allSkills.length > 0 ? `${allSkills.length} skill${allSkills.length === 1 ? '' : 's'} identified` : 'Your skills are read from your resume.'}
          footer={<ButtonLink to="/skills" size="sm" variant="ghost">Prove a skill</ButtonLink>}
        />
        <StatCard
          label="Roadmap progress"
          testId="home-roadmap"
          emptyText="No roadmap yet"
          value={roadmap?.isInitialized ? `${roadmap.progress}%` : null}
          detail={
            roadmap?.isInitialized ? (
              <span className="block space-y-2">
                <ProgressBar value={roadmap.progress} label="Roadmap progress" />
                <span className="block">
                  {roadmap.completedMilestones} of {roadmap.totalMilestones} tasks done{roadmap.currentPhaseTitle ? ` · now: ${roadmap.currentPhaseTitle}` : ''}
                </span>
              </span>
            ) : (
              'A roadmap is built from the gaps for a career.'
            )
          }
          footer={<ButtonLink to="/roadmap" size="sm" variant="ghost">Open roadmap</ButtonLink>}
        />
      </div>

      {receiptOpen && readinessRecord?.careerId?._id && (
        <ScoreReceiptView careerId={readinessRecord.careerId._id} careerTitle={readinessRecord.careerId.title ?? focus?.title ?? 'Your career'} onClose={() => setReceiptOpen(false)} />
      )}

      {/* No career is passed: the server follows the target, else the closest match, and says which */}
      <JourneyTimeline variant="compact" />

      <Card title="What changed this week" description="Things you finished and changes to your plan in the last seven days." testId="home-this-week">
        {activity.isLoading ? (
          <SkeletonBlock label="Loading this week's changes" lines={3} />
        ) : thisWeek.length === 0 ? (
          <EmptyState title="Nothing recorded this week" action={<ButtonLink to="/roadmap" variant="primary">Open your roadmap</ButtonLink>}>
            Finishing a roadmap task, taking a skill check or completing a practice interview shows up here.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-sb-line">
            {thisWeek.map((e) => (
              <li key={e.key} className="flex flex-col gap-0.5 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <span className="text-sb-ink">{e.text}</span>
                <span className="shrink-0 text-xs text-sb-muted">{formatDate(e.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Interview prep" testId="home-interviews" actions={<ButtonLink to="/interview-agent" size="sm" variant={interviews && interviews.completed > 0 ? 'secondary' : 'primary'}>{interviews && interviews.completed > 0 ? 'Practise again' : 'Start practice'}</ButtonLink>}>
          {!interviews || interviews.total === 0 ? (
            <p className="text-sm text-sb-muted">No practice interview yet. A round is five questions, scored against a rubric you can see.</p>
          ) : (
            <dl className="grid grid-cols-3 gap-3 text-sm">
              <div>
                <dt className="text-sb-muted">Completed</dt>
                <dd className="font-sb-heading text-xl font-semibold">{interviews.completed}</dd>
              </div>
              <div>
                <dt className="text-sb-muted">Average</dt>
                <dd className="font-sb-heading text-xl font-semibold">{interviews.averageScore === null ? <span className="text-sm font-medium text-sb-muted">Not scored yet</span> : `${interviews.averageScore}/100`}</dd>
              </div>
              <div>
                <dt className="text-sb-muted">Latest</dt>
                <dd className="font-sb-heading text-xl font-semibold">{interviews.latestScore === null ? <span className="text-sm font-medium text-sb-muted">Not scored yet</span> : `${interviews.latestScore}/100`}</dd>
              </div>
            </dl>
          )}
        </Card>
        <Card title="Applications" testId="home-applications" actions={<ButtonLink to="/job-agent" size="sm" variant={!pipeline || pipeline.total === 0 ? 'primary' : 'secondary'}>{!pipeline || pipeline.total === 0 ? 'Find jobs' : 'Open jobs'}</ButtonLink>}>
          {!pipeline || pipeline.total === 0 ? (
            <p className="text-sm text-sb-muted">No saved jobs yet. Save a listing on Jobs to track it from saved to outcome.</p>
          ) : (
            <>
              <p className="mb-3 text-sm text-sb-muted">
                {pipeline.total} tracked job{pipeline.total === 1 ? '' : 's'}
              </p>
              <dl className="grid grid-cols-4 gap-2 text-sm">
                {([
                  ['Saved', pipeline.saved],
                  ['Applied', pipeline.applied],
                  ['Interview', pipeline.interviewing],
                  ['Outcome', pipeline.offer + (pipeline.rejected ?? 0) + (pipeline.withdrawn ?? 0)],
                ] as const).map(([label, n]) => (
                  <div key={label}>
                    <dt className="text-sb-muted">{label}</dt>
                    <dd className="font-sb-heading text-xl font-semibold">{n}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </Card>
      </div>
    </Page>
  );
};

export default HomeWorkspace;
