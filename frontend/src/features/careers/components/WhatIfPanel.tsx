import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { careerLabApi, type AssessmentOverview } from '../../careerLab/careerLabApi';
import { messageOf } from '../../../lib/collections';
import { Badge, Button, Notice, SkeletonBlock, cx } from '../../../design/sb';
import { MAX_WHAT_IF_CHANGES, useWhatIf, type WhatIfCareer, type WhatIfChange } from '../whatIfApi';

/** How many skills of each kind get options, so the panel stays short. */
const MAX_SKILLS = 6;
const DEBOUNCE_MS = 300;

interface Option {
  key: string;
  label: string;
  change: WhatIfChange;
}

interface SkillGroup {
  skill: string;
  kind: 'missing' | 'proof';
  required: boolean;
  options: Option[];
}

const STATUS_TEXT: Record<string, string> = { applied: 'used', listed: 'listed', inferred: 'inferred', missing: 'missing' };

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '±0');

const BeforeAfter: React.FC<{ label: string; before?: number; after?: number; delta?: number; testId: string }> = ({ label, before, after, delta, testId }) => (
  <div className="rounded-sb border border-sb-line bg-white p-4" data-testid={testId}>
    <p className="text-[13px] font-medium text-sb-muted">{label}</p>
    {typeof before === 'number' && typeof after === 'number' ? (
      <p className="mt-1 flex flex-wrap items-baseline gap-x-2 font-sb-heading text-xl font-semibold text-sb-ink">
        <span className="text-sb-muted">{before}%</span>
        <span aria-hidden="true">→</span>
        <span className="sr-only">to</span>
        <span>{after}%</span>
        <Badge tone={(delta ?? 0) > 0 ? 'success' : 'neutral'} className="font-sb-body">
          {signed(delta ?? after - before)}
        </Badge>
      </p>
    ) : (
      <p className="mt-1 text-sm text-sb-muted">Not available from the server.</p>
    )}
  </div>
);

const summaryOf = (c: WhatIfCareer) =>
  `Match ${c.scoreBefore}% to ${c.scoreAfter}%${typeof c.readinessBefore === 'number' && typeof c.readinessAfter === 'number' ? `, readiness ${c.readinessBefore}% to ${c.readinessAfter}%` : ''}.`;

/**
 * "Try a change": tick hypothetical evidence for this career's missing and needs-proof skills and
 * see match and readiness before and after. Uses POST /careers/what-if; nothing is saved.
 * Give it `key={careerId}` so another career starts with nothing ticked.
 */
