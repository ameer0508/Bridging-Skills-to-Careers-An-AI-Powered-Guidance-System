/**
 * Class names and helpers shared by the Career Lab panels and the other lab-style screens
 * (Aurora Elite).
 */
// The error's own message, or the fallback (the same helper as lib/collections' messageOf)
export { messageOf as errorText } from '../../lib/collections';
export { formatDate, formatDateTime } from '../sb/styles';

export const panelClass = 'rounded-[28px] border border-aurora-line bg-white p-5 shadow-aurora-md sm:p-6 space-y-5';
export const fieldClass =
  'rounded-2xl border border-aurora-line bg-white px-3.5 py-2.5 text-sm text-aurora-ink placeholder:text-aurora-muted shadow-aurora-sm focus:border-aurora-violet focus:outline-none focus:ring-2 focus:ring-aurora-violet/30 disabled:opacity-60';
export const labelClass = 'text-xs font-semibold text-aurora-muted';
export const primaryButton =
  'inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-white shadow-aurora-sm transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-aurora-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aurora-violet focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 motion-reduce:transform-none [background:var(--aurora-gradient-action)]';
export const quietButton =
  'inline-flex items-center justify-center gap-1.5 rounded-full border border-aurora-line bg-white px-3.5 py-2 text-sm font-semibold text-aurora-ink shadow-aurora-sm transition-colors hover:border-aurora-lavender hover:text-aurora-indigo focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aurora-violet disabled:cursor-not-allowed disabled:opacity-50';
