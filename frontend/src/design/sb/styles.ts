/** Class helpers for the core look; the components are in ui.tsx. */

export const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ');

/** The visible keyboard focus ring used by every control on these pages. */
export const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sb-accent focus-visible:ring-offset-2 focus-visible:ring-offset-white';

// ─── Buttons ────────────────────────────────────────────────────────────────

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md';

const VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-sb-accent text-white hover:bg-sb-accent-hover border border-sb-accent hover:border-sb-accent-hover',
  secondary: 'bg-white text-sb-ink border border-sb-line-strong hover:bg-sb-page',
  ghost: 'bg-transparent text-sb-accent border border-transparent hover:bg-sb-accent-soft',
  danger: 'bg-white text-sb-danger border border-sb-line-strong hover:bg-sb-danger-soft',
};
const SIZE: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-[13px] gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
};

/** Class names for a button or a link styled as one. One primary action per section. */
export const buttonClass = (variant: ButtonVariant = 'secondary', size: ButtonSize = 'md', extra?: string) =>
  cx(
    'inline-flex shrink-0 items-center justify-center rounded-[10px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50',
    VARIANT[variant],
    SIZE[size],
    focusRing,
    extra
  );

export const cardClass = 'rounded-sb-lg border border-sb-line bg-sb-card';
/** A card with the usual inner padding, for sections that draw their own heading. */
export const cardPadded = 'rounded-sb-lg border border-sb-line bg-sb-card p-5 sm:p-6';

export const inputClass = cx(
  'h-10 w-full rounded-[10px] border border-sb-line-strong bg-white px-3 text-sm text-sb-ink placeholder:text-sb-muted/80',
  'focus:border-sb-accent focus:outline-none focus:ring-2 focus:ring-sb-accent/30'
);
export const labelClass = 'mb-1 block text-[13px] font-medium text-sb-ink';

/** Formats an ISO date as "3 Dec 2026"; empty for a missing or invalid date. */
export const formatDate = (raw?: string | null): string => {
  if (!raw) return '';
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

/** Formats a "2026-03" month key as "Mar 2026" (read in UTC, so the month never shifts). */
export const formatMonth = (month: string): string =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', year: 'numeric', timeZone: 'UTC' });

/** Formats a date and time as "3 Dec 2026, 14:05"; empty for a missing or invalid date. */
export const formatDateTime = (raw?: string | Date | null): string => {
  if (!raw) return '';
  const d = new Date(raw);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
};