export const WhatIfPanel: React.FC<{ careerId: string; missing: Array<{ skillName?: string; importance?: string }>; needsProof: Array<{ skillName?: string; importance?: string }> }> = ({
  careerId,
  missing,
  needsProof,
}) => {
  const checks = useQuery<AssessmentOverview>({ queryKey: ['career-lab', 'assessments'], queryFn: careerLabApi.assessments, staleTime: 5 * 60_000 });
  const checkable = useMemo(() => new Map((checks.data?.skills ?? []).map((s) => [s.skill.toLowerCase(), s])), [checks.data]);

  const groups = useMemo<SkillGroup[]>(() => {
    const byImportance = (a: { importance?: string }, b: { importance?: string }) => Number(b.importance === 'required') - Number(a.importance === 'required');
    const build = (rows: Array<{ skillName?: string; importance?: string }>, kind: SkillGroup['kind']): SkillGroup[] =>
      [...rows]
        .filter((r): r is { skillName: string; importance?: string } => !!r.skillName)
        .sort(byImportance)
        .slice(0, MAX_SKILLS)
        .map((r) => {
          const skill = r.skillName;
          const check = checkable.get(skill.toLowerCase());
          const options: Option[] = [];
          if (kind === 'missing') options.push({ key: `skill:${skill}`, label: `Add ${skill} to your skills`, change: { type: 'add_skill', skill } });
          options.push({ key: `project:${skill}`, label: `Add a project using ${skill}`, change: { type: 'add_project', skills: [skill], name: 'Practice project' } });
          if (check && !check.verified) options.push({ key: `check:${skill}`, label: `Pass the ${skill} skill check`, change: { type: 'pass_assessment', skill: check.skill } });
          return { skill, kind, required: r.importance === 'required', options };
        });
    return [...build(missing, 'missing'), ...build(needsProof, 'proof')];
  }, [missing, needsProof, checkable]);

  const [selected, setSelected] = useState<string[]>([]);
  const [debounced, setDebounced] = useState<string[]>([]);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(selected), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [selected]);

  const optionByKey = useMemo(() => new Map(groups.flatMap((g) => g.options.map((o) => [o.key, o] as const))), [groups]);
  const changes = useMemo(() => debounced.map((k) => optionByKey.get(k)?.change).filter((c): c is WhatIfChange => !!c), [debounced, optionByKey]);
  const result = useWhatIf(careerId, changes);
  const career = result.data?.careers.find((c) => c.careerId === careerId) ?? result.data?.careers[0] ?? null;
  const atLimit = selected.length >= MAX_WHAT_IF_CHANGES;
  const settling = selected.join('|') !== debounced.join('|') || result.isFetching;

  const toggle = (key: string) => setSelected((cur) => (cur.includes(key) ? cur.filter((k) => k !== key) : cur.length >= MAX_WHAT_IF_CHANGES ? cur : [...cur, key]));

  if (groups.length === 0) {
    return (
      <section aria-labelledby="what-if-title" className="rounded-sb border border-sb-line p-4" data-testid="what-if">
        <h3 id="what-if-title" className="font-sb-heading text-base font-semibold text-sb-ink">
          Try a change
        </h3>
        <p className="mt-1 text-sm text-sb-muted">Every requirement of this career is already backed by use in a role or project, so there is nothing to try here.</p>
      </section>
    );
  }

  const top = (career?.requirementChanges ?? []).filter((r) => r.pointsDelta !== 0).slice(0, 4);

  return (
    <section aria-labelledby="what-if-title" className="space-y-4 rounded-sb border border-sb-line p-4 sm:p-5" data-testid="what-if">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 id="what-if-title" className="font-sb-heading text-base font-semibold text-sb-ink">
            Try a change
          </h3>
          <p className="text-sm text-sb-muted">Tick evidence you could add and see how the scores would move.</p>
        </div>
        <Badge tone="warning" testId="what-if-hypothetical">
          Hypothetical — nothing is saved
        </Badge>
      </div>

      <div className="space-y-3">
        {groups.map((g) => (
          <fieldset key={`${g.kind}:${g.skill}`} className="min-w-0">
            <legend className="mb-1.5 flex flex-wrap items-center gap-1.5 text-sm font-semibold text-sb-ink">
              {g.skill}
              <span className="text-xs font-normal text-sb-muted">{g.kind === 'missing' ? 'missing' : 'needs proof'}</span>
              {g.required && <Badge>Required</Badge>}
            </legend>
            <div className="flex flex-wrap gap-2">
              {g.options.map((o) => {
                const on = selected.includes(o.key);
                return (
                  <label
                    key={o.key}
                    className={cx(
                      'inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors duration-150 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-sb-accent',
                      on ? 'border-sb-accent bg-sb-accent-soft text-sb-accent' : 'border-sb-line-strong bg-white text-sb-ink hover:border-sb-accent',
                      !on && atLimit && 'cursor-not-allowed opacity-50'
                    )}
                  >
                    <input type="checkbox" className="h-4 w-4 accent-[#0f766e]" checked={on} disabled={!on && atLimit} onChange={() => toggle(o.key)} data-testid="what-if-option" />
                    {o.label}
                  </label>
                );
              })}
            </div>
          </fieldset>
        ))}
        {atLimit && <p className="text-xs text-sb-muted">Up to {MAX_WHAT_IF_CHANGES} changes at a time. Untick one to try another.</p>}
        {selected.length > 0 && (
          <Button size="sm" variant="ghost" onClick={() => setSelected([])}>
            Clear all
          </Button>
        )}
      </div>

      <div aria-live="polite" aria-busy={settling} className="space-y-3" data-testid="what-if-result">
        {selected.length === 0 ? (
          <p className="text-sm text-sb-muted">Tick a change above to see the result.</p>
        ) : result.isError ? (
          <Notice tone="danger" title="That change could not be worked out.">
            {messageOf(result.error, 'Please try again.')}
          </Notice>
        ) : !career ? (
          <SkeletonBlock label="Working out the change" lines={3} />
        ) : (
          <div className={cx('space-y-3 transition-opacity duration-150', settling && 'opacity-60')}>
            <p className="sr-only">{settling ? 'Updating…' : summaryOf(career)}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <BeforeAfter label="Match" before={career.scoreBefore} after={career.scoreAfter} delta={career.scoreDelta} testId="what-if-match" />
              <BeforeAfter label="Readiness" before={career.readinessBefore} after={career.readinessAfter} delta={career.readinessDelta} testId="what-if-readiness" />
            </div>
            {career.missingRequiredBefore !== career.missingRequiredAfter && (
              <p className="text-sm text-sb-muted">
                Required skills missing: {career.missingRequiredBefore} → {career.missingRequiredAfter}
              </p>
            )}
            {top.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold text-sb-ink">Biggest changes</h4>
                <ul className="mt-1.5 space-y-1 text-sm">
                  {top.map((r) => (
                    <li key={r.skillName} className="flex flex-wrap justify-between gap-x-3">
                      <span className="text-sb-ink">
                        {r.skillName}{' '}
                        <span className="text-sb-muted">
                          ({STATUS_TEXT[r.statusBefore] ?? r.statusBefore} → {STATUS_TEXT[r.statusAfter] ?? r.statusAfter})
                        </span>
                      </span>
                      <span className="font-semibold tabular-nums text-sb-ink">{signed(Math.round(r.pointsDelta * 100) / 100)} points</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {result.data?.note && <p className="text-xs text-sb-muted">{result.data.note}</p>}
          </div>
        )}
      </div>
    </section>
  );
};
