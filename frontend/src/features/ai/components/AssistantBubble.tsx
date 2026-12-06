import React from 'react';
import { MessageCircle } from 'lucide-react';
import { cx, focusRing } from '../../../design/sb';
import { AssistantPanel } from './AssistantPanel';

/**
 * The round assistant button at the bottom right of every signed-in page, and its chat panel.
 * On phones it sits above the bottom tab bar (4rem plus the safe area) so it never covers it.
 */
export const AssistantBubble: React.FC<{ open: boolean; onOpen: () => void; onClose: () => void }> = ({ open, onOpen, onClose }) => (
  <>
    {!open && (
      <button
        type="button"
        onClick={onOpen}
        aria-label="Open the assistant"
        data-testid="assistant-bubble"
        className={cx(
          'sb-ui fixed right-4 z-40 inline-flex h-14 w-14 items-center justify-center rounded-full bg-sb-accent text-white shadow-lg transition-colors hover:bg-sb-accent-hover md:right-6',
          'bottom-[calc(5rem+env(safe-area-inset-bottom))] md:bottom-6',
          focusRing
        )}
      >
        <MessageCircle className="h-6 w-6" aria-hidden="true" />
      </button>
    )}
    {open && <AssistantPanel onClose={onClose} />}
  </>
);
