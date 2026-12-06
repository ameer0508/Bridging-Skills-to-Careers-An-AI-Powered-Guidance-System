import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import apiClient from '../../../lib/axios';
import { messageOf } from '../../../lib/collections';
import {
  PROOF_EXPLAINED,
  PROOF_LABEL,
  PROOF_TONE,
  evidenceSource,
  evidenceSources,
  flattenSkills,
  proofCounts,
  proofLevel,
  type ProofLevel,
  type SkillWithEvidence,
} from '../../../lib/proof';
import { careerLabApi, type AssessmentOverview } from '../../careerLab/careerLabApi';
import { Badge, Button, ButtonLink, Card, EmptyState, Notice, Page, PageHeader, PageLoading, TabPanel, Tabs, cx, focusRing, formatDate, inputClass } from '../../../design/sb';

type Filter = 'all' | ProofLevel;

interface SkillsPayload {
  categories?: Record<string, SkillWithEvidence[]>;
  totalSkills: number;
}

const ORDER: Record<ProofLevel, number> = { verified: 0, used: 1, listed: 2 };
const keyOf = (s: SkillWithEvidence) => s.id ?? s.skillId ?? s.name;

/** The "Prove <skill>" panel: what backs the skill now and the ways to prove it. */
const ProvePanel: React.FC<{ skill: SkillWithEvidence; checks: AssessmentOverview | undefined; checksError: boolean; headingRef: React.RefObject<HTMLHeadingElement | null>; panelId: string }> = ({
  skill,
  checks,
  checksError,
  headingRef,
  panelId,
}) => {
  const level = proofLevel(skill.evidences);
  const check = checks?.skills.find((c) => c.skill.toLowerCase() === skill.name.toLowerCase());
  const evidence = (skill.evidences ?? []).filter((e) => !e.duplicateOf);

  return (
    <section id={panelId} aria-labelledby={`${panelId}-title`} className="rounded-sb-lg border border-sb-line bg-white p-5 sm:p-6" data-testid="prove-panel">
      <h2 id={`${panelId}-title`} ref={headingRef} tabIndex={-1} className="font-sb-heading text-lg font-semibold text-sb-ink focus:outline-none">
        Prove {skill.name}
      </h2>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Badge tone={PROOF_TONE[level]}>{PROOF_LABEL[level]}</Badge>
        {skill.category && <span className="text-xs text-sb-muted">{skill.category}</span>}
      </div>
      <p className="mt-2 text-sm text-sb-muted">{PROOF_EXPLAINED[level]}</p>

      <h3 className="mt-5 text-sm font-semibold text-sb-ink">Evidence on record</h3>
      {evidence.length === 0 ? (
        <p className="mt-1 text-sm text-sb-muted">No evidence is stored for this skill.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {evidence.map((e, i) => (
            <li key={`${e.sourceType}-${i}`} className="rounded-[10px] border border-sb-line px-3 py-2 text-sm">
              <span className="font-medium text-sb-ink">{evidenceSource(e) || e.sourceType}</span>
              {e.description && evidenceSource(e) !== e.description && <span className="block text-xs text-sb-muted">{e.description}</span>}
              {formatDate(e.observedAt) && <span className="block text-xs text-sb-muted">Last shown {formatDate(e.observedAt)}</span>}
            </li>
          ))}
        </ul>
      )}

      <h3 className="mt-5 text-sm font-semibold text-sb-ink">{level === 'verified' ? 'More ways to back it up' : 'Ways to prove it'}</h3>
      <ol className="mt-2 space-y-3">
        <li className="rounded-[10px] border border-sb-line p-3">
          <p className="text-sm font-semibold text-sb-ink">Take the skill check</p>
          {checksError ? (
            <p className="mt-1 text-sm text-sb-muted">The list of skill checks could not be loaded.</p>
          ) : !checks ? (
            <p className="mt-1 text-sm text-sb-muted">Looking for a skill check…</p>
          ) : !check ? (
            <p className="mt-1 text-sm text-sb-muted">There is no skill check for {skill.name} yet.</p>
          ) : check.verified ? (
            <p className="mt-1 text-sm text-sb-success">Passed{formatDate(check.verifiedAt) ? ` on ${formatDate(check.verifiedAt)}` : ''}.</p>
          ) : (
            <>
              <p className="mt-1 text-sm text-sb-muted">
                {check.questionCount} questions, pass mark {check.passMark}. Passing marks the skill as verified.
                {check.attemptsRemaining === 0 ? ' No attempts left today.' : ''}
              </p>
              <div className="mt-2">
                <ButtonLink to="/career-lab?tab=verify" variant="primary" size="sm">
                  {check.inProgressAttemptId ? 'Continue the skill check' : 'Take the skill check'}
                </ButtonLink>
              </div>
            </>
          )}
        </li>
        <li className="rounded-[10px] border border-sb-line p-3">
          <p className="text-sm font-semibold text-sb-ink">Link a public GitHub repository</p>
          <p className="mt-1 text-sm text-sb-muted">Add the repository to a portfolio entry. SkillBridge reads its languages and verifies the skills its code shows.</p>
          <div className="mt-2">
            <ButtonLink to="/portfolio" size="sm">
              Open Portfolio
            </ButtonLink>
          </div>
        </li>
        <li className="rounded-[10px] border border-sb-line p-3">
          <p className="text-sm font-semibold text-sb-ink">Add it to a resume project</p>
          <p className="mt-1 text-sm text-sb-muted">Describe where you used {skill.name} in a project on your resume, then upload the new version. That counts as used, not verified.</p>
          <div className="mt-2">
            <ButtonLink to="/resume" size="sm" variant="ghost">
              Update your resume
            </ButtonLink>
          </div>
        </li>
      </ol>
    </section>
  );
};

