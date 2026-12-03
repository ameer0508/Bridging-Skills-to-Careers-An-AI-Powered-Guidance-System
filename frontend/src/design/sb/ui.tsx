/**
 * Shared building blocks for the core pages (Home, Resume, Skills, Careers, Roadmap, Interview
 * prep, Jobs) and the app shell. One flat look: white cards with a thin border on a light grey
 * page, a single teal accent, Inter for text and Space Grotesk for headings. No gradients, glow,
 * blur or decorative motion. Colours come from the `sb-*` tokens in styles/main.css.
 */
import React, { useId, useRef } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import { DialogFrame } from '../aurora/DialogFrame';
import { buttonClass, cardClass, cx, focusRing, type ButtonSize, type ButtonVariant } from './styles';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ variant = 'secondary', size = 'md', className, type = 'button', ...rest }, ref) => (
  <button ref={ref} type={type} className={buttonClass(variant, size, className)} {...rest} />
));
Button.displayName = 'Button';

export const ButtonLink: React.FC<{ to: string; variant?: ButtonVariant; size?: ButtonSize; className?: string; children: React.ReactNode; state?: unknown }> = ({
  to,
  variant = 'secondary',
  size = 'md',
  className,
  children,
  state,
}) => (
  <Link to={to} state={state} className={buttonClass(variant, size, className)}>
    {children}
  </Link>
);

/** An inline text link in the accent colour. */
export const TextLink: React.FC<{ to: string; children: React.ReactNode; className?: string }> = ({ to, children, className }) => (
  <Link to={to} className={cx('font-semibold text-sb-accent underline-offset-2 hover:underline rounded-sm', focusRing, className)}>
    {children}
  </Link>
);

// ─── Page layout ────────────────────────────────────────────────────────────

/** The page container. `sb-ui` scopes the teal focus outline and the body font. */
export const Page: React.FC<{ children: React.ReactNode; className?: string; testId?: string }> = ({ children, className, testId }) => (
  <div className={cx('sb-ui sb-enter mx-auto w-full max-w-6xl space-y-6 px-4 pb-24 pt-6 font-sb-body text-sb-ink sm:px-6 md:pb-16', className)} data-testid={testId}>
    {children}
  </div>
);

/** Every page starts with a title and a one-line explanation. */
export const PageHeader: React.FC<{ title: React.ReactNode; lead: React.ReactNode; actions?: React.ReactNode; children?: React.ReactNode }> = ({ title, lead, actions, children }) => (
  <header className="space-y-4">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-1">
        <h1 className="font-sb-heading text-2xl font-semibold tracking-tight text-sb-ink sm:text-[28px]">{title}</h1>
        <p className="max-w-3xl text-sm leading-relaxed text-sb-muted">{lead}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
    {children}
  </header>
);

// ─── Cards ──────────────────────────────────────────────────────────────────

export interface CardProps {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  /** Heading level of the title; 2 by default. */
  level?: 2 | 3;
  testId?: string;
  padded?: boolean;
  /** Extra attributes for the section, such as data-* used by tests. */
  attrs?: Record<string, string | number | undefined>;
}

