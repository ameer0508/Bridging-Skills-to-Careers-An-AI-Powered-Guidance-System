import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { messageOf } from '../../../lib/collections';
import { Badge, Button, Notice, PHONE_QUERY, Sheet, SkeletonBlock, cx, focusRing, formatDate, useMediaQuery } from '../../../design/sb';
import { useScoreReceipt, type ReceiptPenalty, type ScoreReceipt } from '../receiptApi';

const STATUS_TEXT: Record<string, string> = {
  applied: 'Used',
  listed: 'Listed',
  inferred: 'Inferred',
  missing: 'Missing',
};
const STATUS_TONE: Record<string, 'success' | 'warning' | 'neutral'> = { applied: 'success', listed: 'warning', inferred: 'warning', missing: 'neutral' };
const EXPERIENCE_TEXT: Record<string, string> = { work: 'Work', project: 'Project (half)', none: 'None' };
const DIMENSION_TEXT: Record<string, string> = {
  'Technical Skills': 'Skills',
  'Professional Experience': 'Experience',
  'Project Portfolio': 'Projects',
  'Education & Certifications': 'Education',
};

const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, ''));

const Working: React.FC<{ children: React.ReactNode; testId?: string }> = ({ children, testId }) => (
  <p className="break-words rounded-md bg-sb-page px-3 py-2 font-mono text-[12.5px] leading-relaxed text-sb-ink" data-testid={testId}>
    {children}
  </p>
);

const Section: React.FC<{ id: string; title: string; score: number; children: React.ReactNode; testId: string }> = ({ id, title, score, children, testId }) => (
  <section aria-labelledby={id} className="space-y-4 border-t border-dashed border-sb-line-strong pt-5 first:border-t-0 first:pt-0" data-testid={testId}>
    <h3 id={id} className="flex items-baseline justify-between gap-3 font-sb-heading text-base font-semibold text-sb-ink">
      {title}
      <span className="text-2xl">{score}%</span>
    </h3>
    {children}
  </section>
);

const PenaltyLine: React.FC<{ penalty: ReceiptPenalty }> = ({ penalty }) => (
  <p className="text-sm text-sb-muted">
    <span className="font-semibold text-sb-ink">Penalty for missing required skills:</span>{' '}
    {penalty.requiredTotal === 0
      ? 'this career lists no required skills, so none.'
      : `${num(penalty.rate)} × ${penalty.requiredMissing} missing ÷ ${penalty.requiredTotal} required = ${num(penalty.value)}${penalty.requiredMissing === 0 ? ' (none missing)' : ''}.`}
  </p>
);

const EDUCATION_SOURCE_TEXT: Record<string, string> = {
  profile: 'From the Education form on your profile.',
  resume: 'Read from your resume. You can correct it in the Education form on your profile.',
  none: 'No education is recorded, so this part scores 0.',
};

