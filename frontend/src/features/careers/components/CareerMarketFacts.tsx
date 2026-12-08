import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import apiClient from '../../../lib/axios';
import type { CareerMarketEvidence } from '../../careerLab/careerLabApi';
import { ErrorNote, Loading, Note } from '../../../design/aurora/labUi';
import { errorText, formatDate, labelClass, panelClass, quietButton } from '../../../design/aurora/labStyles';

/**
 * What SkillBridge actually knows about the job market for a career, on the Careers page.
 *
 * These sections replace panels that showed invented demand scores, growth rates, salaries and
 * job listings. Each one shows figures only when they come from the market service's sourced
 * records, and otherwise says that the data is unavailable. Nothing here is estimated.
 */

const fetchEvidence = async (careerId: string): Promise<CareerMarketEvidence> => (await apiClient.get(`/careers/${careerId}/market-evidence`)).data.data;

/** Posting counts for one career, or the reason there are none to show. */
export const CareerDemandPanel: React.FC<{ careerId: string; careerTitle: string }> = ({ careerId, careerTitle }) => {
  const evidence = useQuery<CareerMarketEvidence>({ queryKey: ['career-market-evidence', careerId], queryFn: () => fetchEvidence(careerId) });
  return (
    <section className={panelClass} aria-labelledby="career-demand-heading" data-testid="career-demand" data-state={evidence.data?.state ?? ''}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h3 id="career-demand-heading" className="text-base font-bold text-aurora-ink">Job postings for {careerTitle}</h3>
          <p className="text-xs text-aurora-muted">From licensed job-market sources only. Postings describe the market; they say nothing about your own chances.</p>
        </div>
      </div>
      {evidence.isLoading ? (
        <Loading label="Looking up market evidence..." />
      ) : evidence.isError || !evidence.data ? (
        <>
          <ErrorNote message={errorText(evidence.error, 'Market evidence could not be loaded.')} />
          <button type="button" className={quietButton} onClick={() => evidence.refetch()}>Try again</button>
        </>
      ) : evidence.data.usable && evidence.data.evidence ? (
        <div className="space-y-1">
          <p className="text-xl font-extrabold text-aurora-ink">{evidence.data.evidence.distinctPostings} postings</p>
          <p className="text-xs text-aurora-muted">
            {evidence.data.evidence.location}, {evidence.data.evidence.period.from} to {evidence.data.evidence.period.to}, in {evidence.data.evidence.monthsWithPostings} months.
            Source: {evidence.data.evidence.sources.map((s) => `${s.name} (${s.licence})`).join('; ')}.
            {evidence.data.evidence.latestRetrievedAt ? ` Collected ${formatDate(evidence.data.evidence.latestRetrievedAt)}.` : ''}
          </p>
          <p className="text-[11px] text-aurora-muted">{evidence.data.evidence.matchingRule}</p>
        </div>
      ) : (
        <div className="space-y-1">
          <p className="text-sm font-bold text-aurora-ink">Market data unavailable</p>
          <p className="text-xs text-aurora-muted">{evidence.data.detail}</p>
        </div>
      )}
      <Note>No demand score, growth rate or forecast is shown here, because none can be supported without sourced records.</Note>
    </section>
  );
};

/** Where current listings are, instead of an invented feed. */
export const JobListingsPointer: React.FC = () => (
  <section className={panelClass} aria-labelledby="job-listings-heading" data-testid="job-listings-pointer">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="space-y-1">
        <h3 id="job-listings-heading" className="text-base font-bold text-aurora-ink">Job listings</h3>
        <p className="text-xs text-aurora-muted">
          Listings are on the job search page, where each one is scored against your skills and every built-in sample listing is labelled as a sample.
        </p>
      </div>
      <Link to="/job-agent" className={quietButton}>Open job search</Link>
    </div>
    <p className={labelClass}>No listings are shown on this page</p>
  </section>
);
