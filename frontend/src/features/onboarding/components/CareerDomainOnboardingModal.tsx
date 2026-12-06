import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '../../../lib/axios';
import { messageOf } from '../../../lib/collections';
import { useAuthStore } from '../../../store/authStore';
import { useToast } from '../../../components/composite/Toast';
import { DialogFrame } from '../../../design/aurora/DialogFrame';
import { Button, SkeletonBlock, cx, focusRing } from '../../../design/sb';
import { refreshAfterTargetChange, useCareerCatalog } from '../../careers/careersApi';
import type { CareerOption } from '../../careerLab/careerLabApi';
import { CAREER_DOMAINS, isInDomain } from '../careerDomains';

export interface CareerDomainOnboardingModalProps {
  isOpen: boolean;
}

/** "I'm not sure yet": no target is saved and pages use the closest match until one is chosen. */
const NOT_SURE = 'not-sure';

const optionClass = (selected: boolean) =>
  cx(
    'w-full rounded-sb border p-3 text-left transition-colors',
    selected ? 'border-sb-accent bg-sb-accent-soft' : 'border-sb-line bg-white hover:border-sb-line-strong hover:bg-sb-page',
    focusRing
  );

/**
 * First sign-in: the student picks a domain, then a real career from the catalogue as their
 * target. The target is what Home, Roadmap, Interview prep and Jobs are worked out for.
 */
export const CareerDomainOnboardingModal: React.FC<CareerDomainOnboardingModalProps> = ({ isOpen }) => {
  const { addToast } = useToast();
  const queryClient = useQueryClient();
  const updateUser = useAuthStore((s) => s.updateUser);
  const catalog = useCareerCatalog(isOpen);

  const [step, setStep] = useState<1 | 2>(1);
  const [domainId, setDomainId] = useState(CAREER_DOMAINS[0].id);
  const [choice, setChoice] = useState<string | null>(null);

  const domain = CAREER_DOMAINS.find((d) => d.id === domainId) ?? CAREER_DOMAINS[0];
  const careers = (catalog.data ?? []).filter((c) => isInDomain(c.domain, domainId));
  const career: CareerOption | null = careers.find((c) => c.id === choice) ?? null;

  const save = useMutation({
    mutationFn: async () => {
      const target = career ? { targetCareerId: career.id, targetRole: career.title } : {};
      return (await apiClient.put('/users/me', { primaryCareerDomain: domain.name, onboardingCompleted: true, ...target })).data.data;
    },
    onSuccess: (saved) => {
      updateUser({
        primaryCareerDomain: saved.primaryCareerDomain,
        targetRole: saved.targetRole,
        targetCareerId: saved.targetCareerId ?? undefined,
        onboardingCompleted: true,
        onboardingCompletedAt: saved.onboardingCompletedAt,
      });
      refreshAfterTargetChange(queryClient);
      addToast({ type: 'success', message: career ? `Target set: ${career.title}` : 'Saved. Choose a target career on Careers when you are ready.' });
    },
  });

  if (!isOpen) return null;

  return (
    <DialogFrame onClose={() => undefined} label="Set up your career goal">
      <div className="sb-ui sb-enter flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-t-sb-lg border border-sb-line bg-white font-sb-body text-sb-ink sm:rounded-sb-lg" data-testid="onboarding">
        <div className="border-b border-sb-line px-5 py-4">
          <h2 className="font-sb-heading text-lg font-semibold">Set up your career goal</h2>
          <p className="text-sm text-sb-muted">Step {step} of 2</p>
        </div>

        {step === 1 ? (
          <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4 text-sm">
            <div>
              <h3 className="font-semibold">Which area do you want to work in?</h3>
              <p className="text-sb-muted">The next step lists the careers in this area.</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {CAREER_DOMAINS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  aria-pressed={d.id === domainId}
                  onClick={() => {
                    setDomainId(d.id);
                    setChoice(null);
                  }}
                  className={optionClass(d.id === domainId)}
                >
                  <span className="block font-semibold text-sb-ink">{d.name}</span>
                  <span className="block text-xs text-sb-muted">{d.desc}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4 text-sm">
            <div>
              <h3 className="font-semibold">Which career are you aiming for?</h3>
              <p className="text-sb-muted">
                Your target is the career Home, Roadmap, Interview prep and Jobs are worked out for. You can change it at any time on Careers.
              </p>
            </div>
            {catalog.isLoading ? (
              <SkeletonBlock label="Loading careers" lines={4} />
            ) : catalog.isError ? (
              <p role="alert" className="text-sb-danger">
                The careers could not be loaded: {messageOf(catalog.error, 'please try again.')}
              </p>
            ) : careers.length === 0 ? (
              <p className="text-sb-muted">SkillBridge has no career in {domain.name} yet.</p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {careers.map((c) => (
                  <li key={c.id}>
                    <button type="button" aria-pressed={choice === c.id} onClick={() => setChoice(c.id)} className={optionClass(choice === c.id)}>
                      <span className="block font-semibold text-sb-ink">{c.title}</span>
                      <span className="block text-xs text-sb-muted">{c.category}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" aria-pressed={choice === NOT_SURE} onClick={() => setChoice(NOT_SURE)} className={optionClass(choice === NOT_SURE)}>
              <span className="block font-semibold text-sb-ink">I'm not sure yet</span>
              <span className="block text-xs text-sb-muted">Pages use the career your resume matches best until you choose a target.</span>
            </button>
            {save.isError && (
              <p role="alert" className="text-sb-danger">
                Your choice could not be saved: {messageOf(save.error, 'please try again.')}
              </p>
            )}
          </div>
        )}

        <div className="flex justify-between gap-2 border-t border-sb-line px-5 py-3">
          {step === 2 ? <Button onClick={() => setStep(1)}>Back</Button> : <span />}
          {step === 1 ? (
            <Button variant="primary" onClick={() => setStep(2)}>
              Continue
            </Button>
          ) : (
            <Button variant="primary" onClick={() => save.mutate()} disabled={!choice || save.isPending}>
              {save.isPending ? 'Saving…' : career ? `Set ${career.title} as my target` : 'Continue without a target'}
            </Button>
          )}
        </div>
      </div>
    </DialogFrame>
  );
};

export default CareerDomainOnboardingModal;
