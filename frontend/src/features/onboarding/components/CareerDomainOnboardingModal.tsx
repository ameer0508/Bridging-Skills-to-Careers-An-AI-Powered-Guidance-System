import React, { useRef } from 'react';
import { X } from 'lucide-react';
import { useDialogBehaviour } from '../../../design/aurora/useDialogBehaviour';
import { GlassPanel } from '../../../components/experience/workspace';
import { Portal } from '../../../components/primitives/Portal/Portal';
import { DualModeOnboardingFlow } from './DualModeOnboardingFlow';

export interface CareerDomainOnboardingModalProps {
  isOpen: boolean;
  onComplete?: () => void;
  onClose?: () => void;
}

export const CareerDomainOnboardingModal: React.FC<CareerDomainOnboardingModalProps> = ({
  isOpen,
  onComplete,
  onClose,
}) => {
  const frameRef = useRef<HTMLDivElement>(null);
  useDialogBehaviour(isOpen, () => onClose?.(), frameRef);

  if (!isOpen) return null;

  return (
    <Portal>
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/55 backdrop-blur-sm p-4 overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-label="Create Your Career Profile"
      >
        <div ref={frameRef} tabIndex={-1} className="w-full max-w-4xl my-auto">
          <GlassPanel className="relative p-6 sm:p-8 max-h-[90vh] overflow-y-auto shadow-aurora-lg">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close onboarding and finish later"
                title="Close and finish later"
                data-testid="onboarding-close-btn"
                className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-full border border-aurora-line bg-white/90 text-aurora-muted shadow-aurora-sm transition-colors hover:border-aurora-lavender hover:text-aurora-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aurora-violet"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            )}
            <DualModeOnboardingFlow initialMode="choice" onComplete={onComplete} />
          </GlassPanel>
        </div>
      </div>
    </Portal>
  );
};

export default CareerDomainOnboardingModal;
