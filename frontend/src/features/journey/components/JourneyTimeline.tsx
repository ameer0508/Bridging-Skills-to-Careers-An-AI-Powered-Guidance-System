import React, { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { CartesianGrid, ComposedChart, Line, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from 'recharts';
import { messageOf } from '../../../lib/collections';
import { Badge, Button, ButtonLink, Card, EmptyState, Notice, SkeletonBlock, formatDate } from '../../../design/sb';
import { EVENT_KIND_TEXT, useJourney, type Journey, type JourneyEvent } from '../journeyApi';

const ACCENT = '#5540f5';
const MUTED = '#475467';
const LINE = '#e4e7ec';

const shortDate = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

const basisText = (j: Journey): string => {
  if (!j.careerTitle) return 'No career to follow yet.';
  if (j.basis === 'target') return `Readiness for your target, ${j.careerTitle}.`;
  if (j.basis === 'closest_match') return `Readiness for your closest match, ${j.careerTitle}. Choose a target to follow that one instead.`;
  return `Readiness for ${j.careerTitle}.`;
};

interface ChartDatum {
  t: number;
  readiness?: number;
  y?: number;
  title?: string;
  kind?: string;
}

const ChartTooltip: React.FC<{ active?: boolean; payload?: Array<{ payload: ChartDatum }> }> = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-md border border-sb-line bg-white px-3 py-2 text-xs text-sb-ink shadow-sm">
      <p className="text-sb-muted">{formatDate(new Date(d.t).toISOString())}</p>
      {typeof d.readiness === 'number' ? <p className="font-semibold">Readiness {d.readiness}%</p> : <p className="font-semibold">{d.title}</p>}
    </div>
  );
};

/** The line of recorded scores with event markers along the bottom. Drawn only from two or more points. */
const JourneyChart: React.FC<{ journey: Journey; height: number }> = ({ journey, height }) => {
  const points = useMemo<ChartDatum[]>(() => journey.points.map((p) => ({ t: new Date(p.at).getTime(), readiness: p.readiness })), [journey.points]);
  const min = points[0].t;
  const max = points[points.length - 1].t;
  // Only events inside the recorded range are marked; all of them are in the list below
  const marks = useMemo<ChartDatum[]>(
    () =>
      journey.events
        .map((e) => ({ t: new Date(e.at).getTime(), y: 0, title: e.title, kind: e.kind }))
        .filter((e) => e.t >= min && e.t <= max),
    [journey.events, min, max]
  );
  const first = journey.points[0];
  const last = journey.points[journey.points.length - 1];
  const summary = `Readiness went from ${first.readiness}% on ${formatDate(first.at)} to ${last.readiness}% on ${formatDate(last.at)}, over ${journey.points.length} recorded scores, with ${marks.length} events marked.`;
  return (
    <figure className="m-0" data-testid="journey-chart">
      <div role="img" aria-label={summary} style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
            <CartesianGrid stroke={LINE} vertical={false} />
            <XAxis dataKey="t" type="number" scale="time" domain={[min, max]} tickFormatter={shortDate} tick={{ fontSize: 11, fill: MUTED }} stroke={LINE} tickLine={false} minTickGap={24} />
            <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={{ fontSize: 11, fill: MUTED }} stroke={LINE} tickLine={false} width={44} unit="%" />
            <Tooltip content={<ChartTooltip />} cursor={{ stroke: LINE }} />
            <Line data={points} dataKey="readiness" type="linear" stroke={ACCENT} strokeWidth={2} dot={{ r: 3, fill: ACCENT, stroke: ACCENT }} activeDot={{ r: 4 }} isAnimationActive={false} />
            <Scatter data={marks} dataKey="y" fill={MUTED} shape="diamond" isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="mt-1 text-xs text-sb-muted">
        Purple line: each recorded readiness score. Grey diamonds on the baseline: things you did, listed below.
      </figcaption>
    </figure>
  );
};

