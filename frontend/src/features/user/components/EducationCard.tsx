import React, { useEffect, useId, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Card, SkeletonBlock, inputClass, labelClass } from '../../../design/sb';
import { messageOf } from '../../../lib/collections';
import { useProfile } from '../useUserData';
import { PROFILE_KEY, RECORD_KEY, userApi, type Education, type MeProfile } from '../userApi';

/** Grading scales offered; any other stored scale is kept and shown as well. */
const SCALES: Array<{ value: number; label: string }> = [
  { value: 10, label: 'out of 10 (CGPA)' },
  { value: 4, label: 'out of 4 (GPA)' },
  { value: 5, label: 'out of 5' },
  { value: 100, label: 'out of 100 (percentage)' },
];

interface Draft {
  degree: string;
  branch: string;
  institution: string;
  startYear: string;
  endYear: string;
  gradeValue: string;
  gradeScale: string;
}

const toDraft = (e?: Education | null): Draft => ({
  degree: e?.degree ?? '',
  branch: e?.branch ?? '',
  institution: e?.institution ?? '',
  startYear: e?.startYear ? String(e.startYear) : '',
  endYear: e?.endYear ? String(e.endYear) : '',
  gradeValue: e?.grade ? String(e.grade.value) : '',
  gradeScale: String(e?.grade?.scale ?? 10),
});

const year = (v: string) => (v.trim() ? Number(v) : null);

/** Checks the draft; returns the payload or the first problem, in words. */
const validate = (d: Draft): { education?: Education; error?: string } => {
  const start = year(d.startYear);
  const end = year(d.endYear);
  for (const [label, y] of [['Start year', start], ['End year', end]] as const) {
    if (y !== null && (!Number.isInteger(y) || y < 1950 || y > 2100)) return { error: `${label} must be a four-digit year.` };
  }
  if (start !== null && end !== null && end < start) return { error: 'The end year cannot be before the start year.' };
  let grade: Education['grade'] = null;
  if (d.gradeValue.trim()) {
    const value = Number(d.gradeValue);
    const scale = Number(d.gradeScale);
    if (!Number.isFinite(value) || value < 0 || value > scale) return { error: `The grade must be a number from 0 to ${scale}.` };
    grade = { value, scale };
  }
  return {
    education: { degree: d.degree.trim(), branch: d.branch.trim(), institution: d.institution.trim(), startYear: start, endYear: end, grade },
  };
};

/** Degree, branch, institution, years and grade, saved with PUT /users/me { education }. */
export const EducationCard: React.FC = () => {
  const profile = useProfile();
  if (profile.isLoading) {
    return (
      <Card title="Education">
        <SkeletonBlock label="Loading your education" lines={4} />
      </Card>
    );
  }
  return <EducationForm stored={profile.data?.education ?? null} />;
};

const EducationForm: React.FC<{ stored: Education | null }> = ({ stored }) => {
  const queryClient = useQueryClient();
  const id = useId();
  const [draft, setDraft] = useState<Draft>(() => toDraft(stored));
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const location = useLocation();
  // Links such as the score receipt's "Add your education" land on /resume#education
  useEffect(() => {
    if (location.hash !== '#education') return;
    const el = document.getElementById('education');
    el?.scrollIntoView({ block: 'start' });
    el?.focus({ preventScroll: true });
  }, [location.hash]);
  const set = (key: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setDraft((d) => ({ ...d, [key]: e.target.value }));
    setSaved(false);
  };

  const save = useMutation({
    mutationFn: (education: Education) => userApi.saveEducation(education),
    onSuccess: (user: MeProfile, sent) => {
      // Show what the server stored (or what was sent, if it echoes no education)
      setDraft(toDraft(user?.education ?? sent));
      queryClient.setQueryData(PROFILE_KEY, (old: MeProfile | undefined) => ({ ...(old ?? {}), ...user }));
      queryClient.invalidateQueries({ queryKey: PROFILE_KEY });
      queryClient.invalidateQueries({ queryKey: RECORD_KEY });
      queryClient.invalidateQueries({ queryKey: ['readiness'] });
      // Score receipts and what-if results read the education record
      queryClient.invalidateQueries({ queryKey: ['careers'] });
      setSaved(true);
    },
  });

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = validate(draft);
    setProblem(result.error ?? null);
    if (result.education) save.mutate(result.education);
  };

  const scaleKnown = SCALES.some((s) => String(s.value) === draft.gradeScale);
  const field = (key: keyof Draft, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label htmlFor={`${id}-${key}`} className={labelClass}>
        {label}
      </label>
      <input id={`${id}-${key}`} value={draft[key]} onChange={set(key)} className={inputClass} {...props} />
    </div>
  );

  return (
    <Card title="Education" description="Your degree counts towards readiness. Leave anything you do not want to share empty." testId="education-form" attrs={{ id: 'education', tabIndex: -1 }}>
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {field('degree', 'Degree', { placeholder: 'e.g. B.Tech', autoComplete: 'off', maxLength: 120 })}
          {field('branch', 'Branch', { placeholder: 'e.g. Computer Science', autoComplete: 'off', maxLength: 120 })}
        </div>
        {field('institution', 'Institution', { placeholder: 'College or university', autoComplete: 'organization', maxLength: 200 })}
        <div className="grid gap-4 sm:grid-cols-2">
          {field('startYear', 'Start year', { inputMode: 'numeric', placeholder: 'e.g. 2022', maxLength: 4 })}
          {field('endYear', 'End year (expected)', { inputMode: 'numeric', placeholder: 'e.g. 2026', maxLength: 4 })}
        </div>
        <fieldset>
          <legend className={labelClass}>Grade</legend>
          <div className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)] gap-2">
            <input aria-label="Grade value" id={`${id}-gradeValue`} value={draft.gradeValue} onChange={set('gradeValue')} inputMode="decimal" placeholder="e.g. 8.4" className={inputClass} />
            <select aria-label="Grade scale" value={draft.gradeScale} onChange={set('gradeScale')} className={inputClass}>
              {!scaleKnown && <option value={draft.gradeScale}>out of {draft.gradeScale}</option>}
              {SCALES.map((s) => (
                <option key={s.value} value={String(s.value)}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </fieldset>

        {problem && (
          <p role="alert" className="text-sm text-sb-danger">
            {problem}
          </p>
        )}
        {save.isError && (
          <p role="alert" className="text-sm text-sb-danger">
            Your education could not be saved: {messageOf(save.error, 'please try again.')}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="primary" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save education'}
          </Button>
          <p role="status" aria-live="polite" className="text-sm text-sb-success">
            {saved && !save.isPending ? 'Saved.' : ''}
          </p>
        </div>
      </form>
    </Card>
  );
};