/** The receipt itself: the match working, then the readiness working, then the note. */
export const ScoreReceiptBody: React.FC<{ receipt: ScoreReceipt }> = ({ receipt }) => {
  const { match, readiness, stored } = receipt;
  const edu = readiness.education;
  const pending =
    (stored.matchScore !== null && stored.matchScore !== match.score) || (stored.readinessScore !== null && stored.readinessScore !== readiness.score);
  return (
    <div className="space-y-6" data-testid="score-receipt">
      <p className="text-xs text-sb-muted">
        Worked out {formatDate(receipt.computedAt)} from your stored evidence{receipt.scoringVersion ? ` · scoring ${receipt.scoringVersion}` : ''}.
      </p>
      {pending && (
        <Notice tone="info" testId="receipt-pending">
          The saved scores (match {stored.matchScore ?? '–'}%, readiness {stored.readinessScore ?? '–'}%) were calculated before your latest change. A recalculation is pending; the
          figures below are worked out now.
        </Notice>
      )}

      <Section id="receipt-match" title="Match" score={match.score} testId="receipt-match">
        <Working>{match.formula}</Working>
        <div className="-mx-1 overflow-x-auto px-1">
          <table className="w-full min-w-[520px] border-collapse text-left text-sm">
            <caption className="sr-only">Points for each requirement of {receipt.careerTitle}</caption>
            <thead>
              <tr className="border-b border-sb-line text-xs text-sb-muted">
                <th scope="col" className="py-2 pr-2 font-medium">
                  Skill
                </th>
                <th scope="col" className="px-2 py-2 font-medium">
                  Importance
                </th>
                <th scope="col" className="px-2 py-2 text-right font-medium">
                  Possible
                </th>
                <th scope="col" className="px-2 py-2 font-medium">
                  Status
                </th>
                <th scope="col" className="px-2 py-2 text-right font-medium">
                  Credit
                </th>
                <th scope="col" className="py-2 pl-2 text-right font-medium">
                  Earned
                </th>
              </tr>
            </thead>
            <tbody>
              {match.lines.map((l) => (
                <React.Fragment key={l.skillName}>
                  <tr className="align-top" data-testid="receipt-line" data-status={l.status}>
                    <th scope="row" className="pr-2 pt-2.5 font-semibold text-sb-ink">
                      {l.skillName}
                    </th>
                    <td className="px-2 pt-2.5 capitalize text-sb-muted">{l.importance.replace(/_/g, ' ')}</td>
                    <td className="px-2 pt-2.5 text-right tabular-nums">{num(l.pointsPossible)}</td>
                    <td className="px-2 pt-2.5">
                      <Badge tone={STATUS_TONE[l.status] ?? 'neutral'}>{STATUS_TEXT[l.status] ?? l.status}</Badge>
                    </td>
                    <td className="px-2 pt-2.5 text-right tabular-nums">{num(l.credit)}</td>
                    <td className="pl-2 pt-2.5 text-right font-semibold tabular-nums">{num(l.pointsEarned)}</td>
                  </tr>
                  <tr className="border-b border-sb-line">
                    <td colSpan={6} className="pb-2.5 pt-1 font-mono text-[12px] text-sb-muted">
                      {l.working}
                    </td>
                  </tr>
                </React.Fragment>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={2} className="pt-2.5 text-left font-semibold">
                  Total
                </th>
                <td className="px-2 pt-2.5 text-right tabular-nums">{num(match.pointsPossible)}</td>
                <td colSpan={2} />
                <td className="pl-2 pt-2.5 text-right font-semibold tabular-nums">{num(match.pointsEarned)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <PenaltyLine penalty={match.penalty} />
        <Working testId="receipt-match-working">{match.working}</Working>
      </Section>

      <Section id="receipt-readiness" title="Readiness" score={readiness.score} testId="receipt-readiness">
        {readiness.tier && <Badge>{readiness.tier}</Badge>}
        <Working>{readiness.formula}</Working>

        <div>
          <h4 className="text-sm font-semibold text-sb-ink">The four dimensions</h4>
          <p className="text-xs text-sb-muted">Each bar is the dimension&apos;s score × its weight; the lighter track is the most it can add.</p>
          <ul className="mt-3 space-y-3.5" data-testid="receipt-dimensions">
            {readiness.dimensions.map((d) => (
              <li key={d.name}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                  <span className="font-semibold text-sb-ink">{DIMENSION_TEXT[d.name] ?? d.name}</span>
                  <span className="font-mono text-[12.5px] text-sb-muted">
                    {d.score} × {num(d.weight)} = <span className="font-semibold text-sb-ink">{num(d.contribution)}</span>
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full rounded-full bg-sb-page" aria-hidden="true">
                  <div className="h-2 rounded-full bg-sb-accent-soft ring-1 ring-inset ring-violet-200" style={{ width: `${Math.min(100, d.weight * 100)}%` }}>
                    <div className="h-2 rounded-full bg-sb-accent" style={{ width: `${d.weight > 0 ? Math.min(100, (d.contribution / (d.weight * 100)) * 100) : 0}%` }} />
                  </div>
                </div>
                {d.detail && <p className="mt-1 text-xs text-sb-muted">{d.detail}</p>}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-sb-muted">
            Sum of contributions: <span className="font-semibold text-sb-ink">{num(readiness.weightedSum)}</span>
          </p>
        </div>

        {readiness.lines.length > 0 && (
          <div>
            <h4 className="text-sm font-semibold text-sb-ink">Each requirement</h4>
            <div className="-mx-1 mt-2 overflow-x-auto px-1">
              <table className="w-full min-w-[480px] border-collapse text-left text-sm">
                <caption className="sr-only">How each requirement counts towards readiness</caption>
                <thead>
                  <tr className="border-b border-sb-line text-xs text-sb-muted">
                    <th scope="col" className="py-2 pr-2 font-medium">
                      Skill
                    </th>
                    <th scope="col" className="px-2 py-2 text-right font-medium">
                      Credit
                    </th>
                    <th scope="col" className="px-2 py-2 font-medium">
                      Experience
                    </th>
                    <th scope="col" className="px-2 py-2 font-medium">
                      Project
                    </th>
                    <th scope="col" className="py-2 pl-2 font-medium">
                      Certified
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {readiness.lines.map((l) => (
                    <tr key={l.skillName} className="border-b border-sb-line">
                      <th scope="row" className="py-2 pr-2 font-semibold text-sb-ink">
                        {l.skillName}
                        {l.inferredFrom && <span className="block text-xs font-normal text-sb-muted">via {l.inferredFrom}</span>}
                      </th>
                      <td className="px-2 py-2 text-right tabular-nums">{num(l.credit)}</td>
                      <td className="px-2 py-2 text-sb-muted">{EXPERIENCE_TEXT[l.experience] ?? l.experience}</td>
                      <td className="px-2 py-2 text-sb-muted">{l.project ? 'Yes' : 'No'}</td>
                      <td className="py-2 pl-2 text-sb-muted">{l.certified ? 'Yes' : 'No'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {readiness.rules && readiness.rules.experienceLevel === 'entry' && (
              <p className="mt-2 text-xs text-sb-muted">
                At entry level, a skill used only in a project counts towards experience at {Math.round(readiness.rules.fresherProjectExperienceCredit * 100)}% of the credit work earns.
              </p>
            )}
          </div>
        )}

        <div className="rounded-sb border border-sb-line p-4" data-testid="receipt-education" data-source={edu.source}>
          <h4 className="text-sm font-semibold text-sb-ink">Education record</h4>
          <p className="mt-0.5 text-sm text-sb-muted">{EDUCATION_SOURCE_TEXT[edu.source] ?? ''}</p>
          {edu.source === 'none' ? (
            <Link to="/resume#education" className={cx('mt-2 inline-block rounded-sm text-sm font-semibold text-sb-accent underline-offset-2 hover:underline', focusRing)}>
              Add your education
            </Link>
          ) : (
            <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-sb-muted">Degree</dt>
                <dd className="text-sb-ink">{edu.degree || 'Not stated'}</dd>
              </div>
              <div>
                <dt className="text-xs text-sb-muted">Branch</dt>
                <dd className="text-sb-ink">
                  {edu.branch || 'Not stated'}
                  {edu.branch ? <span className="text-sb-muted">{edu.relevantBranch ? ' · relevant' : ' · not counted as relevant'}</span> : null}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-sb-muted">Grade</dt>
                <dd className="text-sb-ink">
                  {edu.grade ?? 'Not stated'}
                  <span className="text-sb-muted"> · credit {num(edu.gradeCredit)}</span>
                </dd>
              </div>
            </dl>
          )}
          <div className="mt-3">
            <Working>{edu.working}</Working>
          </div>
        </div>

        <PenaltyLine penalty={readiness.penalty} />
        <Working testId="receipt-readiness-working">{readiness.working}</Working>
      </Section>
    </div>
  );
};

/** Loads the receipt and shows it, or a skeleton, or what went wrong. */
const ReceiptContent: React.FC<{ careerId: string }> = ({ careerId }) => {
  const receipt = useScoreReceipt(careerId, true);
  if (receipt.isLoading) return <SkeletonBlock label="Working out your scores" lines={8} />;
  if (receipt.isError || !receipt.data) {
    return (
      <Notice tone="danger" title="The receipt could not be loaded." action={<Button size="sm" onClick={() => receipt.refetch()}>Try again</Button>}>
        {messageOf(receipt.error, 'Please try again.')}
      </Notice>
    );
  }
  return <ScoreReceiptBody receipt={receipt.data} />;
};

const NOTE_FALLBACK = 'Worked out from your stored evidence. It describes your evidence; it does not predict hiring.';

/**
 * "Why this score?" for one career: a side sheet on tablets and desktops, a section in the page on
 * phones (rendered where this component is placed). Mount it only while open.
 */
export const ScoreReceiptView: React.FC<{ careerId: string; careerTitle: string; onClose: () => void }> = ({ careerId, careerTitle, onClose }) => {
  const isPhone = useMediaQuery(PHONE_QUERY);
  const receipt = useScoreReceipt(careerId, true);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const note = receipt.data?.note ?? NOTE_FALLBACK;

  useEffect(() => {
    if (!isPhone || !headingRef.current) return;
    headingRef.current.scrollIntoView({ block: 'start' });
    headingRef.current.focus({ preventScroll: true });
  }, [isPhone]);

  if (isPhone) {
    return (
      <section aria-labelledby="receipt-inline-title" className="space-y-4 rounded-sb-lg border border-sb-line bg-white p-5" data-testid="receipt-inline">
        <div className="flex items-start justify-between gap-3">
          <h2 id="receipt-inline-title" ref={headingRef} tabIndex={-1} className="font-sb-heading text-lg font-semibold text-sb-ink focus:outline-none">
            Why this score? <span className="block text-sm font-normal text-sb-muted">{careerTitle}</span>
          </h2>
          <Button size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
        <ReceiptContent careerId={careerId} />
        <p className="border-t border-sb-line pt-3 text-xs text-sb-muted">{note}</p>
      </section>
    );
  }
  return (
    <Sheet title="Why this score?" description={careerTitle} onClose={onClose} footer={note} testId="receipt-sheet">
      <ReceiptContent careerId={careerId} />
    </Sheet>
  );
};

/** A score that opens its receipt: the figure itself is the button. */
export const ScoreButton: React.FC<{ label: string; onClick: () => void; expanded?: boolean; children: React.ReactNode; className?: string; testId?: string }> = ({
  label,
  onClick,
  expanded,
  children,
  className,
  testId,
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-expanded={expanded}
    aria-label={label}
    className={cx('group inline-flex flex-col items-start rounded-md text-left', focusRing, className)}
    data-testid={testId}
  >
    <span>{children}</span>
    <span className="font-sb-body text-xs font-semibold text-sb-accent underline-offset-2 group-hover:underline">Why this score?</span>
  </button>
);
