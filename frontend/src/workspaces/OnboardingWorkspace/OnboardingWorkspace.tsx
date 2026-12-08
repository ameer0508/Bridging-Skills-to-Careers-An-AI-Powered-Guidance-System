import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageHeader } from '../../design/aurora/kit';
import { cardClass } from '../../design/aurora/ui';
import {
  DualModeOnboardingFlow,
  type OnboardingInitialMode,
} from '../../features/onboarding/components/DualModeOnboardingFlow';

export const OnboardingWorkspace: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawMode = searchParams.get('mode');
  const initialMode: OnboardingInitialMode =
    rawMode === 'resume' || rawMode === 'manual' || rawMode === 'edit' ? rawMode : 'choice';

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <PageHeader
        eyebrow="Career Profile Setup"
        title="Unified Profile Onboarding"
        lead="Upload your resume for automated extraction and review, or build your career profile manually step by step."
      />
      <div className={`${cardClass} p-6 sm:p-8`}>
        <DualModeOnboardingFlow
          initialMode={initialMode}
          onComplete={() => navigate('/home')}
        />
      </div>
    </div>
  );
};

export default OnboardingWorkspace;
