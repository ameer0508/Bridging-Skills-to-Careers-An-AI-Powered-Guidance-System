import React from 'react';
import { Search } from 'lucide-react';
import { Card, cx, focusRing, inputClass } from '../../../design/sb';

/** One career in the list: a stored match, or the target when no match is stored for it. */
export interface CareerRow {
  id: string;
  title: string;
  category: string;
  /** Null when no match is stored for this career. */
  matchScore: number | null;
  /** Position among the matches by score; null when unmatched. */
  rank: number | null;
}

export interface CareerGroup {
  title: string;
  rows: CareerRow[];
}

/** The careers list on the left of Careers: a filter, then the target and the other careers in groups. */
export const CareerList: React.FC<{
  groups: CareerGroup[];
  selectedId: string;
  search: string;
  onSearch: (value: string) => void;
  onSelect: (careerId: string) => void;
}> = ({ groups, selectedId, search, onSearch, onSelect }) => {
  const shown = groups.filter((g) => g.rows.length > 0);
  return (
    <Card padded={false} className="min-w-0 lg:col-span-5">
      <div className="space-y-2 p-4 sm:p-5">
        <h2 className="font-sb-heading text-lg font-semibold">Careers</h2>
        <label className="relative block">
          <span className="sr-only">Filter careers by title or category</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sb-muted" aria-hidden="true" />
          <input value={search} onChange={(e) => onSearch(e.target.value)} placeholder="Filter by title or category" className={cx(inputClass, 'pl-9')} />
        </label>
      </div>
      {shown.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-sb-muted">No career fits that filter.</p>
      ) : (
        <div data-testid="career-list">
          {shown.map((group) => (
            <section key={group.title} aria-label={group.title} data-testid="career-group">
              <h3 className="border-t border-sb-line bg-sb-page px-4 py-2 text-xs font-semibold text-sb-muted sm:px-5">{group.title}</h3>
              <ol className="divide-y divide-sb-line border-t border-sb-line">
                {group.rows.map((row) => {
                  const active = row.id === selectedId;
                  return (
                    <li key={row.id}>
                      <button
                        type="button"
                        aria-current={active ? 'true' : undefined}
                        onClick={() => onSelect(row.id)}
                        className={cx('flex w-full items-center gap-3 px-4 py-3 text-left sm:px-5', active ? 'bg-sb-accent-soft' : 'hover:bg-sb-page', focusRing, 'focus-visible:ring-inset')}
                      >
                        <span className="w-6 shrink-0 text-sm font-semibold text-sb-muted">{row.rank ?? '–'}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block break-words text-sm font-semibold text-sb-ink">{row.title}</span>
                          <span className="block text-xs text-sb-muted">{row.category}</span>
                        </span>
                        <span className="shrink-0 font-sb-heading text-base font-semibold text-sb-ink">
                          {row.matchScore === null ? <span className="text-xs font-medium text-sb-muted">No match yet</span> : `${row.matchScore}%`}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      )}
    </Card>
  );
};