/** A white card. With a title it is a labelled section. */
export const Card: React.FC<CardProps> = ({ title, description, actions, children, className, level = 2, testId, padded = true, attrs }) => {
  const id = useId();
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    <section aria-labelledby={title ? id : undefined} className={cx(cardClass, padded && 'p-5 sm:p-6', className)} data-testid={testId} {...attrs}>
      {(title || actions) && (
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            {title && (
              <Heading id={id} className="font-sb-heading text-lg font-semibold text-sb-ink">
                {title}
              </Heading>
            )}
            {description && <p className="text-sm text-sb-muted">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
};

/** A card heading with an icon, for sections laid out by hand (same props as the Aurora CardHeader). */
export const CardHeading: React.FC<{ id: string; icon?: React.ReactNode; title: string; lead?: React.ReactNode; action?: { to: string; label: string } }> = ({ id, icon, title, lead, action }) => (
  <div className="mb-4 flex items-start justify-between gap-3">
    <div className="flex min-w-0 items-start gap-3">
      {icon && <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-sb-accent-soft text-sb-accent">{icon}</span>}
      <div className="min-w-0">
        <h2 id={id} className="font-sb-heading text-lg font-semibold text-sb-ink">
          {title}
        </h2>
        {lead && <p className="mt-0.5 text-sm text-sb-muted">{lead}</p>}
      </div>
    </div>
    {action && <TextLink to={action.to} className="shrink-0 text-sm">{action.label}</TextLink>}
  </div>
);

/** A figure from the API, or the reason there is none. Never shows 0 for something not measured. */
export const StatCard: React.FC<{
  label: string;
  value: React.ReactNode | null | undefined;
  /** Shown instead of the value when there is none, e.g. "Not measured yet". */
  emptyText?: string;
  detail?: React.ReactNode;
  footer?: React.ReactNode;
  testId?: string;
}> = ({ label, value, emptyText = 'Not measured yet', detail, footer, testId }) => {
  const has = value !== null && value !== undefined && value !== '';
  return (
    <div className={cx(cardClass, 'flex flex-col gap-1 p-5')} data-testid={testId} data-measured={has ? 'true' : 'false'}>
      <p className="text-[13px] font-medium text-sb-muted">{label}</p>
      {has ? (
        <p className="font-sb-heading text-[28px] font-semibold leading-tight text-sb-ink">{value}</p>
      ) : (
        <p className="py-1.5 text-base font-semibold text-sb-muted">{emptyText}</p>
      )}
      {detail && <div className="text-[13px] text-sb-muted">{detail}</div>}
      {footer && <div className="mt-auto pt-3">{footer}</div>}
    </div>
  );
};

// ─── Badges and notices ─────────────────────────────────────────────────────

export type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

const BADGE_TONE: Record<Tone, string> = {
  neutral: 'border-sb-line bg-sb-page text-sb-muted',
  accent: 'border-teal-200 bg-sb-accent-soft text-sb-accent',
  success: 'border-green-200 bg-sb-success-soft text-sb-success',
  warning: 'border-amber-200 bg-sb-warning-soft text-sb-warning',
  danger: 'border-red-200 bg-sb-danger-soft text-sb-danger',
};

export const Badge: React.FC<{ tone?: Tone; children: React.ReactNode; className?: string; title?: string; testId?: string }> = ({ tone = 'neutral', children, className, title, testId }) => (
  <span title={title} data-testid={testId} className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold', BADGE_TONE[tone], className)}>
    {children}
  </span>
);

const NOTICE_TONE: Record<Exclude<Tone, 'accent'> | 'info', string> = {
  info: 'border-sb-line bg-white text-sb-ink',
  neutral: 'border-sb-line bg-sb-page text-sb-ink',
  success: 'border-green-200 bg-sb-success-soft text-sb-ink',
  warning: 'border-amber-200 bg-sb-warning-soft text-sb-ink',
  danger: 'border-red-200 bg-sb-danger-soft text-sb-ink',
};

/** A short message in the flow of the page. Danger notices are announced. */
export const Notice: React.FC<{ tone?: keyof typeof NOTICE_TONE; title?: React.ReactNode; children?: React.ReactNode; action?: React.ReactNode; testId?: string }> = ({
  tone = 'info',
  title,
  children,
  action,
  testId,
}) => (
  <div role={tone === 'danger' ? 'alert' : undefined} data-testid={testId} className={cx('flex flex-col gap-3 rounded-sb border px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between', NOTICE_TONE[tone])}>
    <div className="min-w-0 space-y-0.5">
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className="text-sb-muted">{children}</div>}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

/** What to show where there is nothing yet, and the one thing to do about it. */
export const EmptyState: React.FC<{ title: React.ReactNode; children?: React.ReactNode; action?: React.ReactNode; testId?: string }> = ({ title, children, action, testId }) => (
  <div className="rounded-sb border border-dashed border-sb-line-strong bg-white px-5 py-8 text-center" data-testid={testId}>
    <p className="font-sb-heading text-base font-semibold text-sb-ink">{title}</p>
    {children && <div className="mx-auto mt-1 max-w-md text-sm text-sb-muted">{children}</div>}
    {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
  </div>
);

// ─── Tabs ───────────────────────────────────────────────────────────────────

export interface TabItem<T extends string> {
  id: T;
  label: React.ReactNode;
  count?: number;
}

/**
 * A row of tabs controlling one panel (render it with <TabPanel>). Arrow keys, Home and End move
 * between tabs, as in the WAI-ARIA tabs pattern; the row scrolls sideways on a narrow screen.
 */
export function Tabs<T extends string>({ label, items, value, onChange, idPrefix }: { label: string; items: Array<TabItem<T>>; value: T; onChange: (id: T) => void; idPrefix: string }) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const move = (index: number) => {
    const next = (index + items.length) % items.length;
    onChange(items[next].id);
    refs.current[next]?.focus();
  };
  return (
    <div role="tablist" aria-label={label} className="-mx-1 flex gap-1 overflow-x-auto border-b border-sb-line px-1">
      {items.map((item, i) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${item.id}`}
            aria-selected={selected}
            aria-controls={`${idPrefix}-panel`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') {
                e.preventDefault();
                move(i + 1);
              } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                move(i - 1);
              } else if (e.key === 'Home') {
                e.preventDefault();
                move(0);
              } else if (e.key === 'End') {
                e.preventDefault();
                move(items.length - 1);
              }
            }}
            className={cx(
              '-mb-px inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-t-md border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors',
              selected ? 'border-sb-accent text-sb-accent' : 'border-transparent text-sb-muted hover:text-sb-ink',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sb-accent'
            )}
          >
            {item.label}
            {typeof item.count === 'number' && (
              <span className={cx('rounded-full px-1.5 text-xs', selected ? 'bg-sb-accent-soft text-sb-accent' : 'bg-sb-page text-sb-muted')}>{item.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel<T extends string>({ idPrefix, active, children, className }: { idPrefix: string; active: T; children: React.ReactNode; className?: string }) {
  return (
    <div role="tabpanel" id={`${idPrefix}-panel`} aria-labelledby={`${idPrefix}-tab-${active}`} className={className}>
      {children}
    </div>
  );
}

// ─── Progress ───────────────────────────────────────────────────────────────

/** A plain bar for a 0-100 figure; the number itself is shown next to it by the caller. */
export const ProgressBar: React.FC<{ value: number; label: string; tone?: 'accent' | 'success' | 'warning' }> = ({ value, label, tone = 'accent' }) => {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const fill = tone === 'success' ? 'bg-sb-success' : tone === 'warning' ? 'bg-sb-warning' : 'bg-sb-accent';
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={v} className="h-2 w-full overflow-hidden rounded-full bg-sb-line">
      <div className={cx('h-full rounded-full', fill)} style={{ width: `${v}%` }} />
    </div>
  );
};

// ─── Loading ────────────────────────────────────────────────────────────────

/** A still grey block standing in for content that is loading. Decorative: pair it with a status text. */
export const Skeleton: React.FC<{ className?: string }> = ({ className }) => <div aria-hidden="true" className={cx('sb-skeleton', className)} />;

/** A few skeleton lines inside a card-sized area, with the loading text for screen readers. */
export const SkeletonBlock: React.FC<{ label: string; lines?: number; className?: string; testId?: string }> = ({ label, lines = 3, className, testId }) => (
  <div aria-busy="true" className={cx('space-y-2.5', className)} data-testid={testId}>
    <span role="status" className="sr-only">
      {label}
    </span>
    {Array.from({ length: lines }, (_, i) => (
      <Skeleton key={i} className={cx('h-3.5', i === lines - 1 ? 'w-2/3' : 'w-full')} />
    ))}
  </div>
);

/** A still placeholder in the shape of a page while it loads: header, a wide card and three tiles. */
export const PageLoading: React.FC<{ label: string }> = ({ label }) => (
  <Page>
    <div aria-busy="true" className="space-y-6">
      <span role="status" className="sr-only">
        {label}…
      </span>
      <div className="space-y-2.5">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-full max-w-xl" />
      </div>
      <div className={cx(cardClass, 'space-y-3 p-5')}>
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-3.5 w-full" />
        <Skeleton className="h-3.5 w-5/6" />
        <Skeleton className="h-9 w-36" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className={cx(cardClass, 'space-y-3 p-5')}>
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-7 w-16" />
            <Skeleton className="h-3.5 w-32" />
          </div>
        ))}
      </div>
    </div>
  </Page>
);

// ─── Form fields ────────────────────────────────────────────────────────────

// ─── Dialog ─────────────────────────────────────────────────────────────────

/** A panel that slides in from the right over the page, for longer reading such as a score receipt. */
export const Sheet: React.FC<{ title: string; description?: React.ReactNode; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; testId?: string }> = ({
  title,
  description,
  onClose,
  children,
  footer,
  testId,
}) => (
  <DialogFrame onClose={onClose} label={title} side="right">
    <div className="sb-ui sb-sheet flex h-full w-full max-w-2xl flex-col border-l border-sb-line bg-white font-sb-body text-sb-ink" data-testid={testId}>
      <div className="flex items-start justify-between gap-3 border-b border-sb-line px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 className="font-sb-heading text-lg font-semibold">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-sb-muted">{description}</p>}
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className={cx('inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-sb-muted hover:bg-sb-page', focusRing)}>
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-5 py-5 text-sm sm:px-6">{children}</div>
      {footer && <div className="border-t border-sb-line px-5 py-3 text-xs text-sb-muted sm:px-6">{footer}</div>}
    </div>
  </DialogFrame>
);

/** A modal dialog: focus stays inside, Escape closes it, focus returns to what opened it. */
export const Dialog: React.FC<{ title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; testId?: string }> = ({ title, onClose, children, footer, testId }) => {
  const id = useId();
  return (
    <DialogFrame onClose={onClose} label={title}>
      <div className="sb-ui sb-enter flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-sb-lg border border-sb-line bg-white font-sb-body text-sb-ink sm:rounded-sb-lg" data-testid={testId} aria-describedby={id}>
        <div className="flex items-start justify-between gap-3 border-b border-sb-line px-5 py-4">
          <h2 className="font-sb-heading text-lg font-semibold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className={cx('inline-flex h-8 w-8 items-center justify-center rounded-md text-sb-muted hover:bg-sb-page', focusRing)}>
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div id={id} className="overflow-y-auto px-5 py-4 text-sm">
          {children}
        </div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-sb-line px-5 py-3">{footer}</div>}
      </div>
    </DialogFrame>
  );
};

