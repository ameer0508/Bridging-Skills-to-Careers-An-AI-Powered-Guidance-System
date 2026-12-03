import React from 'react';
import { Badge, Button, Dialog, cx, labelClass } from '../../../design/sb';
import { APPLICATION_STATUS_LABEL, formatDateTime } from './jobFormat';
import { BOARD_COLUMNS, MOVE_TO_OPTIONS, type ApplicationStatus, type OpportunityItem } from './jobTypes';

const selectClass =
  'w-full rounded-[10px] border border-sb-line-strong bg-white px-2.5 py-1.5 text-sm text-sb-ink focus:border-sb-accent focus:outline-none focus:ring-2 focus:ring-sb-accent/30 disabled:opacity-60';

const BoardCard: React.FC<{
  job: OpportunityItem;
  busy: boolean;
  onMove: (job: OpportunityItem, status: ApplicationStatus) => void;
  onOpenDetails: (job: OpportunityItem) => void;
  onRemove: (job: OpportunityItem) => void;
}> = ({ job, busy, onMove, onOpenDetails, onRemove }) => {
  const status = (job.status || 'saved') as ApplicationStatus;
  const selectId = `move-${job.externalId}`;
  const isOutcome = status === 'offer' || status === 'rejected' || status === 'withdrawn';
  return (
    <li className="rounded-sb border border-sb-line bg-white p-3" data-testid="board-card" data-status={status}>
      <p className="font-semibold leading-snug text-sb-ink">{job.title}</p>
      <p className="text-sm text-sb-muted">{job.company}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {job.isSample && <Badge tone="warning">Sample</Badge>}
        {isOutcome && <Badge tone={status === 'offer' ? 'success' : 'neutral'}>{APPLICATION_STATUS_LABEL[status]}</Badge>}
        {job.reminderDue && <Badge tone="warning">Follow-up due</Badge>}
      </div>
      {job.reminderAt && !job.reminderDue && <p className="mt-1 text-xs text-sb-muted">Reminder {formatDateTime(job.reminderAt)}</p>}
      <div className="mt-3">
        <label htmlFor={selectId} className={cx(labelClass, 'text-xs')}>
          Move to
        </label>
        <select id={selectId} value={status} disabled={busy} onChange={(e) => onMove(job, e.target.value as ApplicationStatus)} className={selectClass}>
          {MOVE_TO_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Button size="sm" variant="ghost" onClick={() => onOpenDetails(job)} aria-label={`Notes and reminder: ${job.title}`}>
          Notes and reminder
        </Button>
        <Button size="sm" variant="ghost" onClick={() => onRemove(job)} aria-label={`Remove ${job.title}`} disabled={busy}>
          Remove
        </Button>
      </div>
    </li>
  );
};

/**
 * Saved jobs as four columns. Moving a card is a "Move to" select on the card (so it works from
 * the keyboard and on a phone), which sends the existing status change; columns stack on narrow screens.
 */
export const ApplicationBoard: React.FC<{
  jobs: OpportunityItem[];
  busyId: string | null;
  onMove: (job: OpportunityItem, status: ApplicationStatus) => void;
  onOpenDetails: (job: OpportunityItem) => void;
  onRemove: (job: OpportunityItem) => void;
}> = ({ jobs, busyId, onMove, onOpenDetails, onRemove }) => (
  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" data-testid="application-board">
    {BOARD_COLUMNS.map((col) => {
      const items = jobs.filter((j) => col.statuses.includes((j.status || 'saved') as ApplicationStatus));
      const headingId = `board-col-${col.id}`;
      return (
        <section key={col.id} aria-labelledby={headingId} className="min-w-0 rounded-sb-lg border border-sb-line bg-sb-page p-3" data-testid={`board-column-${col.id}`}>
          <h3 id={headingId} className="flex items-center justify-between px-1 font-sb-heading text-sm font-semibold text-sb-ink">
            {col.title}
            <span className="rounded-full bg-white px-2 text-xs text-sb-muted">{items.length}</span>
          </h3>
          {items.length === 0 ? (
            <p className="px-1 pt-2 text-xs text-sb-muted">{col.empty}</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {items.map((job) => (
                <BoardCard key={job.externalId} job={job} busy={busyId === job.externalId} onMove={onMove} onOpenDetails={onOpenDetails} onRemove={onRemove} />
              ))}
            </ul>
          )}
        </section>
      );
    })}
  </div>
);

/** Confirms removing a saved job, which also deletes its notes, reminder and history. */
export const RemoveJobDialog: React.FC<{ job: OpportunityItem; busy: boolean; onCancel: () => void; onConfirm: () => void }> = ({ job, busy, onCancel, onConfirm }) => (
    <Dialog
      title={`Remove ${job.title}?`}
      onClose={onCancel}
      testId="remove-job-dialog"
      footer={
        <>
          <Button onClick={onCancel}>Keep it</Button>
          <Button variant="danger" onClick={onConfirm} disabled={busy}>
            Remove from board
          </Button>
        </>
      }
    >
      <p className="text-sm text-sb-muted">
        This removes {job.title} at {job.company} from your board, with its notes, reminder and status history.
      </p>
    </Dialog>
);
