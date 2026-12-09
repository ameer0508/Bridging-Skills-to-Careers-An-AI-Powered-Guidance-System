import React, { useState, useMemo, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, Link } from 'react-router-dom';
import { Award, Sparkles, ArrowRight, CheckCircle2 } from 'lucide-react';
import apiClient from '../../lib/axios';
import { useToast } from '../../components/composite/Toast';
import { Notice, PageSkeleton } from '../../design/aurora/kit';
import { auroraButtonClass } from '../../design/aurora/buttonStyles';

// Feature Components
import {
  JobSearchCommandCenter,
  OpportunityStreamFeed,
  OpportunityInspector,
  PersonalRelevanceMatrix,
  JobSearchAgentStatusBar,
  OpportunityActivationHub,
  SearchResultsNotice,
  ApplicationTrackerPanel,
  OpportunityItem,
  type OpportunitySearchMeta,
} from '../../features/jobSearch/components';
import { pickTargetCareer, primaryReadiness } from '../../lib/readiness';
import { buildOpportunityParams, DEFAULT_JOB_FILTERS } from '../../features/opportunities/jobFilters';
import { useAuthStore } from '../../store/authStore';

type SortKey = 'match' | 'date' | 'salary' | 'relevance';

interface OpportunitySearchResult {
  opportunities: OpportunityItem[];
  providerHealth: { status: string; provider: string; message?: string };
  meta?: OpportunitySearchMeta;
}

const PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 50;

const errorMessage = (error: unknown, fallback: string): string =>
  typeof (error as { message?: unknown })?.message === 'string' ? (error as { message: string }).message : fallback;

