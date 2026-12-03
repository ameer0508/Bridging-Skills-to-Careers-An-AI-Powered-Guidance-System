import React from 'react';
import { ExternalLink } from 'lucide-react';
import { Badge, Button, buttonClass, cx } from '../../../design/sb';
import { formatJobSalary, formatPostedDate } from './jobFormat';
import { isSampleListing, type OpportunityItem } from './jobTypes';

const MATCH_STATUS_TEXT: Record<string, string> = {
  NO_REQUIREMENTS: 'Not scored: the posting names no skills to compare.',
  NO_CANDIDATE_EVIDENCE: 'Not scored: add skills to your profile to compare.',
};

/** One search result: what it is, where it came from, how it matches, and save / apply / practise. */
export const JobListing: React.FC<{
  opp: OpportunityItem;
  metaSource?: string;
  isSaved: boolean;
  isSaving?: boolean;
  onSave: (opp: OpportunityItem) => void;
  onPractise: (opp: OpportunityItem) => void;
}> = ({ opp, metaSource, isSaved, isSaving, onSave, onPractise }) => {
  const sample = isSampleListing(opp, metaSource);
  const titleId = `job-${opp.externalId}`;
  const score = opp.skillbridgeMatchScore;
  return (
    <li className="rounded-sb-lg border border-sb-line bg-white p-4 sm:p-5" aria-labelledby={titleId} data-testid="job-listing" data-sample={sample ? 'true' : 'false'}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 id={titleId} className="font-sb-heading text-base font-semibold leading-snug text-sb-ink">
            {opp.title}
          </h3>
          <p className="mt-0.5 text-sm text-sb-muted">
            {opp.company}
            {opp.location ? ` · ${opp.location}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {sample ? (
            <Badge tone="warning" testId="job-sample" title="A built-in example, not a real vacancy">
              Sample
            </Badge>
          ) : (
            <Badge testId="job-source">Source: {opp.provider || 'not stated'}</Badge>
          )}
          {opp.remote && <Badge tone="accent">Remote</Badge>}
        </div>
      </div>

      <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <div className="flex gap-1.5">
          <dt className="text-sb-muted">Skill match</dt>
          <dd className="font-semibold text-sb-ink" data-testid="job-match">
            {score === null || score === undefined ? 'Not scored' : `${score}%`}
          </dd>
        </div>
        <div className="flex gap-1.5">
          <dt className="sr-only">Salary</dt>
          <dd className="text-sb-muted">{formatJobSalary(opp.salary)}</dd>
        </div>
        <div className="flex gap-1.5">
          <dt className="sr-only">Posted</dt>
          <dd
            className={cx(opp.freshness?.status === 'old' ? 'text-sb-warning' : 'text-sb-muted')}
            data-testid="job-freshness"
            data-freshness={opp.freshness?.status ?? ''}
            title={opp.freshness?.label}
          >
            {/* A sample listing's date belongs to the demonstration, so no age is shown for it */}
            {opp.freshness ? (opp.freshness.status === 'sample' ? 'Sample listing, no real date' : opp.freshness.label) : formatPostedDate(opp.postedAt)}
          </dd>
        </div>
      </dl>
      {(score === null || score === undefined) && opp.matchStatus && MATCH_STATUS_TEXT[opp.matchStatus] && (
        <p className="mt-1 text-xs text-sb-muted">{MATCH_STATUS_TEXT[opp.matchStatus]}</p>
      )}

      {(opp.matchedSkills?.length > 0 || opp.missingSkills?.length > 0) && (
        <div className="mt-3 space-y-1 text-sm">
          {opp.matchedSkills?.length > 0 && (
            <p className="text-sb-muted">
              <span className="font-semibold text-sb-ink">You have:</span> {opp.matchedSkills.slice(0, 6).join(', ')}
              {opp.matchedSkills.length > 6 ? ` and ${opp.matchedSkills.length - 6} more` : ''}
            </p>
          )}
          {opp.missingSkills?.length > 0 && (
            <p className="text-sb-muted">
              <span className="font-semibold text-sb-ink">Not on your profile:</span> {opp.missingSkills.slice(0, 6).join(', ')}
              {opp.missingSkills.length > 6 ? ` and ${opp.missingSkills.length - 6} more` : ''}
            </p>
          )}
        </div>
      )}

      {opp.description && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-semibold text-sb-accent">Job description</summary>
          <p className="mt-2 whitespace-pre-line text-sb-muted">{opp.description}</p>
        </details>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-sb-line pt-3">
        {isSaved ? (
          <Badge tone="success" testId="job-on-board">
            On your board
          </Badge>
        ) : (
          <Button size="sm" variant="primary" onClick={() => onSave(opp)} disabled={isSaving}>
            {isSaving ? 'Saving…' : 'Save job'}
          </Button>
        )}
        {opp.applicationUrl && (
          <a href={opp.applicationUrl} target="_blank" rel="noopener noreferrer" className={buttonClass('secondary', 'sm', 'gap-1.5')}>
            {sample ? 'Search for similar jobs' : 'Apply on the employer site'}
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        )}
        <Button size="sm" variant="ghost" onClick={() => onPractise(opp)}>
          Practise an interview for this job
        </Button>
      </div>
    </li>
  );
};
