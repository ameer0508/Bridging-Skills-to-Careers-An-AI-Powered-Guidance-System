import React, { useRef } from 'react';
import { useDialogBehaviour } from '../../../design/aurora/useDialogBehaviour';
import { GlassPanel } from '../../../components/experience/workspace';
import { Portal } from '../../../components/primitives/Portal/Portal';
import { DualModeOnboardingFlow } from './DualModeOnboardingFlow';

export interface CareerDomainOnboardingModalProps {
  isOpen: boolean;
  onComplete?: () => void;
}

export const CareerDomainOnboardingModal: React.FC<CareerDomainOnboardingModalProps> = ({
  isOpen,
  onComplete,
}) => {
  const frameRef = useRef<HTMLDivElement>(null);
  // Onboarding must be finished, so Escape does not close it; focus still moves in and stays in
  useDialogBehaviour(isOpen, () => undefined, frameRef);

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
          <GlassPanel className="p-6 sm:p-8 max-h-[90vh] overflow-y-auto shadow-aurora-lg">
            <DualModeOnboardingFlow initialMode="choice" onComplete={onComplete} />
          </GlassPanel>
        </div>
      </div>
    </Portal>
  );
};

export default CareerDomainOnboardingModal;
