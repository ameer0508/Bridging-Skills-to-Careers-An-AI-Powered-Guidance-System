import React from 'react';
import { Badge, Card, formatDate } from '../../../design/sb';
import { useUserRecord } from '../useUserData';
import { TASK_TYPE_LABEL, type UserRecord } from '../userApi';

const HOW_LABEL: Record<UserRecord['verifiedSkills'][number]['how'], string> = {
  skill_check: 'Skill check passed',
  github_repository: 'GitHub repository checked',
};

const Section: React.FC<{ title: string; count?: number; children: React.ReactNode }> = ({ title, count, children }) => (
  <div className="space-y-2">
    <h3 className="flex items-center gap-2 text-sm font-semibold text-sb-ink">
      {title}
      {typeof count === 'number' && <Badge>{count}</Badge>}
    </h3>
    {children}
  </div>
);

const None: React.FC<{ children: React.ReactNode }> = ({ children }) => <p className="text-sm text-sb-muted">{children}</p>;

/** The parts of the record a student keeps whatever target they choose; used here and in the target dialog. */
export const RecordSummary: React.FC<{ record: UserRecord; compact?: boolean }> = ({ record, compact = false }) => {
  const tasks = compact ? record.finishedTasks.slice(0, 3) : record.finishedTasks.slice(0, 8);
  const interviews = record.interviewHistory;
  return (
    <div className="space-y-5">
      <Section title="Verified skills" count={record.verifiedSkills.length}>
        {record.verifiedSkills.length === 0 ? (
          <None>None yet. A passed skill check or a checked GitHub repository verifies a skill.</None>
        ) : (
          <ul className="flex flex-wrap gap-1.5">
            {record.verifiedSkills.map((s) => (
              <li key={`${s.name}-${s.how}`}>
                <Badge tone="success" title={[HOW_LABEL[s.how], s.detail].filter(Boolean).join(': ')}>
                  {s.name}
                  <span className="font-normal">· {s.how === 'github_repository' ? 'GitHub' : 'Skill check'}</span>
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Finished tasks" count={record.finishedTasks.length}>
        {record.finishedTasks.length === 0 ? (
          <None>No roadmap task finished yet.</None>
        ) : (
          <ul className="divide-y divide-sb-line rounded-sb border border-sb-line">
            {tasks.map((t, i) => (
              <li key={`${t.title}-${i}`} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 text-sb-ink">{t.title}</span>
                <span className="flex flex-wrap items-center gap-1.5 text-xs text-sb-muted">
                  {t.taskType && <Badge>{TASK_TYPE_LABEL[t.taskType]}</Badge>}
                  {t.careerTitle && <span>{t.careerTitle}</span>}
                  {formatDate(t.completedAt) && <span>· {formatDate(t.completedAt)}</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
        {record.finishedTasks.length > tasks.length && <p className="text-xs text-sb-muted">and {record.finishedTasks.length - tasks.length} more.</p>}
      </Section>

      {(!compact || record.achievements.length > 0) && (
        <Section title="Achievements" count={record.achievements.length}>
          {record.achievements.length === 0 ? (
            <None>None recorded yet.</None>
          ) : (
            <ul className="list-disc space-y-1 pl-5 text-sm text-sb-ink">
              {record.achievements.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          )}
        </Section>
      )}

      <Section title="Interview practice">
        {interviews.sessions === 0 ? (
          <None>No practice interview completed yet.</None>
        ) : (
          <p className="text-sm text-sb-ink">
            {interviews.sessions} session{interviews.sessions === 1 ? '' : 's'}
            {interviews.averageScore !== null && <>, average score {interviews.averageScore}/100</>}
            {formatDate(interviews.lastCompletedAt) && <span className="text-sb-muted"> · last on {formatDate(interviews.lastCompletedAt)}</span>}
          </p>
        )}
      </Section>

      {!compact && record.pastTargets.length > 0 && (
        <Section title="Earlier targets" count={record.pastTargets.length}>
          <ul className="space-y-1 text-sm">
            {record.pastTargets.map((t) => (
              <li key={`${t.careerId}-${t.setAt}`} className="text-sb-ink">
                {t.careerTitle}
                <span className="text-sb-muted">
                  {' '}
                  · {formatDate(t.setAt)} to {formatDate(t.replacedAt)}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
};

/** "Your record", from GET /users/me/record. Hidden when the server does not offer the record. */
export const RecordCard: React.FC = () => {
  const record = useUserRecord();
  if (record.isLoading) {
    return (
      <Card title="Your record" description="What you have proven and finished. It stays with you when you change your target career.">
        <p role="status" className="text-sm text-sb-muted">
          Loading your record…
        </p>
      </Card>
    );
  }
  if (record.isError) {
    return (
      <Card title="Your record">
        <p role="alert" className="text-sm text-sb-danger">
          Your record could not be loaded.
        </p>
      </Card>
    );
  }
  if (!record.data) return null;
  return (
    <Card title="Your record" description="What you have proven and finished. It stays with you when you change your target career." testId="your-record">
      <RecordSummary record={record.data} />
    </Card>
  );
};
