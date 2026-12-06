import React from 'react';
import { TextLink } from '../../../design/sb';
import type { CareerFocus } from '../careersApi';

/**
 * Which career a page is worked out for, with a link to Careers to change it. `viewingTitle` is
 * set when the page shows a career the student picked there instead of their focus career.
 */
export const CareerFocusLine: React.FC<{ focus: CareerFocus | null; viewingTitle?: string }> = ({ focus, viewingTitle }) => {
  const title = viewingTitle ?? focus?.title;
  if (!title) return null;
  const kind = viewingTitle ? 'other' : focus?.isTarget ? 'target' : 'closest';
  const career = <strong className="font-semibold text-sb-ink">{title}</strong>;
  return (
    <p className="text-sm text-sb-muted" data-testid="career-focus" data-kind={kind}>
      {kind === 'closest' ? (
        <>
          Based on your closest match, {career}. <TextLink to="/careers">Choose a target</TextLink>
        </>
      ) : (
        <>
          For: {career}
          {kind === 'other' ? ' (not your target)' : ''} · <TextLink to="/careers">Change</TextLink>
        </>
      )}
    </p>
  );
};
