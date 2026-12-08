import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { FileText, GraduationCap, PenLine, Sparkles } from 'lucide-react';
import apiClient from '../../lib/axios';
import { useAuthStore } from '../../store/authStore';
import { useToast } from '../../components/composite/Toast';
import { AIThinkingAnimation } from '../../components/experience';
import { fetchUnifiedProfile } from '../../features/profile/profileApi';
import {
  CareerIdentityHero,
  CareerIdentityCompleteness,
  CareerDirectionDeck,
  ProfessionalStorySection,
  ProfessionalEvidenceLedger,
  CareerPreferencesEditor,
  ExperiencePreferencesDeck,
  AccountSecurityPrivacyCard,
  FinalYearProfileBuilderModal,
} from '../../features/profile/components';

export const CareerIdentityWorkspace: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const { user, clearSession, updateUser, refreshToken } = useAuthStore();

  const [isDirectionEditorOpen, setIsDirectionEditorOpen] = useState(false);
  const [isFinalYearModalOpen, setIsFinalYearModalOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<'all' | 'identity' | 'direction' | 'evidence' | 'preferences' | 'security'>('all');

  // Query 1: Real Profile Data from /users/me
  const {
    data: profileData,
    isLoading: isProfileLoading,
  } = useQuery({
    queryKey: ['userProfile'],
    queryFn: async () => {
      const res = await apiClient.get('/users/me');
      return res.data.data;
    },
  });

  // Query 1b: Unified Structured Profile from /users/me/profile
  const { data: unifiedProfile } = useQuery({
    queryKey: ['unifiedProfile'],
    queryFn: fetchUnifiedProfile,
  });

  // Query 2: Real Active Resume Metadata from /resumes/me
  const {
    data: resumeData,
  } = useQuery({
    queryKey: ['activeResume'],
    queryFn: async () => {
      try {
        const res = await apiClient.get('/resumes/me');
        return res.data.data.resume;
      } catch {
        return null;
      }
    },
  });

  // Query 3: Real Skills on Profile from /skills/me
  const {
    data: skillsData,
  } = useQuery({
    queryKey: ['skills', 'me'],
    queryFn: async () => {
      try {
        const res = await apiClient.get('/skills/me');
        return res.data.data;
      } catch {
        return { totalSkills: 0, categories: {} };
      }
    },
  });

  // Query 4: Real Career Match Fits from /careers/matches
  const { data: matchesData } = useQuery({
    // The bare list is cached under its own key: ['careers', 'matches'] holds { matches }
    queryKey: ['careers', 'matches', 'list'],
    queryFn: async () => {
      try {
        const res = await apiClient.get('/careers/matches');
        return res.data.data.matches || [];
      } catch {
        return [];
      }
    },
  });

  // Query 5: Real Interview Simulation Telemetry from /interview/history
  const { data: interviewData } = useQuery({
    queryKey: ['interview', 'history'],
    queryFn: async () => {
      try {
        const res = await apiClient.get('/interviews/history');
        return res.data.data;
      } catch {
        return { sessions: [], averageScore: null };
      }
    },
  });

  const profile = profileData || user;
  const matches = matchesData || [];
  const topMatch = matches[0] || null;
  const totalSkills = skillsData?.totalSkills || 0;
  const interviewsCount = interviewData?.sessions?.length || 0;
  const interviewsAvgScore = interviewData?.averageScore || null;

  // Mutation 1: Update Identity (Name, Avatar, Location)
  const identityMutation = useMutation({
    mutationFn: async (payload: { fullName: string; avatar: string; location: string }) => {
      const res = await apiClient.put('/users/me', payload);
      return res.data.data;
    },
    onSuccess: (data) => {
      updateUser({
        fullName: data.fullName,
        avatar: data.avatar,
      });
      queryClient.invalidateQueries({ queryKey: ['userProfile'] });
      addToast({
        type: 'success',
        message: 'Personal identity updated successfully.',
      });
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Identity update failed';
      addToast({ type: 'error', message: msg });
    },
  });

  // Mutation 2: Update Bio / Professional Narrative
  const bioMutation = useMutation({
    mutationFn: async (newBio: string) => {
      const res = await apiClient.put('/users/me', { bio: newBio });
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['userProfile'] });
      addToast({
        type: 'success',
        message: 'Professional narrative saved.',
      });
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Failed to save narrative';
      addToast({ type: 'error', message: msg });
    },
  });

  // Mutation 3: Update Career Direction & Preferences
  const careerPreferencesMutation = useMutation({
    mutationFn: async (payload: {
      primaryCareerDomain: string;
      secondaryCareerDomains: string[];
      targetRole: string;
      experienceLevel: string;
    }) => {
      const res = await apiClient.put('/users/me', {
        ...payload,
        onboardingCompleted: true,
      });
      return res.data.data;
    },
    onSuccess: (data) => {
      updateUser({
        primaryCareerDomain: data.primaryCareerDomain,
        secondaryCareerDomains: data.secondaryCareerDomains,
        targetRole: data.targetRole,
        targetCareerId: data.targetCareerId,
        onboardingCompleted: true,
      });
      // Invalidate all downstream intelligence queries
      queryClient.invalidateQueries({ queryKey: ['userProfile'] });
      queryClient.invalidateQueries({ queryKey: ['career-snapshot'] });
      queryClient.invalidateQueries({ queryKey: ['careers'] });
      queryClient.invalidateQueries({ queryKey: ['readiness'] });
      queryClient.invalidateQueries({ queryKey: ['recommendations'] });
      queryClient.invalidateQueries({ queryKey: ['roadmap'] });
      queryClient.invalidateQueries({ queryKey: ['orchestrator'] });
      addToast({
        type: 'success',
        message: 'Career direction recalibrated across SkillBridge.',
      });
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Failed to save career preferences';
      addToast({ type: 'error', message: msg });
    },
  });

  // Mutation 4: Secure Logout via /auth/logout
  const logoutMutation = useMutation({
    mutationFn: async () => {
      if (refreshToken) {
        await apiClient.post('/auth/logout', { refreshToken });
      }
    },
    onSuccess: () => {
      clearSession();
      navigate('/login');
    },
    onError: () => {
      clearSession();
      navigate('/login');
    },
  });

  if (isProfileLoading) {
    return (
      <div className="w-full max-w-7xl mx-auto space-y-6 pb-12 px-4 tabular-nums">
        <div className="p-12 rounded-3xl border border-aurora-line bg-aurora-canvas/60 flex flex-col items-center justify-center space-y-4 min-h-[300px]">
          <AIThinkingAnimation statusText="Connecting to Career Identity Center..." />
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-7xl mx-auto space-y-8 pb-16 px-4 tabular-nums">
      {/* LOCAL STICKY SECTION NAVIGATOR */}
      <div className="sticky top-2 z-30 p-1.5 rounded-2xl bg-aurora-canvas/60 border border-aurora-line shadow-xl flex items-center justify-between gap-2 overflow-x-auto text-xs">
        <div className="flex items-center gap-1">
          {[
            { id: 'all', label: 'Complete Profile' },
            { id: 'identity', label: 'Identity & Story' },
            { id: 'direction', label: 'Career Direction' },
            { id: 'evidence', label: 'Evidence Ledger' },
            { id: 'preferences', label: 'Preferences' },
            { id: 'security', label: 'Security & Privacy' },
          ].map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => setActiveSection(sec.id as typeof activeSection)}
              className={`px-3.5 py-1.5 rounded-xl font-bold transition cursor-pointer whitespace-nowrap ${
                activeSection === sec.id
                  ? 'text-white [background:var(--aurora-gradient-action)] shadow-aurora-sm'
                  : 'text-aurora-muted hover:text-aurora-indigo hover:bg-aurora-canvas/60'
              }`}
            >
              {sec.label}
            </button>
          ))}
        </div>

        <span className="hidden sm:inline-block text-[10px] text-aurora-muted pr-3 uppercase">
          SkillBridge Career Identity Center
        </span>
      </div>

      {/* FINAL YEAR STUDENT HERO BANNER */}
      <div className="rounded-3xl border border-aurora-violet/30 bg-gradient-to-r from-aurora-violet/10 via-aurora-indigo/5 to-transparent p-5 sm:p-6 shadow-aurora-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl [background:var(--aurora-gradient-action)] text-white shadow-aurora-sm">
            <GraduationCap className="h-6 w-6" />
          </span>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h3 className="font-heading text-base font-bold text-aurora-ink">
                Final-Year Engineering Student Onboarding & Role Lock-In
              </h3>
              <span className="rounded-full bg-aurora-violet/15 px-2.5 py-0.5 text-xs font-semibold text-aurora-indigo whitespace-nowrap">
                1st–4th Year
              </span>
            </div>
            <p className="text-xs text-aurora-muted max-w-2xl leading-relaxed">
              Don&apos;t have a 2-page resume yet? Build your academic profile directly with your college degree, semester, CGPA, capstone projects, and lock in your target tech career role.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => navigate('/onboarding?mode=edit')}
            className="inline-flex items-center gap-2 rounded-2xl border border-aurora-violet/40 bg-white px-4 py-2.5 text-xs font-bold text-aurora-indigo shadow-aurora-sm hover:bg-aurora-violet/5 transition cursor-pointer"
          >
            <PenLine className="h-4 w-4" /> Edit Full Profile
          </button>
          <button
            type="button"
            onClick={() => navigate('/onboarding?mode=resume')}
            className="inline-flex items-center gap-2 rounded-2xl border border-aurora-line bg-white px-4 py-2.5 text-xs font-bold text-aurora-ink shadow-aurora-sm hover:bg-aurora-canvas transition cursor-pointer"
          >
            <FileText className="h-4 w-4" /> Upload &amp; Merge Resume
          </button>
          <button
            type="button"
            onClick={() => setIsFinalYearModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-2xl [background:var(--aurora-gradient-action)] px-4 py-2.5 text-xs font-bold text-white shadow-aurora-md hover:opacity-95 transition cursor-pointer"
          >
            <Sparkles className="h-4 w-4" /> Final-Year Profile Setup
          </button>
        </div>
      </div>

      {/* UNIFIED PROFILE STRUCTURED RECORDS SUMMARY */}
      {unifiedProfile && (
        <div className="rounded-2xl border border-aurora-line bg-white/90 p-4 sm:p-5 shadow-aurora-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-aurora-ink">
                Unified Career Record
              </span>
              <span className="rounded-full bg-aurora-violet/10 px-2.5 py-0.5 text-[11px] font-semibold text-aurora-violet capitalize">
                Source: {unifiedProfile.profileSource === 'none' ? 'Not set' : unifiedProfile.profileSource}
              </span>
            </div>
            <span className="text-xs text-aurora-muted">
              {unifiedProfile.flatSkills.length} normalized skill(s) · {unifiedProfile.education.length} education ·{' '}
              {unifiedProfile.projects.length} project(s) · {unifiedProfile.experience.length} experience ·{' '}
              {unifiedProfile.certifications.length} certification(s)
            </span>
          </div>
          {unifiedProfile.education.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {unifiedProfile.education.slice(0, 3).map((edu, i) => (
                <div key={i} className="rounded-xl border border-aurora-line bg-aurora-canvas/40 p-3">
                  <div className="font-semibold text-aurora-ink truncate">{edu.degree}</div>
                  <div className="text-aurora-muted truncate">{edu.institution || 'Institution not specified'}</div>
                  {(edu.specialization || edu.graduationYear || edu.grade) && (
                    <div className="text-[11px] text-aurora-muted mt-1">
                      {[edu.specialization, edu.graduationYear, edu.grade ? `Grade: ${edu.grade}` : '']
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <FinalYearProfileBuilderModal
        isOpen={isFinalYearModalOpen}
        onClose={() => setIsFinalYearModalOpen(false)}
      />

      {/* LAYER 01 — EDITORIAL CAREER IDENTITY HERO */}
      {(activeSection === 'all' || activeSection === 'identity') && (
        <section id="section-identity">
          <CareerIdentityHero
            fullName={profile?.fullName || ''}
            email={profile?.email || ''}
            avatarUrl={profile?.avatar || ''}
            targetRole={profile?.targetRole || ''}
            primaryCareerDomain={profile?.primaryCareerDomain || ''}
            location={profile?.location || ''}
            experienceLevel={profile?.experienceLevel || 'entry'}
            bio={profile?.bio || ''}
            onUpdateIdentity={async (data) => {
              await identityMutation.mutateAsync(data);
            }}
            isUpdating={identityMutation.isPending}
          />
        </section>
      )}

      {/* LAYER 02 — CAREER IDENTITY COMPLETENESS (5 PILLARS) */}
      {(activeSection === 'all' || activeSection === 'identity') && (
        <section id="section-completeness">
          <CareerIdentityCompleteness
            hasName={Boolean(profile?.fullName)}
            hasLocation={Boolean(profile?.location)}
            hasBio={Boolean(profile?.bio)}
            hasTargetRole={Boolean(profile?.targetRole)}
            hasDomain={Boolean(profile?.primaryCareerDomain)}
            hasResume={Boolean(resumeData?.originalFileName)}
            totalSkills={totalSkills}
            atsScore={resumeData?.atsScore}
            onNavigate={(route) => navigate(route)}
            onOpenStoryEditor={() => {
              const storySec = document.getElementById('section-story');
              storySec?.scrollIntoView({ behavior: 'smooth' });
            }}
            onOpenDirectionEditor={() => setIsDirectionEditorOpen(true)}
          />
        </section>
      )}

      {/* LAYER 03 — WHERE I'M HEADED • CAREER DIRECTION DECK */}
      {(activeSection === 'all' || activeSection === 'direction') && (
        <section id="section-direction">
          <CareerDirectionDeck
            targetRole={profile?.targetRole || ''}
            primaryCareerDomain={profile?.primaryCareerDomain || ''}
            secondaryCareerDomains={profile?.secondaryCareerDomains || []}
            topMatchScore={topMatch ? topMatch.matchScore : null}
            onNavigate={(route) => navigate(route)}
            onEditDirection={() => setIsDirectionEditorOpen(true)}
          />
        </section>
      )}

      {/* LAYER 04 — PROFESSIONAL STORY & NARRATIVE */}
      {(activeSection === 'all' || activeSection === 'identity') && (
        <section id="section-story">
          <ProfessionalStorySection
            bio={profile?.bio || ''}
            extractedResumeSummary={resumeData?.personalInfo?.summary || ''}
            onSaveBio={async (newBio) => {
              await bioMutation.mutateAsync(newBio);
            }}
            isSaving={bioMutation.isPending}
          />
        </section>
      )}

      {/* LAYER 05 — PROFESSIONAL EVIDENCE LEDGER */}
      {(activeSection === 'all' || activeSection === 'evidence') && (
        <section id="section-evidence">
          <ProfessionalEvidenceLedger
            resumeData={resumeData}
            totalSkills={totalSkills}
            skillCategories={skillsData?.categories}
            interviewsCount={interviewsCount}
            interviewsAvgScore={interviewsAvgScore}
            onNavigate={(route) => navigate(route)}
          />
        </section>
      )}

      {/* LAYER 06 — WORKSPACE & ENVIRONMENT PREFERENCES */}
      {(activeSection === 'all' || activeSection === 'preferences') && (
        <section id="section-preferences">
          <ExperiencePreferencesDeck />
        </section>
      )}

      {/* LAYER 07 — ACCOUNT SECURITY, PRIVACY & SESSION */}
      {(activeSection === 'all' || activeSection === 'security') && (
        <section id="section-security">
          <AccountSecurityPrivacyCard
            userId={profile?.id || profile?._id || ''}
            email={profile?.email || ''}
            role={profile?.role || 'User'}
            accountStatus={profile?.accountStatus || profile?.status || 'Active'}
            createdAt={profile?.createdAt}
            onLogout={() => logoutMutation.mutate()}
            isLoggingOut={logoutMutation.isPending}
          />
        </section>
      )}

      {/* MODAL: CAREER DIRECTION & DOMAIN PREFERENCES EDITOR */}
      <CareerPreferencesEditor
        isOpen={isDirectionEditorOpen}
        onClose={() => setIsDirectionEditorOpen(false)}
        currentPrimaryDomain={profile?.primaryCareerDomain || ''}
        currentSecondaryDomains={profile?.secondaryCareerDomains || []}
        currentTargetRole={profile?.targetRole || ''}
        currentExperienceLevel={profile?.experienceLevel || 'entry'}
        onSave={async (data) => {
          await careerPreferencesMutation.mutateAsync(data);
        }}
        isSaving={careerPreferencesMutation.isPending}
      />
    </div>
  );
};

export default CareerIdentityWorkspace;
