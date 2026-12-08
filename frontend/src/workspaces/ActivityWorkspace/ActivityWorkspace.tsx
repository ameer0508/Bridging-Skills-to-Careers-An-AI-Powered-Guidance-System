import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Award,
  Briefcase,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Code2,
  ExternalLink,
  Flame,
  FolderGit2,
  Map as MapIcon,
  MessageSquare,
  Sparkles,
  Trophy,
} from 'lucide-react';
import apiClient from '../../lib/axios';
import { ErrorNote, Loading, Note } from '../../design/aurora/labUi';
import { errorText, formatDate, formatDateTime, labelClass, panelClass, quietButton } from '../../design/aurora/labStyles';

export const ACTIVITY_QUERY_KEY = ['activity'] as const;

interface HeatmapDay {
  date: string;
  count: number;
  types: Record<string, number>;
}

interface TimelineEvent {
  id: string;
  at: string;
  type: string;
  label: string;
  title: string;
  description: string;
  skill?: string;
  career?: string;
  link: string;
}

interface ActivityOverviewResponse {
  streak: {
    current: number;
    currentStartedOn: string | null;
    longest: number;
    activeToday: boolean;
    lastActiveOn: string | null;
    activeDaysLast30: number;
  };
  summary?: {
    totalActiveDays: number;
    currentStreak: number;
    longestStreak: number;
    roadmapItemsCompleted: number;
    skillChecksCompleted: number;
    practiceProjectsCompleted: number;
    mockInterviewsCompleted: number;
    portfolioContributions: number;
  };
  heatmap?: HeatmapDay[];
  timeline?: TimelineEvent[];
  recent: Array<{ at: string; type: string; label: string }>;
  note: string;
}

const EVENT_META: Record<
  string,
  { shortLabel: string; badgeClass: string; Icon: React.FC<{ className?: string }> }
> = {
  roadmap_item_completed: {
    shortLabel: 'Roadmap Milestone',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    Icon: MapIcon,
  },
  skill_check_submitted: {
    shortLabel: 'Skill Check',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Icon: CheckCircle2,
  },
  practice_project_progress: {
    shortLabel: 'Practice Project',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
    Icon: Code2,
  },
  portfolio_entry_added: {
    shortLabel: 'Portfolio Work',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    Icon: FolderGit2,
  },
  interview_completed: {
    shortLabel: 'Mock Interview',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    Icon: MessageSquare,
  },
};

const daysText = (n: number): string => `${n} day${n === 1 ? '' : 's'}`;

