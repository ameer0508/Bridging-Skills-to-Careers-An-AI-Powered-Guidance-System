import React, { useState } from 'react';
import { Badge, Button, ButtonLink, cx, focusRing } from '../../../design/sb';
import type { ReadinessRecord } from '../../../lib/readiness';
import { CareerExplanationPanel } from '../aurora/CareerExplanationPanel';
import type { CareerMatchData } from '../aurora/types';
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

/** The chosen career explained: match and readiness, what is evidenced, what needs proof and what is missing. */
export const CareerDetail: React.FC<{
  match: CareerMatchData;
  record: ReadinessRecord | null;
  isTarget: boolean;
  onMakeTarget: () => void;
  headingRef: React.Ref<HTMLHeadingElement>;
}> = ({ match, record, isTarget, onMakeTarget, headingRef }) => {
  const [receiptFor, setReceiptFor] = useState<string | null>(null);
  const parts = splitRequirements(match);
  return (
    <section aria-labelledby="career-detail-title" className="min-w-0 space-y-4 rounded-sb-lg border border-sb-line bg-white p-5 sm:p-6 lg:col-span-7" data-testid="career-detail" data-career={match.careerId._id}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 id="career-detail-title" ref={headingRef} tabIndex={-1} className="break-words font-sb-heading text-xl font-semibold text-sb-ink focus:outline-none">
            {match.careerId.title}
          </h2>
          <p className="text-sm text-sb-muted">{match.careerId.category}</p>
          {match.careerId.source?.kind === 'onet' && (
            <p className="mt-1 text-xs text-sb-muted" data-testid="career-source-note">
              Requirements informed by O*NET-SOC {match.careerId.source.code} (United States occupational data, CC BY 4.0); a skills baseline, not a measure of hiring demand in India.
            </p>
          )}
        </div>
        {isTarget ? (
          <Badge tone="accent">Your target</Badge>
        ) : (
          <Button variant="primary" onClick={onMakeTarget}>
            Make this my target
          </Button>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-3">
        <div className="rounded-sb border border-sb-line p-4">
          <dt className="text-[13px] font-medium text-sb-muted">Match</dt>
          <dd className="font-sb-heading text-[28px] font-semibold leading-tight">
            <ScoreButton
              label={`Match ${match.matchScore}%. Why this score?`}
              expanded={receiptFor === match.careerId._id}
              onClick={() => setReceiptFor(match.careerId._id)}
              testId="career-match-why"
            >
              <span data-testid="career-match">{match.matchScore}%</span>
            </ScoreButton>
          </dd>
        </div>
        <div className="rounded-sb border border-sb-line p-4">
          <dt className="text-[13px] font-medium text-sb-muted">Readiness</dt>
          <dd className="font-sb-heading text-[28px] font-semibold leading-tight">
            {record ? (
              <ScoreButton
                label={`Readiness ${record.overallScore}%. Why this score?`}
                expanded={receiptFor === match.careerId._id}
                onClick={() => setReceiptFor(match.careerId._id)}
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
      {receiptFor === match.careerId._id && (
        <ScoreReceiptView careerId={match.careerId._id} careerTitle={match.careerId.title} onClose={() => setReceiptFor(null)} />
      )}

      <div className="grid gap-3 md:grid-cols-3">
        <RequirementBox title="You have" hint="Used in a role or project." items={parts.have} tone="success" testId="career-have" />
        {parts.proof && <RequirementBox title="Needs proof" hint="Matched, but only listed or inferred from a related skill." items={parts.proof} tone="warning" testId="career-needs-proof" />}
        <RequirementBox title="Missing" hint="Not in your evidence yet." items={parts.missing} tone="neutral" testId="career-missing" />
      </div>

      <WhatIfPanel key={match.careerId._id} careerId={match.careerId._id} missing={parts.missing} needsProof={parts.proof ?? []} />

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
          <CareerExplanationPanel careerId={match.careerId._id} />
        </div>
      </details>
    </section>
  );
};