const EventList: React.FC<{ events: JourneyEvent[]; testId: string }> = ({ events, testId }) => (
  <ol className="divide-y divide-sb-line" data-testid={testId}>
    {events.map((e, i) => (
      <li key={`${e.at}-${e.kind}-${i}`} className="flex flex-col gap-1 py-2.5 text-sm sm:flex-row sm:items-start sm:justify-between sm:gap-4" data-kind={e.kind}>
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-2">
            <Badge>{EVENT_KIND_TEXT[e.kind] ?? e.kind}</Badge>
            <span className="text-sb-ink">{e.title}</span>
          </span>
          {e.detail && <span className="mt-0.5 block text-xs text-sb-muted">{e.detail}</span>}
        </span>
        <time dateTime={e.at} className="shrink-0 text-xs text-sb-muted">
          {formatDate(e.at)}
        </time>
      </li>
    ))}
  </ol>
);

/**
 * Readiness over time for one career, from GET /users/me/journey. `compact` (Home) shows a short
 * chart and the latest few events; `full` (Roadmap) shows every event. With fewer than two
 * recorded scores there is no line, only the server's note and the events.
 */
export const JourneyTimeline: React.FC<{ variant: 'compact' | 'full'; careerId?: string | null }> = ({ variant, careerId }) => {
  const journey = useJourney(careerId);
  const [showAll, setShowAll] = useState(false);
  const compact = variant === 'compact';
  const location = useLocation();
  // Home's "See the full journey" lands on /roadmap#journey
  const loaded = journey.isSuccess;
  useEffect(() => {
    if (compact || !loaded || location.hash !== '#journey') return;
    document.getElementById('journey')?.scrollIntoView({ block: 'start' });
  }, [compact, loaded, location.hash]);
  const title = compact ? 'Your journey' : 'Your journey so far';

  if (journey.isLoading) {
    return (
      <Card title={title} testId="journey">
        <SkeletonBlock label="Loading your journey" lines={4} />
      </Card>
    );
  }
  if (journey.isError || !journey.data) {
    return (
      <Card title={title} testId="journey">
        <Notice tone="danger" title="Your journey could not be loaded." action={<Button size="sm" onClick={() => journey.refetch()}>Try again</Button>}>
          {messageOf(journey.error, 'Please try again.')}
        </Notice>
      </Card>
    );
  }

  const j = journey.data;
  const newestFirst = [...j.events].reverse();
  const limit = compact ? 4 : 12;
  const shown = showAll ? newestFirst : newestFirst.slice(0, limit);
  const hasLine = j.points.length >= 2;

  if (!j.careerTitle && j.events.length === 0) {
    return (
      <Card title={title} testId="journey" attrs={{ 'data-basis': j.basis }}>
        <EmptyState title="Nothing recorded yet" action={<ButtonLink to="/resume" variant="primary">Upload a resume</ButtonLink>}>
          Your readiness is recorded each time your evidence changes. Upload a resume to start.
        </EmptyState>
      </Card>
    );
  }

  return (
    <Card
      title={title}
      description={basisText(j)}
      testId="journey"
      attrs={{ 'data-basis': j.basis, 'data-points': j.points.length, id: compact ? undefined : 'journey' }}
      actions={compact ? <ButtonLink to="/roadmap#journey" size="sm" variant="ghost">See the full journey</ButtonLink> : undefined}
    >
      <div className="space-y-4">
        {hasLine ? <JourneyChart journey={j} height={compact ? 160 : 240} /> : null}
        <p className="text-xs text-sb-muted" data-testid="journey-note">
          {j.note}
        </p>
        {j.events.length === 0 ? (
          <p className="text-sm text-sb-muted">No dated events yet. Finishing a roadmap task, passing a skill check or completing an interview adds one.</p>
        ) : (
          <div>
            <h3 className="text-sm font-semibold text-sb-ink">{compact ? 'Latest events' : 'Events, newest first'}</h3>
            <EventList events={shown} testId="journey-events" />
            {!compact && newestFirst.length > limit && (
              <Button size="sm" variant="ghost" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll}>
                {showAll ? 'Show fewer' : `Show all ${newestFirst.length} events`}
              </Button>
            )}
          </div>
        )}
      </div>
    </Card>
  );
};
