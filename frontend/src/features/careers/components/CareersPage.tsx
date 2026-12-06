import React, { useEffect, useMemo, useRef, useState } from 'react';
import { messageOf } from '../../../lib/collections';
import { useAuthStore } from '../../../store/authStore';
import { Badge, Button, ButtonLink, EmptyState, Notice, Page, PageHeader, PageLoading } from '../../../design/sb';
import { isInDomain } from '../../onboarding/careerDomains';
import type { CareerMatchData } from '../aurora/types';
import { useCareerCatalog, useCareerMatches, useReadinessList } from '../careersApi';
import { CareerDetail } from './CareerDetail';
import { CareerList, type CareerGroup, type CareerRow } from './CareerList';
import { TargetDialog } from './TargetDialog';

const LEAD = 'Your target career first, then the careers in your domain and the rest, each with how much of its skill list your evidence covers.';

/** Careers: the target pinned first, then the domain's careers and the rest; the chosen one explained on the right. */
export const CareersPage: React.FC = () => {
  const user = useAuthStore((s) => s.user);
  const matches = useCareerMatches();
  const readiness = useReadinessList();
  const targetId = user?.targetCareerId ?? null;
  const catalog = useCareerCatalog(Boolean(targetId));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [announce, setAnnounce] = useState('');
  const [moved, setMoved] = useState(0);
  const detailRef = useRef<HTMLHeadingElement>(null);

  const list = useMemo(() => matches.data?.matches ?? [], [matches.data]);
  const top = list[0] ?? null;
  const targetMatch = list.find((m) => m.careerId._id === targetId) ?? null;
  const targetCareer = catalog.data?.find((c) => c.id === targetId) ?? null;
  const targetTitle = targetMatch?.careerId.title ?? targetCareer?.title ?? user?.targetRole ?? 'Your target career';

  const groups = useMemo<CareerGroup[]>(() => {
    const toRow = (m: CareerMatchData): CareerRow => ({ id: m.careerId._id, title: m.careerId.title, category: m.careerId.category, matchScore: m.matchScore, rank: list.indexOf(m) + 1 });
    const q = search.trim().toLowerCase();
    const fits = (r: CareerRow) => !q || r.title.toLowerCase().includes(q) || r.category.toLowerCase().includes(q);
    const domain = user?.primaryCareerDomain;
    const others = list.filter((m) => m.careerId._id !== targetId);
    const targetRow: CareerRow | null = targetId
      ? targetMatch
        ? toRow(targetMatch)
        : { id: targetId, title: targetTitle, category: targetCareer?.category ?? '', matchScore: null, rank: null }
      : null;
    const result: CareerGroup[] = targetRow ? [{ title: 'Your target', rows: [targetRow] }] : [];
    if (domain) {
      result.push({ title: 'In your domain', rows: others.filter((m) => isInDomain(m.careerId.domain, domain)).map(toRow) });
      result.push({ title: 'Other careers', rows: others.filter((m) => !isInDomain(m.careerId.domain, domain)).map(toRow) });
    } else {
      result.push({ title: targetRow ? 'Other careers' : 'Your matches', rows: others.map(toRow) });
    }
    return result.map((g) => ({ ...g, rows: g.rows.filter(fits) }));
  }, [list, search, targetId, targetMatch, targetCareer, targetTitle, user?.primaryCareerDomain]);

  useEffect(() => {
    if (!moved || !detailRef.current) return;
    if (window.matchMedia('(max-width: 1023px)').matches) {
      detailRef.current.scrollIntoView({ block: 'start' });
      detailRef.current.focus({ preventScroll: true });
    }
  }, [moved]);

  if (matches.isLoading) return <PageLoading label="Loading your career matches" />;

  const header = <PageHeader title="Careers" lead={LEAD} />;

  if (matches.isError) {
    return (
      <Page>
        {header}
        <Notice tone="danger" title="Your career matches could not be loaded." action={<Button size="sm" onClick={() => matches.refetch()}>Try again</Button>}>
          {messageOf(matches.error, 'Please try again.')}
        </Notice>
      </Page>
    );
  }
  if (list.length === 0) {
    return (
      <Page>
        {header}
        <EmptyState title="No career matches yet" action={<ButtonLink to="/resume" variant="primary">Upload a resume</ButtonLink>}>
          {targetId ? `Your target is ${targetTitle}. ` : ''}Matches are worked out from the skills in your resume. Upload it and your careers appear here, ranked.
        </EmptyState>
      </Page>
    );
  }

  const selectedKey = selectedId ?? targetId ?? top?.careerId._id ?? '';
  const selected = list.find((m) => m.careerId._id === selectedKey) ?? null;
  const select = (careerId: string) => {
    setSelectedId(careerId);
    setMoved((n) => n + 1);
  };

  return (
    <Page testId="careers-page">
      {header}
      <p className="sr-only" role="status" aria-live="polite">
        {announce}
      </p>

      {targetId && top && top.careerId._id !== targetId && (
        <Notice testId="closest-match-note" action={<Button size="sm" onClick={() => select(top.careerId._id)}>View {top.careerId.title}</Button>}>
          You chose {targetTitle}. By your resume, your closest match is {top.careerId.title} ({top.matchScore}%).
        </Notice>
      )}
      {!targetId && top && (
        <Notice title="Choose your target career" testId="choose-target-prompt">
          {user?.primaryCareerDomain ? `You chose ${user.primaryCareerDomain} but no target career yet. ` : ''}
          Until you choose one, Home, Roadmap, Interview prep and Jobs use your closest match, {top.careerId.title}. Pick a career below and press “Make this my target”.
        </Notice>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <CareerList groups={groups} selectedId={selectedKey} search={search} onSearch={setSearch} onSelect={select} />

        {selected ? (
          <CareerDetail
            key={selected.careerId._id}
            match={selected}
            record={readiness.data?.find((r) => r.careerId?._id === selected.careerId._id) ?? null}
            isTarget={selected.careerId._id === targetId}
            onMakeTarget={() => setConfirming(true)}
            headingRef={detailRef}
          />
        ) : (
          <section aria-labelledby="career-detail-title" className="min-w-0 space-y-3 rounded-sb-lg border border-sb-line bg-white p-5 sm:p-6 lg:col-span-7" data-testid="career-detail" data-career={selectedKey}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <h2 id="career-detail-title" ref={detailRef} tabIndex={-1} className="break-words font-sb-heading text-xl font-semibold text-sb-ink focus:outline-none">
                {targetTitle}
              </h2>
              <Badge tone="accent">Your target</Badge>
            </div>
            <p className="text-sm text-sb-muted">
              No match is stored for this career: your evidence covers little or none of its skill list yet.
            </p>
            <ButtonLink to="/roadmap" size="sm">
              Open your roadmap
            </ButtonLink>
          </section>
        )}
      </div>

      {confirming && selected && (
        <TargetDialog
          match={selected}
          onClose={() => setConfirming(false)}
          onDone={(title) => {
            setConfirming(false);
            setAnnounce(`${title} is now your target.`);
          }}
        />
      )}
    </Page>
  );
};

export default CareersPage;
