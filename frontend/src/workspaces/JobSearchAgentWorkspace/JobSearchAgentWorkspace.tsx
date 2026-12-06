import React, { useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import apiClient from '../../lib/axios';
import { useToast } from '../../components/composite/Toast';
import {
  ApplicationBoard,
  ApplicationTrackerPanel,
  JobListing,
  SearchResultsNotice,
  APPLICATION_STATUS_LABEL,
  type ApplicationStatus,
  type OpportunityItem,
  type OpportunitySearchResult,
} from '../../features/jobSearch/components';
import { useCareerFocus } from '../../features/careers/careersApi';
import type { CareerMatchData } from '../../features/careers/aurora/types';
import { CareerFocusLine } from '../../features/careers/components/CareerFocusLine';
import { Button, ButtonLink, Card, Dialog, EmptyState, Notice, Page, PageHeader, Skeleton, TabPanel, Tabs, inputClass, labelClass } from '../../design/sb';

type SortKey = 'match' | 'date' | 'salary' | 'relevance';
type View = 'search' | 'board';

const PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 50;
/** How long the Undo toast after removing a job stays; the delete is sent just after it closes. */
const UNDO_WINDOW_MS = 8000;
const SAVED_KEY = ['opportunities', 'saved'];

/** The skills a career requires (all its listed skills on older matches), to narrow a search for it. */
const requiredSkills = (match: CareerMatchData | null | undefined, limit = 5): string[] => {
  const rows = match?.breakdown ?? [];
  const skills = rows.length > 0 ? rows.filter((r) => r.importance === 'required').map((r) => r.skillName) : [...(match?.matchingSkills ?? []), ...(match?.missingSkills ?? [])];
  return skills.slice(0, limit);
};

const errorMessage = (error: unknown, fallback: string): string =>
  typeof (error as { message?: unknown })?.message === 'string' ? (error as { message: string }).message : fallback;

/** Jobs: search postings (sample ones say so), save them, and move saved jobs across a four-column board. */
export const JobSearchAgentWorkspace: React.FC = () => {
  const { addToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { focus } = useCareerFocus();

  const handoff = location.state as { opportunity?: OpportunityItem; selectedOpportunity?: OpportunityItem; selectedOpportunityId?: string; roleTitle?: string } | null;
  const handoffRole = handoff?.roleTitle || handoff?.opportunity?.title || handoff?.selectedOpportunity?.title || '';

  // Text fields are applied when the search runs, so typing does not spend provider quota per keystroke
  const [view, setView] = useState<View>(handoff?.selectedOpportunityId ? 'board' : 'search');
  const [keyword, setKeyword] = useState(handoffRole);
  const [where, setWhere] = useState('');
  const [salaryMin, setSalaryMin] = useState('');
  const [applied, setApplied] = useState({ keyword: handoffRole, location: '', salaryMin: '' });
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [datePosted, setDatePosted] = useState('all');
  const [sortBy, setSortBy] = useState<SortKey>('match');
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [pendingRemoval, setPendingRemoval] = useState<Set<string>>(() => new Set());
  const removalTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const [trackerSaving, setTrackerSaving] = useState(false);

  // With no keyword the server searches for the user's best-matching career
  const search = useQuery<OpportunitySearchResult>({
    queryKey: ['opportunities', applied.keyword, applied.location, applied.salaryMin, remoteOnly, 'ALL', datePosted, sortBy, pageSize],
    queryFn: async () =>
      (
        await apiClient.get('/opportunities', {
          params: {
            search: applied.keyword || undefined,
            location: applied.location || undefined,
            remote: remoteOnly ? 'true' : undefined,
            datePosted: datePosted !== 'all' ? datePosted : undefined,
            salaryMin: applied.salaryMin || undefined,
            sortBy,
            limit: pageSize,
          },
        })
      ).data.data,
    placeholderData: (previous) => previous,
  });

  // A failure is shown, not turned into an empty board
  const saved = useQuery<OpportunityItem[]>({
    queryKey: ['opportunities', 'saved'],
    queryFn: async () => (await apiClient.get('/opportunities/saved')).data.data.savedOpportunities || [],
  });

  const listings = useMemo(() => search.data?.opportunities ?? [], [search.data]);
  // Jobs waiting out their Undo window stay hidden even if the list is refetched meanwhile
  const savedJobs = useMemo(() => (saved.data ?? []).filter((j) => !pendingRemoval.has(j.externalId)), [saved.data, pendingRemoval]);
  const savedIds = useMemo(() => new Set(savedJobs.map((s) => s.externalId)), [savedJobs]);
  const meta = search.data?.meta;
  const detailsJob = savedJobs.find((j) => j.externalId === detailsId) ?? null;

  const invalidateTracking = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['opportunities', 'saved'] }),
      queryClient.invalidateQueries({ queryKey: ['opportunities', 'telemetry'] }),
      // Home counts tracked jobs and due reminders
      queryClient.invalidateQueries({ queryKey: ['career-snapshot'] }),
      queryClient.invalidateQueries({ queryKey: ['activity'] }),
    ]);

  const runSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const next = { keyword: keyword.trim(), location: where.trim(), salaryMin: salaryMin.trim() };
    setPageSize(PAGE_SIZE);
    if (next.keyword === applied.keyword && next.location === applied.location && next.salaryMin === applied.salaryMin) await search.refetch();
    else setApplied(next);
  };

  const searchFor = (text: string) => {
    setKeyword(text);
    setPageSize(PAGE_SIZE);
    setApplied((current) => ({ ...current, keyword: text }));
  };
  const focusSkills = requiredSkills(focus?.match);

  const resetFilters = () => {
    setKeyword('');
    setWhere('');
    setSalaryMin('');
    setApplied({ keyword: '', location: '', salaryMin: '' });
    setRemoteOnly(false);
    setDatePosted('all');
    setSortBy('match');
    setPageSize(PAGE_SIZE);
  };

  const save = async (opp: OpportunityItem) => {
    setSavingId(opp.externalId);
    try {
      const response = await apiClient.post('/opportunities/save', {
        externalId: opp.externalId,
        provider: opp.provider,
        title: opp.title,
        company: opp.company,
        location: opp.location,
        // The posting's own salary object; the server stores "not disclosed" when there is none
        salary: typeof opp.salary === 'object' ? opp.salary : null,
        applicationUrl: opp.applicationUrl,
        postedAt: opp.postedAt,
        skillbridgeMatchScore: opp.skillbridgeMatchScore,
        matchedSkills: opp.matchedSkills || [],
        missingSkills: opp.missingSkills || [],
        matchExplanation: opp.matchExplanation,
        description: opp.description,
        employmentType: opp.employmentType,
        remote: opp.remote,
        isSample: Boolean(opp.isSample),
      });
      // The same job found under another id or from another source is not tracked twice
      if (response.data?.data?.alreadyTracked) addToast({ type: 'info', message: 'You are already tracking this job; it was not added a second time.' });
      else addToast({ type: 'success', message: `Saved "${opp.title}" to your board.` });
      await invalidateTracking();
    } catch (error) {
      addToast({ type: 'error', message: errorMessage(error, 'The job could not be saved. Please try again.') });
    } finally {
      setSavingId(null);
    }
  };

  const move = async (job: OpportunityItem, status: ApplicationStatus) => {
    const from = (job.status || 'saved') as ApplicationStatus;
    if (from === status) return;
    setBusyId(job.externalId);
    // Show the move at once; put the card back if the server refuses
    await queryClient.cancelQueries({ queryKey: SAVED_KEY, exact: true });
    queryClient.setQueryData<OpportunityItem[]>(SAVED_KEY, (old) => old?.map((j) => (j.externalId === job.externalId ? { ...j, status } : j)));
    try {
      await apiClient.patch(`/opportunities/saved/${encodeURIComponent(job.externalId)}/status`, { status });
      addToast({ type: 'success', message: `Moved "${job.title}" to ${APPLICATION_STATUS_LABEL[status] ?? status}.` });
    } catch (error) {
      queryClient.setQueryData<OpportunityItem[]>(SAVED_KEY, (old) => old?.map((j) => (j.externalId === job.externalId ? { ...j, status: from } : j)));
      addToast({
        type: 'error',
        message: `"${job.title}" could not be moved, so it is back under ${APPLICATION_STATUS_LABEL[from] ?? from}. ${errorMessage(error, '')}`.trim(),
      });
    } finally {
      await invalidateTracking();
      setBusyId(null);
    }
  };

  // Removing hides the card at once and waits a few seconds before deleting, so Undo can keep
  // the job with its notes, reminder and history intact. Nothing is deleted if Undo is used.
  const remove = (job: OpportunityItem) => {
    const id = job.externalId;
    setDetailsId(null);
    setPendingRemoval((cur) => new Set(cur).add(id));
    const unhide = () =>
      setPendingRemoval((cur) => {
        const next = new Set(cur);
        next.delete(id);
        return next;
      });
    const timer = setTimeout(async () => {
      removalTimers.current.delete(id);
      try {
        await apiClient.delete(`/opportunities/saved/${encodeURIComponent(id)}`);
        await invalidateTracking();
      } catch (error) {
        addToast({ type: 'error', message: `"${job.title}" could not be removed, so it is still on your board. ${errorMessage(error, '')}`.trim() });
      } finally {
        unhide();
      }
    }, UNDO_WINDOW_MS + 500);
    removalTimers.current.set(id, timer);
    addToast({
      type: 'info',
      message: `Removed "${job.title}" from your board.`,
      duration: UNDO_WINDOW_MS,
      action: {
        label: 'Undo',
        onClick: () => {
          clearTimeout(timer);
          removalTimers.current.delete(id);
          unhide();
        },
      },
    });
  };

  const updateDetails = async (job: OpportunityItem, body: { notes?: string; reminderAt?: string | null; reminderNote?: string }, done: string) => {
    setTrackerSaving(true);
    try {
      await apiClient.patch(`/opportunities/saved/${encodeURIComponent(job.externalId)}`, body);
      addToast({ type: 'success', message: done });
      await invalidateTracking();
    } catch (error) {
      addToast({ type: 'error', message: errorMessage(error, 'Your changes could not be saved.') });
    } finally {
      setTrackerSaving(false);
    }
  };

  const practise = (opp: OpportunityItem) => navigate('/interview-agent', { state: { opportunity: opp } });

  return (
    <Page testId="jobs-page">
      <PageHeader
        title="Jobs"
        lead="Search postings, save the ones you want, and keep track of where each application stands. Skill match compares the skills a posting names with yours; it is not a hiring prediction."
        actions={
          <ButtonLink to="/applications" variant="ghost">
            Application history
          </ButtonLink>
        }
      >
        <CareerFocusLine focus={focus} />
      </PageHeader>

      <Tabs
        label="Jobs"
        idPrefix="jobs"
        value={view}
        onChange={setView}
        items={[
          { id: 'search', label: 'Search' },
          { id: 'board', label: 'Your board', count: saved.data ? savedJobs.length : undefined },
        ]}
      />

      <TabPanel idPrefix="jobs" active={view} className="space-y-4">
        {view === 'search' ? (
          <>
            <Card padded>
              <form onSubmit={runSearch} aria-label="Search jobs" className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] sm:items-end">
                  <div>
                    <label htmlFor="job-keyword" className={labelClass}>
                      Job title or skill
                    </label>
                    <input id="job-keyword" value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder={focus?.title ? `e.g. ${focus.title}` : 'e.g. Data analyst'} className={inputClass} />
                  </div>
                  <div>
                    <label htmlFor="job-location" className={labelClass}>
                      Location
                    </label>
                    <input id="job-location" value={where} onChange={(e) => setWhere(e.target.value)} placeholder="City or country" className={inputClass} />
                  </div>
                  <Button type="submit" variant="primary" disabled={search.isFetching}>
                    {search.isFetching ? 'Searching…' : 'Search jobs'}
                  </Button>
                </div>
                {!applied.keyword && (
                  <p className="text-xs text-sb-muted">
                    With no title, the search uses {focus?.title ? <span className="font-semibold text-sb-ink">{focus.title}</span> : 'your best-matching career'}.
                  </p>
                )}
                {focus && focusSkills.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-sb-muted" data-testid="focus-skill-searches">
                    <span>Search {focus.title} jobs that name a skill it requires:</span>
                    {focusSkills.map((skill) => (
                      <Button key={skill} size="sm" variant="ghost" onClick={() => searchFor(`${focus.title} ${skill}`)}>
                        {skill}
                      </Button>
                    ))}
                  </div>
                )}
                <details className="text-sm">
                  <summary className="cursor-pointer font-semibold text-sb-accent">More filters</summary>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <label className="flex items-center gap-2 self-end pb-2 text-sm text-sb-ink">
                      <input type="checkbox" className="h-4 w-4 accent-sb-accent" checked={remoteOnly} onChange={(e) => setRemoteOnly(e.target.checked)} />
                      Remote only
                    </label>
                    <div>
                      <label htmlFor="job-date-posted" className={labelClass}>
                        Date posted
                      </label>
                      <select
                        id="job-date-posted"
                        value={datePosted}
                        onChange={(e) => {
                          setDatePosted(e.target.value);
                          setPageSize(PAGE_SIZE);
                        }}
                        className={inputClass}
                      >
                        <option value="all">Any time</option>
                        <option value="today">Last 24 hours</option>
                        <option value="3days">Last 3 days</option>
                        <option value="week">Last 7 days</option>
                        <option value="month">Last 30 days</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="job-sort" className={labelClass}>
                        Order by
                      </label>
                      <select id="job-sort" value={sortBy} onChange={(e) => setSortBy(e.target.value as SortKey)} className={inputClass}>
                        <option value="match">Skill match</option>
                        <option value="date">Newest</option>
                        <option value="salary">Salary</option>
                        <option value="relevance">Relevance</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="job-salary-min" className={labelClass}>
                        Minimum yearly salary
                      </label>
                      <input
                        id="job-salary-min"
                        type="number"
                        min={0}
                        step={10000}
                        inputMode="numeric"
                        value={salaryMin}
                        onChange={(e) => setSalaryMin(e.target.value)}
                        aria-describedby="job-salary-hint"
                        className={inputClass}
                      />
                    </div>
                    <p id="job-salary-hint" className="text-xs text-sb-muted sm:col-span-2 lg:col-span-4">
                      The salary filter keeps only postings that state a yearly salary, in the posting&apos;s own currency. Many postings do not state one.
                    </p>
                    <div className="sm:col-span-2 lg:col-span-4">
                      <Button size="sm" variant="ghost" onClick={resetFilters}>
                        Reset all filters
                      </Button>
                    </div>
                  </div>
                </details>
              </form>
            </Card>

            {search.error && !search.data ? (
              <Notice tone="danger" title="Job listings could not be loaded" action={<Button onClick={() => search.refetch()}>Try again</Button>}>
                {errorMessage(search.error, 'The request failed.')}
              </Notice>
            ) : (
              <SearchResultsNotice meta={meta} providerMessage={search.data?.providerHealth?.message} shown={listings.length} sortBy={sortBy} onRetry={() => search.refetch()} />
            )}

            {search.isLoading ? (
              <div className="space-y-3">
                <span role="status" className="sr-only">
                  Loading job listings
                </span>
                {[0, 1, 2].map((i) => (
                  <div key={i} aria-hidden="true" className="space-y-3 rounded-sb-lg border border-sb-line bg-white p-5">
                    <Skeleton className="h-5 w-1/2" />
                    <Skeleton className="h-3.5 w-1/3" />
                    <Skeleton className="h-3.5 w-2/3" />
                  </div>
                ))}
              </div>
            ) : listings.length === 0 ? (
              meta?.source !== 'unavailable' && (
                <EmptyState title="No listings match this search" testId="job-list-empty" action={<Button variant="primary" onClick={resetFilters}>Reset all filters</Button>}>
                  Try a broader title, another location, or fewer filters.
                </EmptyState>
              )
            ) : (
              <>
                <ul className="space-y-3" aria-label="Job listings" aria-busy={search.isFetching}>
                  {listings.map((opp) => (
                    <JobListing key={opp.externalId} opp={opp} metaSource={meta?.source} isSaved={savedIds.has(opp.externalId)} isSaving={savingId === opp.externalId} onSave={save} onPractise={practise} />
                  ))}
                </ul>
                {meta?.hasMore && pageSize < MAX_PAGE_SIZE && (
                  <Button className="w-full" onClick={() => setPageSize((n) => Math.min(MAX_PAGE_SIZE, n + PAGE_SIZE))} disabled={search.isFetching}>
                    {search.isFetching ? 'Loading…' : 'Show more listings'}
                  </Button>
                )}
              </>
            )}
          </>
        ) : (
          <>
            {saved.error && (
              <Notice tone="danger" title="Your saved jobs could not be loaded" action={<Button onClick={() => saved.refetch()}>Try again</Button>}>
                {errorMessage(saved.error, 'The request failed.')}
              </Notice>
            )}
            {saved.isLoading ? (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <span role="status" className="sr-only">
                  Loading your board
                </span>
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} aria-hidden="true" className="space-y-2 rounded-sb-lg border border-sb-line bg-sb-page p-3">
                    <Skeleton className="h-4 w-20" />
                    <Skeleton className="h-20 w-full" />
                  </div>
                ))}
              </div>
            ) : savedJobs.length === 0 && !saved.error ? (
              <EmptyState title="No saved jobs yet" testId="board-empty" action={<Button variant="primary" onClick={() => setView('search')}>Search jobs</Button>}>
                Save a listing from the search and it appears here under Saved. Use “Move to” on a card as your application moves forward.
              </EmptyState>
            ) : (
              <ApplicationBoard
                jobs={savedJobs}
                busyId={busyId}
                onMove={move}
                onOpenDetails={(job) => setDetailsId(job.externalId)}
                onRemove={remove}
              />
            )}
          </>
        )}
      </TabPanel>

      {detailsJob && (
        <Dialog title={`${detailsJob.title} · ${detailsJob.company}`} onClose={() => setDetailsId(null)} testId="job-details-dialog">
          <ApplicationTrackerPanel
            key={[detailsJob.externalId, detailsJob.notes, detailsJob.reminderAt, detailsJob.reminderNote].join('|')}
            opportunity={detailsJob}
            isSaving={trackerSaving}
            onSaveNotes={(notes) => updateDetails(detailsJob, { notes }, 'Notes saved.')}
            onSetReminder={(reminderAt, reminderNote) =>
              updateDetails(detailsJob, reminderAt === null ? { reminderAt: null } : { reminderAt, reminderNote }, reminderAt === null ? 'Reminder cleared.' : 'Reminder set.')
            }
            onRemove={() => remove(detailsJob)}
          />
          <div className="mt-3">
            <Button size="sm" variant="ghost" onClick={() => practise(detailsJob)}>
              Practise an interview for this job
            </Button>
          </div>
        </Dialog>
      )}

    </Page>
  );
};

JobSearchAgentWorkspace.displayName = 'JobSearchAgentWorkspace';
export default JobSearchAgentWorkspace;
