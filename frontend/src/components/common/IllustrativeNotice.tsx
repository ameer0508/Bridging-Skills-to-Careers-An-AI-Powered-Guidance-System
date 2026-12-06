import React from 'react';
import { Info } from 'lucide-react';

type NoticeKind = 'heuristic';

const COPY: Record<NoticeKind, { title: string; body: string }> = {
  heuristic: {
    title: 'Heuristic indicators',
    body: 'Figures in this section are estimates calculated in your browser from your current SkillBridge data. They are not measurements or predictions.',
  },
};

export interface IllustrativeNoticeProps {
  kind?: NoticeKind;
  /** Overrides the default explanation. */
  children?: React.ReactNode;
  className?: string;
}

/** Marks content that is not the user's own verified data, so rough estimates are never mistaken for real results. */
export const IllustrativeNotice: React.FC<IllustrativeNoticeProps> = ({ kind = 'heuristic', children, className = '' }) => (
  <div
    role="note"
    className={`flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 ${className}`}
  >
    <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
    <p className="leading-relaxed">
      <strong className="font-semibold text-amber-900">{COPY[kind].title}.</strong> {children ?? COPY[kind].body}
    </p>
  </div>
);

export default IllustrativeNotice;
