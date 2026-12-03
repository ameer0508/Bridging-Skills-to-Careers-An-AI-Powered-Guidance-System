import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { messageOf } from '../../../lib/collections';
import { useAuthStore } from '../../../store/authStore';
import { Badge, Button, ButtonLink, Card, Dialog, EmptyState, Notice, Page, PageHeader, PageLoading, SkeletonBlock, cx, focusRing, inputClass } from '../../../design/sb';
import { RecordSummary } from '../../user/components/RecordCard';
import { useUserRecord } from '../../user/useUserData';
import { PROFILE_KEY, RECORD_KEY, userApi } from '../../user/userApi';
import { CareerExplanationPanel } from '../aurora/CareerExplanationPanel';
import type { CareerMatchData } from '../aurora/types';
import { useCareerMatches, useReadinessList } from '../careersApi';
import { ScoreButton, ScoreReceiptView } from './ScoreReceipt';
import { WhatIfPanel } from './WhatIfPanel';

type Row = NonNullable<CareerMatchData['breakdown']>[number];

const MATCH_VS_READINESS =
  'Match is how much of this career’s skill list you cover. Readiness is how well your evidence backs it, counting experience, projects and education as well. Neither predicts whether you will be hired.';

/** Splits the per-requirement breakdown into what is evidenced, what needs proof and what is missing. */
const splitRequirements = (m: CareerMatchData) => {
  const rows = m.breakdown ?? [];
  if (rows.length === 0) {
    // Older stored matches carry only the two lists; there is then no "needs proof" split
    return { have: m.matchingSkills.map((s) => ({ skillName: s }) as Partial<Row>), proof: null, missing: m.missingSkills.map((s) => ({ skillName: s }) as Partial<Row>) };
  }
  return {
    have: rows.filter((r) => r.status === 'applied'),
    proof: rows.filter((r) => r.status === 'listed' || r.status === 'inferred'),
    missing: rows.filter((r) => r.status === 'missing'),
  };
};

const RequirementBox: React.FC<{ title: string; hint: string; items: Array<Partial<Row>>; tone: 'success' | 'warning' | 'neutral'; testId: string }> = ({ title, hint, items, tone, testId }) => (
  <div className="rounded-sb border border-sb-line p-4" data-testid={testId} data-count={items.length}>
    <h3 className="flex items-center justify-between gap-2 text-sm font-semibold text-sb-ink">
      {title} <Badge tone={tone}>{items.length}</Badge>
    </h3>
    <p className="mt-0.5 text-xs text-sb-muted">{hint}</p>
    {items.length === 0 ? (
      <p className="mt-2 text-sm text-sb-muted">None.</p>
    ) : (
      <ul className="mt-2 space-y-1.5">
        {items.map((r) => (
          <li key={r.skillName} className="flex flex-wrap items-center gap-1.5 text-sm text-sb-ink">
            <span className="break-words">{r.skillName}</span>
            {r.importance === 'required' && <Badge>Required</Badge>}
            {r.status === 'inferred' && r.matchedVia && <span className="text-xs text-sb-muted">via {r.matchedVia}</span>}
          </li>
        ))}
      </ul>
    )}
  </div>
);

/** Confirms a new target and lists what the student keeps, from GET /users/me/record. */
const TargetDialog: React.FC<{ match: CareerMatchData; onClose: () => void; onDone: (title: string) => void }> = ({ match, onClose, onDone }) => {
  const queryClient = useQueryClient();
  const updateUser = useAuthStore((s) => s.updateUser);
  const record = useUserRecord();
  const title = match.careerId.title;
  const save = useMutation({
    mutationFn: () => userApi.setTarget(match.careerId._id, title),
    onSuccess: (user) => {
      updateUser({ targetCareerId: user?.targetCareerId ?? match.careerId._id, targetRole: user?.targetRole ?? title });
      for (const key of [PROFILE_KEY, RECORD_KEY, ['career-snapshot'], ['careers'], ['readiness'], ['recommendations'], ['next-actions'], ['roadmap'], ['orchestrator']]) {
        queryClient.invalidateQueries({ queryKey: key as readonly unknown[] });
      }
      onDone(title);
    },
  });
  return (
    <Dialog
      title={`Make ${title} your target?`}
      onClose={onClose}
      testId="target-dialog"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Make this my target'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sb-muted">Your readiness, roadmap and next steps will be worked out for {title}. Nothing you have done is lost.</p>
        {record.isLoading ? (
          <SkeletonBlock label="Loading what you keep" lines={3} />
        ) : record.data ? (
          <div className="space-y-2">
            <p className="font-semibold text-sb-ink">You keep</p>
            <RecordSummary record={record.data} compact />
          </div>
        ) : (
          <p className="text-sb-muted">You keep your verified skills, finished tasks, achievements and interview history.</p>
        )}
        {save.isError && (
          <p role="alert" className="text-sb-danger">
            The target could not be saved: {messageOf(save.error, 'please try again.')}
          </p>
        )}
      </div>
    </Dialog>
  );
};

