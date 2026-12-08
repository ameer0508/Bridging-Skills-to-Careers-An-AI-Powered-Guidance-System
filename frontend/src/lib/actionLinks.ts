export type SafeActionTarget =
  | { kind: 'external'; href: string }
  | { kind: 'internal'; to: string }
  | { kind: 'invalid'; reason: string };

const ALLOWED_INTERNAL_PREFIXES = [
  '/roadmaps',
  '/careers',
  '/skills',
  '/interviews',
  '/interview-agent',
  '/opportunities',
  '/profile',
  '/readiness',
  '/ai',
  '/learning-agent',
  '/career-lab',
  '/recommendations',
  '/resume',
];

/**
 * Validates a recommendation or roadmap `actionLink` before rendering or navigating.
 * External links must be valid http(s) URLs; internal links must match a known SPA route.
 * Never silently falls back to `/resume`.
 */
export function getSafeActionTarget(raw?: string | null): SafeActionTarget {
  const link = (raw || '').trim();
  if (!link) {
    return { kind: 'invalid', reason: 'No official resource URL is attached to this step yet.' };
  }

  if (/^https?:\/\//i.test(link)) {
    try {
      const parsed = new URL(link);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return { kind: 'external', href: parsed.toString() };
      }
    } catch {
      return { kind: 'invalid', reason: 'The attached resource URL is malformed.' };
    }
  }

  if (link.startsWith('/') && ALLOWED_INTERNAL_PREFIXES.some(p => link === p || link.startsWith(`${p}/`) || link.startsWith(`${p}?`))) {
    return { kind: 'internal', to: link };
  }

  return { kind: 'invalid', reason: 'This step does not have a valid external or internal destination.' };
}