export const JobSearchAgentWorkspace: React.FC = () => {
  const { addToast } = useToast();
  const location = useLocation();
  const queryClient = useQueryClient();

  // Incoming Opportunity Context Handoff
  const statePayload = location.state as {
    opportunity?: OpportunityItem;
    selectedOpportunity?: OpportunityItem;
    selectedOpportunityId?: string;
    roleTitle?: string;
  } | null;

  const handoffOpp = statePayload?.opportunity || statePayload?.selectedOpportunity || null;
  const handoffId = statePayload?.selectedOpportunityId || handoffOpp?.externalId || null;
  const handoffRole = statePayload?.roleTitle || handoffOpp?.title || null;

  // Search & Filter State. Text fields are applied when the user runs the search, so typing
  // does not send a request (and spend provider quota) on every keystroke.
  const [activeTab, setActiveTab] = useState<'LIVE' | 'SAVED'>('LIVE');
  const [searchKeyword, setSearchKeyword] = useState<string>(() => handoffRole || '');
  const [searchLocation, setSearchLocation] = useState<string>('');
  const [applied, setApplied] = useState<{ keyword: string; location: string; salaryMin: string }>(() => ({
    keyword: handoffRole || '',
    location: '',
    salaryMin: '',
  }));
  const [remoteOnly, setRemoteOnly] = useState<boolean>(false);
  const [worldwideFilter, setWorldwideFilter] = useState<'all' | 'true' | 'false'>('all');
  const [countryFilter, setCountryFilter] = useState<string>('');
  const [seniorityFilter, setSeniorityFilter] = useState<string>('');
  const [employmentType, setEmploymentType] = useState<string>('ALL');
  const [datePosted, setDatePosted] = useState<string>('all');
  const [salaryMin, setSalaryMin] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortKey>('match');
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(20);
  const [selectedId, setSelectedId] = useState<string | null>(() => handoffId);
  const [isCycleRunning, setIsCycleRunning] = useState<boolean>(false);
  const [isTrackerSaving, setIsTrackerSaving] = useState<boolean>(false);

  // Query 1: Candidate Career Target Roles
  const { data: matchesData } = useQuery({
    // The bare list is cached under its own key: ['careers', 'matches'] holds { matches }
    queryKey: ['careers', 'matches', 'list'],
    queryFn: async () => {
      const response = await apiClient.get('/careers/matches');
      return response.data.data.matches || [];
    },
  });

  const { user } = useAuthStore();
  const topMatch = pickTargetCareer(matchesData || [], user);
  const targetRoleTitle: string = user?.targetRole || topMatch?.careerId?.title || '';

  // Query 2: User Skills
  const { data: skillsData } = useQuery({
    queryKey: ['skills', 'me'],
    queryFn: async () => {
      const response = await apiClient.get('/skills/me');
      return response.data.data;
    },
  });

  const totalSkills: number = skillsData?.totalSkills ?? 0;

  // Query 3: Candidate Career Readiness
  const { data: readinessData } = useQuery({
    queryKey: ['readiness'],
    queryFn: async () => {
      const response = await apiClient.get('/readiness');
      return response.data.data;
    },
  });

  const readinessScore = primaryReadiness(readinessData, topMatch?.careerId?._id, user?.targetRole)?.overallScore ?? 0;

  // Query 4: Active Resume
  const { data: resumeData } = useQuery({
    queryKey: ['activeResume'],
    queryFn: async () => {
      const response = await apiClient.get('/resumes/me');
      return response.data.data.resume;
    },
  });

  // Query 5: Job postings. With no keyword the server searches for the user's best-matching career.
  const {
    data: opportunitiesData,
    isLoading: isOpportunitiesLoading,
    isFetching: isOpportunitiesFetching,
    error: opportunitiesError,
    refetch: refetchOpportunities,
  } = useQuery<OpportunitySearchResult>({
    queryKey: ['opportunities', 'himalayas', applied.keyword, applied.location, applied.salaryMin, remoteOnly, worldwideFilter, countryFilter, seniorityFilter, employmentType, datePosted, sortBy, page, pageSize],
    queryFn: async () => {
      const response = await apiClient.get('/opportunities', {
        params: buildOpportunityParams(applied, {
          remoteOnly,
          worldwideFilter,
          countryFilter,
          seniorityFilter,
          employmentType,
          datePosted,
          sortBy,
          page,
          pageSize,
        }),
      });
      return response.data.data;
    },
  });

  // Query 6: Saved jobs. A failure is shown, not turned into an empty list.
  const {
    data: savedData,
    error: savedError,
    refetch: refetchSaved,
  } = useQuery<OpportunityItem[]>({
    queryKey: ['opportunities', 'saved'],
    queryFn: async () => {
      const response = await apiClient.get('/opportunities/saved');
      return response.data.data.savedOpportunities || [];
    },
  });

  const liveOpportunities = useMemo(() => opportunitiesData?.opportunities || [], [opportunitiesData]);
  const savedOpportunities = useMemo(() => savedData || [], [savedData]);
  const meta = opportunitiesData?.meta;
  const providerHealth = opportunitiesData?.providerHealth;
  const sourceLabel =
    meta?.source === 'live' ? 'Live listings' : meta?.source === 'sample' ? 'Demo listings' : meta?.source === 'unavailable' ? 'Provider unavailable' : 'Loading';

  const savedByExternalId = useMemo(() => new Map(savedOpportunities.map((s) => [s.externalId, s])), [savedOpportunities]);
  const savedExternalIds = useMemo(() => new Set(savedByExternalId.keys()), [savedByExternalId]);

  const currentList = activeTab === 'LIVE' ? liveOpportunities : savedOpportunities;

  // The selected posting is derived from the lists, so it always reflects the latest saved state
  const selectedOpportunity: OpportunityItem | null = useMemo(() => {
    const fromList = currentList.find((o) => o.externalId === selectedId) || (selectedId === handoffId ? handoffOpp : null) || currentList[0] || null;
    if (!fromList) return null;
    const saved = savedByExternalId.get(fromList.externalId);
    // Live fields (description, requirements) from the posting; tracking fields from the saved record
    return saved ? { ...fromList, ...saved, description: fromList.description || saved.description, skills: fromList.skills ?? saved.skills } : fromList;
  }, [currentList, selectedId, handoffId, handoffOpp, savedByExternalId]);

  const invalidateTracking = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['opportunities', 'saved'] }),
      queryClient.invalidateQueries({ queryKey: ['opportunities', 'telemetry'] }),
      queryClient.invalidateQueries({ queryKey: ['applications'] }),
      queryClient.invalidateQueries({ queryKey: ['application-outcomes'] }),
      // Home and the Command Center count tracked jobs and due reminders
      queryClient.invalidateQueries({ queryKey: ['careerSnapshot'] }),
      queryClient.invalidateQueries({ queryKey: ['career-snapshot'] }),
    ]);
  };

  // Save / remove
  const handleToggleSave = async (opp: OpportunityItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const isCurrentlySaved = savedExternalIds.has(opp.externalId);

    try {
      if (isCurrentlySaved) {
        await apiClient.delete(`/opportunities/saved/${encodeURIComponent(opp.externalId)}`);
        addToast({ type: 'info', message: `Removed "${opp.title}" from tracked jobs.` });
      } else {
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
        else addToast({ type: 'success', message: `Saved "${opp.title}" at ${opp.company}.` });
      }
      await invalidateTracking();
    } catch (error) {
      addToast({ type: 'error', message: errorMessage(error, 'The saved job could not be updated. Please try again.') });
    }
  };

  // Application status
  const handleUpdateStatus = async (status: string) => {
    if (!selectedOpportunity) return;
    try {
      await apiClient.patch(`/opportunities/saved/${encodeURIComponent(selectedOpportunity.externalId)}/status`, { status });
      addToast({ type: 'success', message: `Status changed to ${status}.` });
      await invalidateTracking();
    } catch (error) {
      addToast({ type: 'error', message: errorMessage(error, 'The status could not be changed.') });
    }
  };

  // Notes and reminder
  const handleUpdateDetails = async (body: { notes?: string; reminderAt?: string | null; reminderNote?: string }, done: string) => {
    if (!selectedOpportunity) return;
    setIsTrackerSaving(true);
    try {
      await apiClient.patch(`/opportunities/saved/${encodeURIComponent(selectedOpportunity.externalId)}`, body);
      addToast({ type: 'success', message: done });
      await invalidateTracking();
    } catch (error) {
      addToast({ type: 'error', message: errorMessage(error, 'Your changes could not be saved.') });
    } finally {
      setIsTrackerSaving(false);
    }
  };

  // Run the search with the text currently in the form
  const handleExecuteSearch = async () => {
    const next = { keyword: searchKeyword.trim(), location: searchLocation.trim(), salaryMin: salaryMin.trim() };
    setPage(1);
    setPageSize(PAGE_SIZE);
    setActiveTab('LIVE');
    if (next.keyword === applied.keyword && next.location === applied.location && next.salaryMin === applied.salaryMin && page === 1) {
      setIsCycleRunning(true);
      try {
        await refetchOpportunities();
      } finally {
        setIsCycleRunning(false);
      }
      return;
    }
    setApplied(next);
  };

  const handleResetFilters = () => {
    setSearchKeyword(DEFAULT_JOB_FILTERS.searchKeyword);
    setSearchLocation(DEFAULT_JOB_FILTERS.searchLocation);
    setSalaryMin(DEFAULT_JOB_FILTERS.salaryMin);
    setApplied({ keyword: '', location: '', salaryMin: '' });
    setRemoteOnly(DEFAULT_JOB_FILTERS.remoteOnly);
    setWorldwideFilter(DEFAULT_JOB_FILTERS.worldwideFilter);
    setCountryFilter(DEFAULT_JOB_FILTERS.countryFilter);
    setSeniorityFilter(DEFAULT_JOB_FILTERS.seniorityFilter);
    setEmploymentType(DEFAULT_JOB_FILTERS.employmentType);
    setDatePosted(DEFAULT_JOB_FILTERS.datePosted);
    setSortBy(DEFAULT_JOB_FILTERS.sortBy);
    setPage(DEFAULT_JOB_FILTERS.page);
    setPageSize(DEFAULT_JOB_FILTERS.pageSize);
    setActiveTab('LIVE');
  };

  // Keep the selection valid when the visible list changes
  useEffect(() => {
    if (selectedId && currentList.some((o) => o.externalId === selectedId)) return;
    if (selectedId === handoffId && handoffOpp) return;
    setSelectedId(currentList[0]?.externalId ?? null);
  }, [currentList, selectedId, handoffId, handoffOpp]);

  if (isOpportunitiesLoading && liveOpportunities.length === 0) return <PageSkeleton label="Loading job listings" />;

  if (opportunitiesError && !opportunitiesData) {
    return (
      <div className="mx-auto max-w-3xl px-4 pt-8 sm:px-6">
        <Notice tone="error" title="Job listings could not be loaded" action={<button type="button" className={auroraButtonClass('secondary', 'md')} onClick={() => refetchOpportunities()}>Try again</button>}>
          {errorMessage(opportunitiesError, 'The request failed.')}
        </Notice>
      </div>
    );
  }

  const isSearching = isCycleRunning || isOpportunitiesFetching;
  const fieldClass = 'rounded-xl bg-aurora-canvas/60 border border-aurora-line px-3 py-2 text-xs text-aurora-ink placeholder:text-aurora-muted focus:outline-none focus:border-aurora-violet/25';

  return (
    <div className="max-w-7xl mx-auto space-y-7 pb-16 px-4">
      {/* 1. SEARCH */}
      <JobSearchCommandCenter
        searchKeyword={searchKeyword}
        onSearchKeywordChange={setSearchKeyword}
        searchLocation={searchLocation}
        onSearchLocationChange={setSearchLocation}
        remoteOnly={remoteOnly}
        onRemoteOnlyToggle={() => setRemoteOnly(!remoteOnly)}
        employmentType={employmentType}
        onEmploymentTypeChange={setEmploymentType}
        sortBy={sortBy}
        onSortByChange={setSortBy}
        targetRoleTitle={targetRoleTitle || 'Not set yet'}
        totalSkills={totalSkills}
        readinessScore={readinessScore}
        providerStatus={sourceLabel}
        isSearching={isSearching}
        onExecuteSearch={handleExecuteSearch}
      />

      {/* 1b. MORE FILTERS */}
      <form
        className="rounded-2xl border border-aurora-line bg-aurora-canvas/60 p-4 flex flex-wrap items-end gap-4"
        aria-label="More filters"
        onSubmit={(e) => {
          e.preventDefault();
          void handleExecuteSearch();
        }}
      >
        <div className="flex flex-col gap-1">
          <label htmlFor="job-country-filter" className="text-[10px] font-bold uppercase tracking-wider text-aurora-muted">Country</label>
          <select id="job-country-filter" value={countryFilter} onChange={(e) => { setCountryFilter(e.target.value); setPage(1); }} className={fieldClass}>
            <option value="">All countries</option>
            <option value="IN">India (remote)</option>
            <option value="US">United States</option>
            <option value="GB">United Kingdom</option>
            <option value="CA">Canada</option>
            <option value="DE">Germany</option>
            <option value="SG">Singapore</option>
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="job-worldwide-filter" className="text-[10px] font-bold uppercase tracking-wider text-aurora-muted">Worldwide</label>
          <select id="job-worldwide-filter" value={worldwideFilter} onChange={(e) => { setWorldwideFilter(e.target.value as 'all' | 'true' | 'false'); setPage(1); }} className={fieldClass}>
            <option value="all">All remote</option>
            <option value="true">Worldwide only</option>
            <option value="false">Region-restricted</option>
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="job-seniority-filter" className="text-[10px] font-bold uppercase tracking-wider text-aurora-muted">Seniority</label>
          <select id="job-seniority-filter" value={seniorityFilter} onChange={(e) => { setSeniorityFilter(e.target.value); setPage(1); }} className={fieldClass}>
            <option value="">Any level</option>
            <option value="Entry-level">Entry-level</option>
            <option value="Mid-level">Mid-level</option>
            <option value="Senior">Senior</option>
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="job-date-posted" className="text-[10px] font-bold uppercase tracking-wider text-aurora-muted">Date posted</label>
          <select id="job-date-posted" value={datePosted} onChange={(e) => { setDatePosted(e.target.value); setPageSize(PAGE_SIZE); }} className={fieldClass}>
            <option value="all">Any time</option>
            <option value="today">Last 24 hours</option>
            <option value="3days">Last 3 days</option>
            <option value="week">Last 7 days</option>
            <option value="month">Last 30 days</option>
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="job-salary-min" className="text-[10px] font-bold uppercase tracking-wider text-aurora-muted">Minimum yearly salary</label>
          <input
            id="job-salary-min"
            type="number"
            min={0}
            step={10000}
            inputMode="numeric"
            value={salaryMin}
            onChange={(e) => setSalaryMin(e.target.value)}
            placeholder="e.g. 800000"
            aria-describedby="job-salary-hint"
            className={`${fieldClass} w-44`}
          />
        </div>
        <button type="submit" className="py-2 px-4 rounded-xl bg-aurora-canvas hover:bg-aurora-canvas border border-aurora-line text-aurora-ink text-xs font-bold cursor-pointer">
          Apply
        </button>
        <button type="button" onClick={handleResetFilters} className="py-2 px-3 text-xs font-bold text-aurora-muted hover:text-aurora-indigo cursor-pointer">
          Reset all filters
        </button>
        <p id="job-salary-hint" className="text-[11px] text-aurora-muted basis-full">
          The salary filter only keeps postings that state a yearly salary, in the posting&apos;s own currency. Many postings do not state one.
        </p>
      </form>

      {/* 1c. PLACEMENT READINESS TRIGGER GATE (>70%) */}
      <div
        className={`rounded-3xl border p-5 sm:p-6 shadow-aurora-sm transition-all ${
          readinessScore >= 70
            ? 'border-emerald-200 bg-emerald-50/60'
            : 'border-amber-200 bg-amber-50/60'
        }`}
        data-testid="job-recommendation-gate"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span
              className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-aurora-sm ${
                readinessScore >= 70 ? 'bg-emerald-600' : 'bg-amber-600'
              }`}
            >
              {readinessScore >= 70 ? (
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              ) : (
                <Award className="h-6 w-6" aria-hidden="true" />
              )}
            </span>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-heading text-base font-bold text-aurora-ink">
                  {readinessScore >= 70
                    ? '🎉 Placement Readiness Trigger Unlocked (≥ 70%)'
                    : '⏳ Placement Readiness Gate: In Progress'}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    readinessScore >= 70
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  Current Readiness: {readinessScore}% / 70% Target
                </span>
              </div>
              <p className="text-xs leading-relaxed text-aurora-muted max-w-3xl">
                {readinessScore >= 70
                  ? `Your verified skill profile meets top industry placement benchmarks for ${targetRoleTitle || 'your target role'}. Live job matching and direct recruitment recommendations are fully prioritized.`
                  : `Recruiters for ${targetRoleTitle || 'your target role'} strongly prioritize applicants with verified coverage across critical core skills. We recommend reaching ≥ 70% readiness via your Learning Roadmap milestones for maximum callback rates.`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start sm:self-auto">
            {readinessScore < 70 && (
              <Link
                to="/roadmap"
                className="inline-flex items-center gap-1.5 rounded-xl [background:var(--aurora-gradient-action)] px-3.5 py-2 text-xs font-semibold text-white shadow-aurora-sm hover:opacity-95 transition"
              >
                <Sparkles className="h-3.5 w-3.5" /> Bridge Gaps in Roadmap
              </Link>
            )}
            <Link
              to="/readiness"
              className="inline-flex items-center gap-1.5 rounded-xl border border-aurora-line bg-white px-3.5 py-2 text-xs font-semibold text-aurora-ink hover:border-aurora-violet/30 hover:text-aurora-indigo transition"
            >
              Audit Skill Gaps <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </div>

      {/* 2. WHERE THE RESULTS CAME FROM & HIMALAYAS ATTRIBUTION */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-aurora-line bg-white/80 px-4 py-2.5 text-xs text-aurora-muted" data-testid="himalayas-attribution">
        <span>
          Remote listings powered by{' '}
          <a href="https://himalayas.app/jobs" target="_blank" rel="noopener noreferrer" className="font-semibold text-aurora-violet underline">
            Himalayas
          </a>
          . Apply links open the original Himalayas posting.
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1 || isOpportunitiesFetching}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-lg border border-aurora-line px-2.5 py-1 text-xs font-semibold text-aurora-ink disabled:opacity-40"
          >
            Previous
          </button>
          <span className="font-semibold text-aurora-ink tabular-nums">Page {page}</span>
          <button
            type="button"
            disabled={!meta?.hasMore || isOpportunitiesFetching}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-lg border border-aurora-line px-2.5 py-1 text-xs font-semibold text-aurora-ink disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>

      <SearchResultsNotice
        meta={meta}
        providerMessage={providerHealth?.message}
        shown={liveOpportunities.length}
        sortBy={sortBy}
        onRetry={() => refetchOpportunities()}
      />

      {savedError && (
        <div role="alert" className="p-4 rounded-2xl border border-rose-200 bg-rose-50 flex items-center justify-between gap-3">
          <p className="text-xs text-rose-700">Your tracked jobs could not be loaded: {errorMessage(savedError, 'the request failed')}.</p>
          <button type="button" onClick={() => refetchSaved()} className="py-1.5 px-3 rounded-lg bg-aurora-canvas border border-aurora-line text-aurora-ink text-xs font-bold cursor-pointer">
            Try again
          </button>
        </div>
      )}

      <JobSearchAgentStatusBar isSearching={isSearching} providerStatus={sourceLabel} totalFound={currentList.length} />

      {/* 3. LISTINGS, DETAILS, MATCH */}
      {liveOpportunities.length === 0 && savedOpportunities.length === 0 ? (
        <OpportunityActivationHub
          onResetFilters={handleResetFilters}
          targetRoleTitle={targetRoleTitle || 'your target role'}
          hasResume={!!resumeData}
          totalSkills={totalSkills}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-3">
            <OpportunityStreamFeed
              activeTab={activeTab}
              onTabChange={setActiveTab}
              liveOpportunities={liveOpportunities}
              savedOpportunities={savedOpportunities}
              selectedId={selectedOpportunity?.externalId}
              onSelectOpportunity={(opp) => setSelectedId(opp.externalId)}
              savedExternalIds={savedExternalIds}
              onToggleSave={handleToggleSave}
              isLoading={isOpportunitiesFetching}
            />
            {currentList.length === 0 && (
              <p className="text-xs text-aurora-muted px-1" data-testid="job-list-empty">
                {activeTab === 'SAVED'
                  ? 'You are not tracking any jobs yet. Save a listing to track your application here.'
                  : 'No listings match these filters. Change or reset the filters to see more.'}
              </p>
            )}
            {activeTab === 'LIVE' && meta?.hasMore && pageSize < MAX_PAGE_SIZE && (
              <button
                type="button"
                onClick={() => setPageSize((size) => Math.min(MAX_PAGE_SIZE, size + PAGE_SIZE))}
                disabled={isOpportunitiesFetching}
                className="w-full py-2 rounded-xl bg-aurora-canvas hover:bg-aurora-canvas border border-aurora-line text-aurora-ink text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {isOpportunitiesFetching ? 'Loading...' : 'Show more listings'}
              </button>
            )}
          </div>

          <div className="lg:col-span-5 space-y-6">
            <OpportunityInspector
              opportunity={selectedOpportunity}
              isSaved={selectedOpportunity ? savedExternalIds.has(selectedOpportunity.externalId) : false}
              onToggleSave={handleToggleSave}
              onUpdateStatus={handleUpdateStatus}
              status={selectedOpportunity?.status || 'saved'}
            />
            {selectedOpportunity && savedExternalIds.has(selectedOpportunity.externalId) && (
              <ApplicationTrackerPanel
                key={[selectedOpportunity.externalId, selectedOpportunity.notes, selectedOpportunity.reminderAt, selectedOpportunity.reminderNote].join('|')}
                opportunity={selectedOpportunity}
                isSaving={isTrackerSaving}
                onSaveNotes={(notes) => handleUpdateDetails({ notes }, 'Notes saved.')}
                onSetReminder={(reminderAt, reminderNote) =>
                  handleUpdateDetails(
                    reminderAt === null ? { reminderAt: null } : { reminderAt, reminderNote },
                    reminderAt === null ? 'Reminder cleared.' : 'Reminder set.'
                  )
                }
                onRemove={() => handleToggleSave(selectedOpportunity)}
              />
            )}
          </div>

          <div className="lg:col-span-3">
            <PersonalRelevanceMatrix
              opportunity={selectedOpportunity}
              targetRoleTitle={targetRoleTitle || 'your target role'}
              userSkillsCount={totalSkills}
            />
          </div>
        </div>
      )}
    </div>
  );
};

JobSearchAgentWorkspace.displayName = 'JobSearchAgentWorkspace';
export default JobSearchAgentWorkspace;