/** Careers: the stored matches ranked on the left, the chosen one explained on the right. */
export const CareersPage: React.FC = () => {
  const user = useAuthStore((s) => s.user);
  const matches = useCareerMatches();
  const readiness = useReadinessList();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [announce, setAnnounce] = useState('');
  const [moved, setMoved] = useState(0);
  const [receiptFor, setReceiptFor] = useState<string | null>(null);
  const detailRef = useRef<HTMLHeadingElement>(null);

  const list = useMemo(() => matches.data?.matches ?? [], [matches.data]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? list.filter((m) => m.careerId.title.toLowerCase().includes(q) || m.careerId.category.toLowerCase().includes(q)) : list;
  }, [list, search]);
  const targetId = user?.targetCareerId ?? null;
  const selected = list.find((m) => m.careerId._id === selectedId) ?? list.find((m) => m.careerId._id === targetId) ?? list[0] ?? null;

  useEffect(() => {
    if (!moved || !detailRef.current) return;
    if (window.matchMedia('(max-width: 1023px)').matches) {
      detailRef.current.scrollIntoView({ block: 'start' });
      detailRef.current.focus({ preventScroll: true });
    }
  }, [moved]);

  if (matches.isLoading) return <PageLoading label="Loading your career matches" />;

  const header = <PageHeader title="Careers" lead="Careers ranked by how much of their skill list your evidence covers. Choose one to see what you have, what needs proof and what is missing." />;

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
  if (!selected) {
    return (
      <Page>
        {header}
        <EmptyState title="No career matches yet" action={<ButtonLink to="/resume" variant="primary">Upload a resume</ButtonLink>}>
          Matches are worked out from the skills in your resume. Upload it and your careers appear here, ranked.
        </EmptyState>
      </Page>
    );
  }

  const rank = (m: CareerMatchData) => list.indexOf(m) + 1;
  const record = readiness.data?.find((r) => r.careerId?._id === selected.careerId._id) ?? null;
  const parts = splitRequirements(selected);
  const isTarget = selected.careerId._id === targetId;

  return (
    <Page testId="careers-page">
      {header}
      <p className="sr-only" role="status" aria-live="polite">
        {announce}
      </p>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <Card padded={false} className="min-w-0 lg:col-span-5">
          <div className="space-y-2 p-4 sm:p-5">
            <h2 className="font-sb-heading text-lg font-semibold">Your matches</h2>
            <label className="relative block">
              <span className="sr-only">Filter careers by title or category</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sb-muted" aria-hidden="true" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter by title or category" className={cx(inputClass, 'pl-9')} />
            </label>
          </div>
          {filtered.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-sb-muted">No matched career fits that filter.</p>
          ) : (
            <ol className="divide-y divide-sb-line border-t border-sb-line" data-testid="career-list">
              {filtered.map((m) => {
                const active = m.careerId._id === selected.careerId._id;
                return (
                  <li key={m.id}>
                    <button
                      type="button"
                      aria-current={active ? 'true' : undefined}
                      onClick={() => {
                        setSelectedId(m.careerId._id);
                        setMoved((n) => n + 1);
                      }}
                      className={cx('flex w-full items-center gap-3 px-4 py-3 text-left sm:px-5', active ? 'bg-sb-accent-soft' : 'hover:bg-sb-page', focusRing, 'focus-visible:ring-inset')}
                    >
                      <span className="w-6 shrink-0 text-sm font-semibold text-sb-muted">{rank(m)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block break-words text-sm font-semibold text-sb-ink">{m.careerId.title}</span>
                        <span className="block text-xs text-sb-muted">
                          {m.careerId.category}
                          {m.careerId._id === targetId ? ' · your target' : ''}
                        </span>
                      </span>
                      <span className="shrink-0 font-sb-heading text-base font-semibold text-sb-ink">{m.matchScore}%</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>

        <section aria-labelledby="career-detail-title" className="min-w-0 space-y-4 rounded-sb-lg border border-sb-line bg-white p-5 sm:p-6 lg:col-span-7" data-testid="career-detail" data-career={selected.careerId._id}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h2 id="career-detail-title" ref={detailRef} tabIndex={-1} className="break-words font-sb-heading text-xl font-semibold text-sb-ink focus:outline-none">
                {selected.careerId.title}
              </h2>
              <p className="text-sm text-sb-muted">{selected.careerId.category}</p>
              {selected.careerId.source?.kind === 'onet' && (
                <p className="mt-1 text-xs text-sb-muted" data-testid="career-source-note">
                  Requirements informed by O*NET-SOC {selected.careerId.source.code} (United States occupational data, CC BY 4.0); a skills baseline, not a measure of hiring demand in India.
                </p>
              )}
            </div>
            {isTarget ? (
              <Badge tone="accent">Your target</Badge>
            ) : (
              <Button variant="primary" onClick={() => setConfirming(true)}>
                Make this my target
              </Button>
            )}
          </div>

          <dl className="grid grid-cols-2 gap-3">
            <div className="rounded-sb border border-sb-line p-4">
              <dt className="text-[13px] font-medium text-sb-muted">Match</dt>
              <dd className="font-sb-heading text-[28px] font-semibold leading-tight">
                <ScoreButton
                  label={`Match ${selected.matchScore}%. Why this score?`}
                  expanded={receiptFor === selected.careerId._id}
                  onClick={() => setReceiptFor(selected.careerId._id)}
                  testId="career-match-why"
                >
                  <span data-testid="career-match">{selected.matchScore}%</span>
                </ScoreButton>
              </dd>
            </div>
            <div className="rounded-sb border border-sb-line p-4">
              <dt className="text-[13px] font-medium text-sb-muted">Readiness</dt>
              <dd className="font-sb-heading text-[28px] font-semibold leading-tight">
                {record ? (
                  <ScoreButton
                    label={`Readiness ${record.overallScore}%. Why this score?`}
                    expanded={receiptFor === selected.careerId._id}
                    onClick={() => setReceiptFor(selected.careerId._id)}
                    testId="career-readiness-why"
                  >
                    <span data-testid="career-readiness">{record.overallScore}%</span>
                  </ScoreButton>
                ) : (
                  <span className="block py-1.5 text-base text-sb-muted" data-testid="career-readiness">
                    Not measured yet
                  </span>
                )}
              </dd>
            </div>
          </dl>
          <p className="text-sm text-sb-muted">{MATCH_VS_READINESS}</p>
          {receiptFor === selected.careerId._id && (
            <ScoreReceiptView careerId={selected.careerId._id} careerTitle={selected.careerId.title} onClose={() => setReceiptFor(null)} />
          )}

          <div className="grid gap-3 md:grid-cols-3">
            <RequirementBox title="You have" hint="Used in a role or project." items={parts.have} tone="success" testId="career-have" />
            {parts.proof && <RequirementBox title="Needs proof" hint="Matched, but only listed or inferred from a related skill." items={parts.proof} tone="warning" testId="career-needs-proof" />}
            <RequirementBox title="Missing" hint="Not in your evidence yet." items={parts.missing} tone="neutral" testId="career-missing" />
          </div>

          <WhatIfPanel key={selected.careerId._id} careerId={selected.careerId._id} missing={parts.missing} needsProof={parts.proof ?? []} />

          <div className="flex flex-wrap gap-2">
            <ButtonLink to="/skills" size="sm">
              Prove a skill
            </ButtonLink>
            <ButtonLink to="/readiness" size="sm" variant="ghost">
              Readiness in detail
            </ButtonLink>
            <ButtonLink to="/career-domains" size="sm" variant="ghost">
              More career domains
            </ButtonLink>
          </div>

          <details className="rounded-sb border border-sb-line px-4 py-3 text-sm">
            <summary className={cx('cursor-pointer rounded-sm font-semibold text-sb-ink', focusRing)}>Explain this match in plain words</summary>
            <div className="mt-3">
              <CareerExplanationPanel careerId={selected.careerId._id} />
            </div>
          </details>
        </section>
      </div>

      {confirming && (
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