function utcDayString(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addUtcDays(dateStr: string, delta: number): string {
  const ms = new Date(`${dateStr}T00:00:00.000Z`).getTime() + delta * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

function intensityClass(count: number, selected: boolean): string {
  const ring = selected ? 'ring-2 ring-aurora-violet ring-offset-1' : '';
  if (count <= 0) return `bg-slate-100 hover:bg-slate-200/80 border-slate-200/70 ${ring}`;
  if (count === 1) return `bg-emerald-200 hover:bg-emerald-300 border-emerald-300 ${ring}`;
  if (count <= 3) return `bg-emerald-400 hover:bg-emerald-500 border-emerald-500 ${ring}`;
  return `bg-indigo-600 hover:bg-indigo-700 border-indigo-700 ${ring}`;
}

export const ActivityWorkspace: React.FC = () => {
  const [periodOffsetWeeks, setPeriodOffsetWeeks] = useState(0); // 0 = ends today, +1 = 16 weeks earlier
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<string>('all');

  const activity = useQuery<ActivityOverviewResponse>({
    queryKey: ACTIVITY_QUERY_KEY,
    queryFn: async () => (await apiClient.get('/activity')).data.data,
  });

  const heatmapByDate = useMemo(() => {
    const map = new Map<string, HeatmapDay>();
    for (const day of activity.data?.heatmap || []) {
      map.set(day.date, day);
    }
    return map;
  }, [activity.data?.heatmap]);

  // Build 16-week UTC calendar grid aligned to Sunday..Saturday columns
  const calendarWeeks = useMemo(() => {
    const todayUtc = utcDayString(new Date());
    const endAnchor = addUtcDays(todayUtc, -periodOffsetWeeks * 7 * 16);
    const endDate = new Date(`${endAnchor}T00:00:00.000Z`);
    const endDow = endDate.getUTCDay(); // 0=Sun..6=Sat
    const gridEnd = addUtcDays(endAnchor, 6 - endDow);
    const totalDays = 16 * 7;
    const gridStart = addUtcDays(gridEnd, -(totalDays - 1));

    const weeks: Array<Array<{ date: string; inFuture: boolean; count: number; types: Record<string, number> }>> = [];
    for (let w = 0; w < 16; w++) {
      const col: Array<{ date: string; inFuture: boolean; count: number; types: Record<string, number> }> = [];
      for (let d = 0; d < 7; d++) {
        const dateStr = addUtcDays(gridStart, w * 7 + d);
        const rec = heatmapByDate.get(dateStr);
        col.push({
          date: dateStr,
          inFuture: dateStr > todayUtc,
          count: rec?.count ?? 0,
          types: rec?.types ?? {},
        });
      }
      weeks.push(col);
    }
    return { weeks, start: gridStart, end: endAnchor };
  }, [heatmapByDate, periodOffsetWeeks]);

  const header = (
    <header className="flex flex-wrap items-center justify-between gap-4 p-6 rounded-3xl border border-aurora-line bg-gradient-to-r from-white via-aurora-canvas/70 to-indigo-50/60 shadow-aurora-sm">
      <div className="flex items-start gap-4">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-white flex items-center justify-center shadow-aurora-sm shrink-0">
          <Flame className="w-6 h-6" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h1 className="font-display text-xl sm:text-2xl font-extrabold text-aurora-ink tracking-tight">
            Learning Activity &amp; Progress Journey
          </h1>
          <p className="text-xs text-aurora-muted max-w-2xl">
            Interactive heatmap and milestone timeline built exclusively from your verified SkillBridge completions, skill checks, projects, portfolio work, and mock interviews.
          </p>
        </div>
      </div>
      <Link
        to="/roadmap"
        className="inline-flex items-center gap-1.5 rounded-full border border-aurora-line bg-white px-4 py-2 text-xs font-semibold text-aurora-ink shadow-aurora-sm hover:border-aurora-violet/40 hover:text-aurora-violet transition-colors"
      >
        <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
        Continue Roadmap
      </Link>
    </header>
  );

  if (activity.isLoading) {
    return (
      <div className="max-w-6xl mx-auto space-y-6 pb-16 px-4">
        {header}
        <section className={panelClass}>
          <Loading label="Loading your learning activity..." />
        </section>
      </div>
    );
  }

  if (activity.isError || !activity.data) {
    return (
      <div className="max-w-6xl mx-auto space-y-6 pb-16 px-4">
        {header}
        <section className={panelClass}>
          <ErrorNote message={errorText(activity.error, 'Your activity could not be loaded.')} />
          <button type="button" className={quietButton} onClick={() => activity.refetch()}>
            Try again
          </button>
        </section>
      </div>
    );
  }

  const { streak, note } = activity.data;
  const summary = activity.data.summary ?? {
    totalActiveDays: (activity.data.heatmap || []).length,
    currentStreak: streak.current,
    longestStreak: streak.longest,
    roadmapItemsCompleted: 0,
    skillChecksCompleted: 0,
    practiceProjectsCompleted: 0,
    mockInterviewsCompleted: 0,
    portfolioContributions: 0,
  };
  const timeline = activity.data.timeline ?? [];
  const filteredTimeline = timeline.filter(ev => {
    if (selectedDate && !ev.at.startsWith(selectedDate)) return false;
    if (typeFilter !== 'all' && ev.type !== typeFilter) return false;
    return true;
  });

  const selectedDayDetails = selectedDate ? heatmapByDate.get(selectedDate) : null;

  const overviewCards = [
    { label: 'Total active days', value: daysText(summary.totalActiveDays), Icon: Calendar, tone: 'text-indigo-600 bg-indigo-50' },
    { label: 'Current streak', value: daysText(summary.currentStreak), Icon: Flame, tone: 'text-amber-600 bg-amber-50' },
    { label: 'Longest streak', value: daysText(summary.longestStreak), Icon: Trophy, tone: 'text-violet-600 bg-violet-50' },
    { label: 'Roadmap items', value: String(summary.roadmapItemsCompleted), Icon: MapIcon, tone: 'text-blue-600 bg-blue-50' },
    { label: 'Skill checks', value: String(summary.skillChecksCompleted), Icon: CheckCircle2, tone: 'text-emerald-600 bg-emerald-50' },
    { label: 'Practice projects', value: String(summary.practiceProjectsCompleted), Icon: Code2, tone: 'text-purple-600 bg-purple-50' },
    { label: 'Mock interviews', value: String(summary.mockInterviewsCompleted), Icon: MessageSquare, tone: 'text-orange-600 bg-orange-50' },
    { label: 'Portfolio items', value: String(summary.portfolioContributions), Icon: FolderGit2, tone: 'text-sky-600 bg-sky-50' },
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-16 px-4">
      {header}

      {/* A. Activity Overview */}
      <section className={panelClass} aria-labelledby="streak-heading" data-testid="streak" data-current={streak.current}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="streak-heading" className="text-base font-bold text-aurora-ink">
              Activity overview
            </h2>
            <p className="text-xs text-aurora-muted mt-0.5">
              {streak.lastActiveOn === null
                ? 'No learning activity has been recorded yet. Complete a roadmap item or skill check to start your streak.'
                : streak.activeToday
                  ? `Active today · ${streak.activeDaysLast30} active day${streak.activeDaysLast30 === 1 ? '' : 's'} in the last 30 days.`
                  : streak.current > 0
                    ? `Last recorded activity on ${formatDate(streak.lastActiveOn)}. Complete an item today to extend your ${streak.current}-day streak.`
                    : `Last recorded activity on ${formatDate(streak.lastActiveOn)}.`}
            </p>
          </div>
          {streak.currentStartedOn && streak.current > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-semibold text-amber-800">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              Streak since {formatDate(streak.currentStartedOn)}
            </span>
          )}
        </div>

        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          {overviewCards.map(({ label, value, Icon, tone }) => (
            <div
              key={label}
              className="flex items-center gap-3 p-3.5 rounded-2xl bg-aurora-canvas/60 border border-aurora-line hover:border-aurora-lavender transition-colors"
            >
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${tone}`}>
                <Icon className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <dt className={labelClass}>{label}</dt>
                <dd className="text-lg font-extrabold text-aurora-ink truncate">{value}</dd>
              </div>
            </div>
          ))}
        </dl>
        <Note testId="activity-note">{note}</Note>
      </section>

      {/* B. Interactive Calendar Activity Heatmap */}
      <section className={panelClass} aria-labelledby="heatmap-heading" data-testid="activity-heatmap">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="heatmap-heading" className="text-base font-bold text-aurora-ink">
              Activity heatmap (UTC)
            </h2>
            <p className="text-xs text-aurora-muted">
              Showing {formatDate(calendarWeeks.start)} – {formatDate(calendarWeeks.end)}. Click any day to inspect activity details.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPeriodOffsetWeeks(w => w + 1);
                setSelectedDate(null);
              }}
              className={quietButton}
              aria-label="Previous 16-week period"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" /> Earlier
            </button>
            <button
              type="button"
              disabled={periodOffsetWeeks === 0}
              onClick={() => {
                setPeriodOffsetWeeks(w => Math.max(0, w - 1));
                setSelectedDate(null);
              }}
              className={`${quietButton} disabled:opacity-40`}
              aria-label="Next 16-week period"
            >
              Recent <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto pb-2">
          <div className="inline-flex items-start gap-2 min-w-max">
            <div className="grid grid-rows-7 gap-1.5 text-[10px] font-semibold text-aurora-muted pr-1 pt-0.5">
              <span>Sun</span>
              <span>Mon</span>
              <span>Tue</span>
              <span>Wed</span>
              <span>Thu</span>
              <span>Fri</span>
              <span>Sat</span>
            </div>
            <div className="flex gap-1.5" role="grid" aria-label="16-week UTC activity calendar">
              {calendarWeeks.weeks.map((week, wi) => (
                <div key={wi} className="grid grid-rows-7 gap-1.5" role="row">
                  {week.map(cell => {
                    const isSelected = selectedDate === cell.date;
                    if (cell.inFuture) {
                      return <div key={cell.date} className="w-4 h-4 rounded-[4px] bg-transparent" aria-hidden="true" />;
                    }
                    const summaryLabel =
                      cell.count === 0
                        ? `${cell.date}: No recorded activity`
                        : `${cell.date}: ${cell.count} recorded activit${cell.count === 1 ? 'y' : 'ies'}`;
                    return (
                      <button
                        key={cell.date}
                        type="button"
                        role="gridcell"
                        aria-label={summaryLabel}
                        title={summaryLabel}
                        onClick={() => setSelectedDate(prev => (prev === cell.date ? null : cell.date))}
                        data-date={cell.date}
                        data-count={cell.count}
                        className={`w-4 h-4 rounded-[4px] border transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aurora-violet ${intensityClass(
                          cell.count,
                          isSelected
                        )}`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-aurora-line/60">
          <div className="flex items-center gap-1.5 text-[11px] text-aurora-muted">
            <span>Less</span>
            <span className="w-3.5 h-3.5 rounded-[3px] bg-slate-100 border border-slate-200 inline-block" />
            <span className="w-3.5 h-3.5 rounded-[3px] bg-emerald-200 border border-emerald-300 inline-block" />
            <span className="w-3.5 h-3.5 rounded-[3px] bg-emerald-400 border border-emerald-500 inline-block" />
            <span className="w-3.5 h-3.5 rounded-[3px] bg-indigo-600 border border-indigo-700 inline-block" />
            <span>More</span>
          </div>

          {selectedDate && (
            <div className="flex flex-wrap items-center gap-2 text-xs" data-testid="selected-heatmap-day">
              <span className="font-semibold text-aurora-ink">{formatDate(selectedDate)}:</span>
              {selectedDayDetails ? (
                <>
                  <span className="text-aurora-muted">
                    {selectedDayDetails.count} activit{selectedDayDetails.count === 1 ? 'y' : 'ies'} (
                    {Object.entries(selectedDayDetails.types)
                      .map(([k, v]) => `${EVENT_META[k]?.shortLabel || k}: ${v}`)
                      .join(', ')}
                    )
                  </span>
                  <button type="button" onClick={() => setSelectedDate(null)} className="text-aurora-violet font-semibold hover:underline">
                    Clear filter
                  </button>
                </>
              ) : (
                <>
                  <span className="text-aurora-muted">No recorded activity on this UTC date.</span>
                  <button type="button" onClick={() => setSelectedDate(null)} className="text-aurora-violet font-semibold hover:underline">
                    Clear
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </section>

      {/* C. Interactive Activity Journey Timeline */}
      <section className={panelClass} aria-labelledby="journey-heading" data-testid="activity-journey">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="journey-heading" className="text-base font-bold text-aurora-ink">
              Interactive activity journey
            </h2>
            <p className="text-xs text-aurora-muted">
              Chronological milestones across your learning roadmap, skill checks, projects, portfolio, and mock interviews.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter journey by activity type">
            {[
              { id: 'all', label: 'All' },
              { id: 'roadmap_item_completed', label: 'Roadmap' },
              { id: 'skill_check_submitted', label: 'Skill Checks' },
              { id: 'practice_project_progress', label: 'Projects' },
              { id: 'portfolio_entry_added', label: 'Portfolio' },
              { id: 'interview_completed', label: 'Interviews' },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={`rounded-full px-3 py-1 text-xs font-semibold border transition-colors ${
                  typeFilter === tab.id
                    ? 'bg-aurora-ink text-white border-aurora-ink'
                    : 'bg-white text-aurora-muted border-aurora-line hover:text-aurora-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredTimeline.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-aurora-line bg-aurora-canvas/40 p-8 text-center space-y-3" data-testid="recent-activity">
            <Award className="w-8 h-8 text-aurora-muted mx-auto" aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-aurora-ink">
                {selectedDate || typeFilter !== 'all'
                  ? 'No matching activity records for this filter'
                  : 'Your activity journey starts here'}
              </p>
              <p className="text-xs text-aurora-muted max-w-md mx-auto">
                Complete a roadmap milestone, pass a skill verification check, log a practice project, or finish a mock interview to see it appear on your timeline.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <Link to="/roadmap" className={quietButton}>
                Open Roadmap
              </Link>
              <Link to="/career-lab?tab=verify" className={quietButton}>
                Take Skill Check
              </Link>
              <Link to="/portfolio" className={quietButton}>
                Add Portfolio Work
              </Link>
            </div>
          </div>
        ) : (
          <ol className="relative border-l-2 border-aurora-line ml-3 pl-6 space-y-4 py-1" data-testid="recent-activity">
            {filteredTimeline.map(event => {
              const meta = EVENT_META[event.type] ?? {
                shortLabel: event.label,
                badgeClass: 'bg-slate-50 text-slate-700 border-slate-200',
                Icon: Briefcase,
              };
              const Icon = meta.Icon;
              return (
                <li key={event.id} className="relative group">
                  <span
                    className="absolute -left-[33px] top-3 w-4 h-4 rounded-full bg-white border-2 border-aurora-violet shadow-sm group-hover:scale-110 transition-transform"
                    aria-hidden="true"
                  />
                  <Link
                    to={event.link}
                    className="block rounded-2xl border border-aurora-line bg-white p-4 shadow-aurora-sm transition-all hover:border-aurora-violet/40 hover:shadow-aurora-md"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}>
                            <Icon className="w-3 h-3" aria-hidden="true" />
                            {meta.shortLabel}
                          </span>
                          <span className="text-[11px] text-aurora-muted">{formatDateTime(event.at)}</span>
                        </div>
                        <p className="text-sm font-bold text-aurora-ink group-hover:text-aurora-violet transition-colors">
                          {event.title}
                        </p>
                        {event.description && event.description !== event.title && (
                          <p className="text-xs text-aurora-muted">{event.description}</p>
                        )}
                        {(event.skill || event.career) && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {event.skill && (
                              <span className="rounded-md bg-aurora-canvas px-2 py-0.5 text-[11px] font-medium text-aurora-ink border border-aurora-line">
                                Skill: {event.skill}
                              </span>
                            )}
                            {event.career && (
                              <span className="rounded-md bg-aurora-canvas px-2 py-0.5 text-[11px] font-medium text-aurora-ink border border-aurora-line">
                                Career: {event.career}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-aurora-violet shrink-0">
                        Open <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
};

export default ActivityWorkspace;