/** Skills: one table of the student's skills, how well each is proven, and how to prove it. */
export const SkillsPage: React.FC = () => {
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const panelId = useId().replace(/:/g, '');

  const skills = useQuery<SkillsPayload>({ queryKey: ['skills', 'me'], queryFn: async () => (await apiClient.get('/skills/me')).data.data });
  const checks = useQuery<AssessmentOverview>({ queryKey: ['career-lab', 'assessments'], queryFn: careerLabApi.assessments });

  const all = useMemo(
    () => flattenSkills(skills.data).sort((a, b) => ORDER[proofLevel(a.evidences)] - ORDER[proofLevel(b.evidences)] || a.name.localeCompare(b.name)),
    [skills.data]
  );
  const counts = useMemo(() => proofCounts(all), [all]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter(
      (s) => (filter === 'all' || proofLevel(s.evidences) === filter) && (!q || s.name.toLowerCase().includes(q) || (s.aliases ?? []).some((a) => a.toLowerCase().includes(q)))
    );
  }, [all, filter, query]);
  const selected = all.find((s) => keyOf(s) === selectedKey) ?? null;

  // On a phone the panel sits below the table, so move to it when a skill is chosen
  const [announceSelect, setAnnounceSelect] = useState(0);
  useEffect(() => {
    if (!announceSelect || !headingRef.current) return;
    if (window.matchMedia('(max-width: 1023px)').matches) {
      headingRef.current.scrollIntoView({ block: 'start' });
      headingRef.current.focus({ preventScroll: true });
    }
  }, [announceSelect]);

  if (skills.isLoading) return <PageLoading label="Loading your skills" />;

  const header = <PageHeader title="Skills" lead="Every skill on your profile and how well it is proven. Choose a skill to see the ways to prove it." />;

  if (skills.isError) {
    return (
      <Page>
        {header}
        <Notice tone="danger" title="Your skills could not be loaded." action={<Button size="sm" onClick={() => skills.refetch()}>Try again</Button>}>
          {messageOf(skills.error, 'Please try again.')}
        </Notice>
      </Page>
    );
  }

  if (all.length === 0) {
    return (
      <Page>
        {header}
        <EmptyState title="No skills yet" action={<ButtonLink to="/resume" variant="primary">Upload a resume</ButtonLink>}>
          Your skills are read from your resume. Upload it and each skill appears here with the evidence behind it.
        </EmptyState>
      </Page>
    );
  }

  const tabs = [
    { id: 'all' as const, label: 'All', count: all.length },
    { id: 'verified' as const, label: 'Verified', count: counts.verified },
    { id: 'used' as const, label: 'Used', count: counts.used },
    { id: 'listed' as const, label: 'Listed only', count: counts.listed },
  ];

  return (
    <Page testId="skills-page">
      {header}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <Card padded={false} className="min-w-0 lg:col-span-7">
          <div className="space-y-3 px-4 pt-4 sm:px-5">
            <label className="relative block">
              <span className="sr-only">Search your skills</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sb-muted" aria-hidden="true" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search your skills" className={cx(inputClass, 'pl-9')} />
            </label>
            <Tabs label="Filter skills by proof" idPrefix="skills-filter" items={tabs} value={filter} onChange={setFilter} />
          </div>
          <TabPanel idPrefix="skills-filter" active={filter}>
            {visible.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-sb-muted">No skill matches this filter.</p>
            ) : (
              <table className="w-full table-fixed text-left text-sm" data-testid="skills-table">
                <caption className="sr-only">Your skills, how well each is proven and where the evidence came from</caption>
                <thead className="border-b border-sb-line text-xs font-medium text-sb-muted">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 sm:px-5">Skill</th>
                    <th scope="col" className="w-28 px-2 py-2.5">Proof</th>
                    <th scope="col" className="hidden px-4 py-2.5 md:table-cell">Evidence from</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sb-line">
                  {visible.map((s) => {
                    const level = proofLevel(s.evidences);
                    const sources = evidenceSources(s.evidences);
                    const isSelected = selectedKey === keyOf(s);
                    const sourceText = sources.length === 0 ? 'No evidence stored' : sources.slice(0, 2).join(' · ') + (sources.length > 2 ? ` · ${sources.length - 2} more` : '');
                    return (
                      <tr key={keyOf(s)} className={isSelected ? 'bg-sb-accent-soft' : 'hover:bg-sb-page'} data-testid="skill-row" data-proof={level}>
                        <td className="px-4 py-3 align-top sm:px-5">
                          <button
                            type="button"
                            aria-pressed={isSelected}
                            aria-controls={panelId}
                            onClick={() => {
                              setSelectedKey(keyOf(s));
                              setAnnounceSelect((n) => n + 1);
                            }}
                            className={cx('break-words rounded-sm text-left font-semibold text-sb-ink hover:text-sb-accent', focusRing)}
                          >
                            {s.name}
                          </button>
                          <span className="mt-0.5 block break-words text-xs text-sb-muted md:hidden">{sourceText}</span>
                        </td>
                        <td className="px-2 py-3 align-top">
                          <Badge tone={PROOF_TONE[level]}>{PROOF_LABEL[level]}</Badge>
                        </td>
                        <td className="hidden break-words px-4 py-3 align-top text-sb-muted md:table-cell">{sourceText}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </TabPanel>
          <p className="border-t border-sb-line px-4 py-3 text-xs text-sb-muted sm:px-5">
            Verified: a skill check you passed or a public GitHub repository whose code was checked. Used: in a role or project you described. Listed only: named, with no use shown.
          </p>
        </Card>

        <div className="min-w-0 lg:sticky lg:top-4 lg:col-span-5">
          {selected ? (
            <ProvePanel skill={selected} checks={checks.data} checksError={checks.isError} headingRef={headingRef} panelId={panelId} />
          ) : (
            <div id={panelId}>
              <EmptyState title="Choose a skill">Select a skill in the table to see its evidence and the ways to prove it.</EmptyState>
            </div>
          )}
        </div>
      </div>
    </Page>
  );
};

export default SkillsPage;
