import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  PenLine,
  RefreshCw,
  Sparkles,
  Upload,
} from 'lucide-react';
import apiClient from '../../../lib/axios';
import { useAuthStore } from '../../../store/authStore';
import { useToast } from '../../../components/composite/Toast';
import { auroraButtonClass } from '../../../design/aurora/buttonStyles';
import { Notice, Pill } from '../../../design/aurora/kit';
import { Bar } from '../../../design/aurora/ui';
import {
  fetchResumeDraft,
  fetchUnifiedProfile,
  invalidateProfileIntelligence,
  saveUnifiedProfile,
  type ResumeDraftResponse,
  type SaveUnifiedProfilePayload,
} from '../../profile/profileApi';
import { ManualProfileForm } from './ManualProfileForm';

export type OnboardingInitialMode = 'choice' | 'resume' | 'manual' | 'edit';

interface DualModeOnboardingFlowProps {
  initialMode?: OnboardingInitialMode;
  onComplete?: () => void;
}

const ALLOWED_MIME = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];
const MAX_SIZE_BYTES = 5 * 1024 * 1024;

export const DualModeOnboardingFlow: React.FC<DualModeOnboardingFlowProps> = ({
  initialMode = 'choice',
  onComplete,
}) => {
  const { user, updateUser } = useAuthStore();
  const { addToast } = useToast();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<OnboardingInitialMode>(initialMode);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isPollingResume, setIsPollingResume] = useState(false);
  const [extractionStage, setExtractionStage] = useState<string>('queued');
  const [extractionNotice, setExtractionNotice] = useState<string | null>(null);
  const [pollingElapsedSec, setPollingElapsedSec] = useState(0);
  const [resumeDraftData, setResumeDraftData] = useState<ResumeDraftResponse | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Load current unified profile when editing or checking for existing resume
  const { data: existingProfile, isLoading: isLoadingProfile } = useQuery({
    queryKey: ['unifiedProfile'],
    queryFn: fetchUnifiedProfile,
    enabled: Boolean(user),
  });

  // Reconnect automatically if the user refreshes while a background resume extraction is still running
  useEffect(() => {
    if (!user || mode !== 'resume' || isPollingResume || resumeDraftData) return;
    let cancelled = false;
    apiClient
      .get('/resumes/me')
      .then(res => {
        const resume = res.data?.data?.resume;
        if (cancelled || !resume) return;
        if (resume.parsingStatus === 'pending' || resume.parsingStatus === 'processing') {
          setExtractionStage(resume.extractionStage || 'reading_document');
          setIsPollingResume(true);
        }
      })
      .catch(() => {
        // Ignore if no resume exists yet
      });
    return () => {
      cancelled = true;
    };
  }, [user, mode, isPollingResume, resumeDraftData]);

  // Poll resume extraction status when in resume upload mode and waiting for completion
  useEffect(() => {
    if (!isPollingResume) return;
    let cancelled = false;
    setPollingElapsedSec(0);
    const secTimer = window.setInterval(() => {
      if (!cancelled) setPollingElapsedSec(s => s + 1);
    }, 1000);
    const timer = window.setInterval(async () => {
      try {
        const res = await apiClient.get('/resumes/me');
        const resume = res.data?.data?.resume;
        if (cancelled || !resume) return;

        if (resume.extractionStage) {
          setExtractionStage(resume.extractionStage);
        }

        if (resume.parsingStatus === 'completed') {
          window.clearInterval(timer);
          window.clearInterval(secTimer);
          setExtractionStage('ready');
          const meta = resume.extractionMetadata;
          if (meta?.extractionQuality === 'partial' || (Array.isArray(meta?.warnings) && meta.warnings.length > 0)) {
            const firstWarning = meta?.warnings?.[0];
            setExtractionNotice(
              firstWarning ||
                'Deterministic extraction succeeded; optional local AI enhancement was unavailable or timed out.'
            );
          } else {
            setExtractionNotice(null);
          }
          const draftRes = await fetchResumeDraft();
          if (!cancelled) {
            setIsPollingResume(false);
            if (draftRes?.draft) {
              setResumeDraftData(draftRes);
            } else {
              setUploadError('Resume parsed, but no structured details were found. Please enter details manually.');
            }
          }
        } else if (resume.parsingStatus === 'failed') {
          window.clearInterval(timer);
          window.clearInterval(secTimer);
          setExtractionStage('failed');
          setIsPollingResume(false);
          setUploadError(
            resume.parsingError ||
              'Resume parsing failed. You can retry extraction or enter your details manually.'
          );
        }
      } catch {
        // Keep polling on transient errors
      }
    }, 2000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.clearInterval(secTimer);
    };
  }, [isPollingResume]);

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);

    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!ALLOWED_MIME.includes(file.type) && ext !== 'pdf' && ext !== 'docx') {
      setUploadError('Please upload a PDF or DOCX resume file.');
      return;
    }
    if (file.size === 0) {
      setUploadError('The selected file is empty.');
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      setUploadError('Resume file must be 5 MB or smaller.');
      return;
    }

    const formData = new FormData();
    formData.append('resume', file);

    try {
      setUploadProgress(5);
      const hasActive = Boolean(existingProfile?.hasActiveResume);
      const endpoint = hasActive ? '/resumes/replace' : '/resumes/upload';
      const method = hasActive ? 'put' : 'post';

      await apiClient.request({
        url: endpoint,
        method,
        data: formData,
        timeout: 60000,
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: evt => {
          if (evt.total) {
            setUploadProgress(Math.round((evt.loaded / evt.total) * 100));
          }
        },
      });

      setUploadProgress(null);
      setResumeDraftData(null);
      setExtractionNotice(null);
      setExtractionStage('reading_document');
      setIsPollingResume(true);
    } catch (err: unknown) {
      setUploadProgress(null);
      const message =
        (err as { message?: string })?.message || 'Failed to upload resume. Please try again.';
      setUploadError(message);
    }
  };

  const handleLoadExistingResumeDraft = async () => {
    setUploadError(null);
    try {
      const draftRes = await fetchResumeDraft();
      if (draftRes.parsingStatus === 'pending' || draftRes.parsingStatus === 'processing') {
        setIsPollingResume(true);
        return;
      }
      if (!draftRes.draft) {
        setUploadError('No parsed data available yet. Please upload a new resume.');
        return;
      }
      setResumeDraftData(draftRes);
    } catch (err: unknown) {
      setUploadError((err as { message?: string })?.message || 'Could not load resume draft.');
    }
  };

  const handleSaveProfile = async (payload: SaveUnifiedProfilePayload) => {
    setIsSaving(true);
    setSaveError(null);
    try {
      const saved = await saveUnifiedProfile(payload);
      updateUser({
        fullName: saved.basicInfo.fullName,
        phone: saved.basicInfo.phone,
        primaryCareerDomain: saved.careerPreferences.preferredDomains[0] || '',
        secondaryCareerDomains: saved.careerPreferences.careerInterests,
        targetRole: saved.careerPreferences.targetRoles[0] || '',
        onboardingCompleted: true,
        profileCompleted: true,
        profileSource: saved.profileSource,
      });
      invalidateProfileIntelligence(queryClient);
      addToast({ type: 'success', message: 'Career profile saved! Matches, readiness, and roadmap updated.' });
      onComplete?.();
    } catch (err: unknown) {
      const msg =
        (err as { message?: string })?.message || 'Failed to save your career profile.';
      setSaveError(msg);
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  // =========================================================================
  // VIEW 1: CHOICE SCREEN
  // =========================================================================
  if (mode === 'choice') {
    return (
      <div className="space-y-6">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-aurora-violet/10 text-aurora-violet text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            Unified Career Intelligence
          </div>
          <h2 className="text-2xl font-bold text-aurora-ink tracking-tight">
            Create Your Career Profile
          </h2>
          <p className="text-sm text-aurora-muted">
            Choose how you would like to provide your career information. Both options feed into the
            same SkillBridge skill-intelligence, readiness, and roadmap engine.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Option 1: Upload Resume */}
          <button
            type="button"
            onClick={() => setMode('resume')}
            className="group text-left rounded-2xl border-2 border-aurora-line bg-white p-6 hover:border-aurora-violet hover:shadow-aurora-md transition-all flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl bg-aurora-violet/10 text-aurora-violet flex items-center justify-center group-hover:scale-105 transition-transform">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-aurora-ink">Upload Your Resume</h3>
                  <Pill tone="violet">PDF / DOCX</Pill>
                </div>
                <p className="text-xs text-aurora-muted mt-1.5 leading-relaxed">
                  Automatically extract your personal details, education, skills, work experience,
                  projects, and certifications — then review and edit before saving.
                </p>
              </div>
            </div>
            <div className="text-xs font-semibold text-aurora-violet inline-flex items-center gap-1">
              Upload & Review Resume →
            </div>
          </button>

          {/* Option 2: Enter Details Manually */}
          <button
            type="button"
            onClick={() => setMode('manual')}
            className="group text-left rounded-2xl border-2 border-aurora-line bg-white p-6 hover:border-emerald-500 hover:shadow-aurora-md transition-all flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl bg-emerald-500/10 text-emerald-700 flex items-center justify-center group-hover:scale-105 transition-transform">
                <PenLine className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-aurora-ink">Enter Details Manually</h3>
                  <Pill tone="mint">No Resume Needed</Pill>
                </div>
                <p className="text-xs text-aurora-muted mt-1.5 leading-relaxed">
                  Build your career profile step by step with structured sections for education,
                  normalized skills, projects, optional experience, and career goals.
                </p>
              </div>
            </div>
            <div className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1">
              Build Profile Step by Step →
            </div>
          </button>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: RESUME UPLOAD -> EXTRACTION -> REVIEW & EDIT
  // =========================================================================
  if (mode === 'resume') {
    if (resumeDraftData?.draft) {
      const diff = resumeDraftData.diff;
      const hasExisting = Boolean(diff?.hasExistingProfile);
      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <div className="text-xs space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold text-emerald-950">
                    Extracted from {resumeDraftData.fileName}
                    {typeof resumeDraftData.atsScore === 'number'
                      ? ` · Completeness ${resumeDraftData.atsScore}%`
                      : ''}
                  </p>
                  {(() => {
                    const summary = resumeDraftData.draft?.extractionSummary;
                    const label =
                      summary?.status === 'extracted'
                        ? 'Extracted successfully'
                        : summary?.status === 'partial'
                          ? 'Partially extracted'
                          : 'Requires review';
                    return (
                      <Pill tone={summary?.status === 'extracted' ? 'mint' : 'violet'}>
                        {label}
                        {summary ? ` (${summary.populatedCount}/${summary.totalSections} sections)` : ''}
                      </Pill>
                    );
                  })()}
                </div>
                {hasExisting && diff ? (
                  <p className="text-emerald-800 mt-0.5">
                    Found {diff.newSkillsCount} new skill(s), {diff.newProjectsCount} new project(s),{' '}
                    {diff.newEducationCount} new education record(s). Review and choose merge or
                    replace on the final step.
                  </p>
                ) : (
                  <p className="text-emerald-800 mt-0.5">
                    Review or edit extracted details, complete any missing fields
                    {resumeDraftData.draft?.extractionSummary?.missingSections?.length
                      ? ` (${resumeDraftData.draft.extractionSummary.missingSections.join(', ')})`
                      : ''}
                    , and save.
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setResumeDraftData(null)}
              className={auroraButtonClass('ghost', 'md')}
            >
              Upload Different File
            </button>
          </div>

          <ManualProfileForm
            initialData={resumeDraftData.draft}
            mode={hasExisting ? 'merge' : 'resume_review'}
            userEmail={user?.email || ''}
            userName={user?.fullName || ''}
            onSubmit={handleSaveProfile}
            onBackToChoice={() => {
              setResumeDraftData(null);
              setMode('choice');
            }}
            isSubmitting={isSaving}
            submitError={saveError}
          />
        </div>
      );
    }

    return (
      <div className="space-y-5 max-w-2xl mx-auto">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setMode('choice')}
            className={auroraButtonClass('ghost', 'md')}
          >
            <ArrowLeft className="w-4 h-4" /> Back to options
          </button>
          <Pill tone="violet">Option 1 · Resume Extraction</Pill>
        </div>

        <div className="rounded-2xl border-2 border-dashed border-aurora-line bg-white p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-aurora-violet/10 text-aurora-violet flex items-center justify-center mx-auto">
            <Upload className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-aurora-ink">Upload Your Resume (PDF or DOCX)</h3>
            <p className="text-xs text-aurora-muted mt-1 max-w-md mx-auto">
              SkillBridge extracts your skills, education, projects, and experience locally first,
              then lets you review and edit everything before saving.
            </p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
            onChange={e => handleFileSelected(e.target.files?.[0])}
          />

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={uploadProgress !== null || isPollingResume}
              onClick={() => fileInputRef.current?.click()}
              className={auroraButtonClass('primary', 'lg')}
            >
              <Upload className="w-4 h-4" />
              {existingProfile?.hasActiveResume ? 'Upload New Resume' : 'Choose PDF or DOCX File'}
            </button>

            {existingProfile?.hasActiveResume && !isPollingResume && (
              <button
                type="button"
                onClick={handleLoadExistingResumeDraft}
                className={auroraButtonClass('secondary', 'lg')}
              >
                <FileText className="w-4 h-4" /> Review Current Resume ({existingProfile.activeResumeFileName})
              </button>
            )}
          </div>

          <p className="text-[11px] text-aurora-muted">Maximum file size: 5 MB · PDF or DOCX</p>
        </div>

        {uploadProgress !== null && (
          <div className="rounded-xl border border-aurora-line bg-white p-4 space-y-2">
            <div className="flex justify-between text-xs font-medium text-aurora-ink">
              <span>Uploading resume...</span>
              <span>{uploadProgress}%</span>
            </div>
            <Bar value={uploadProgress} label="Resume upload progress" />
          </div>
        )}

        {isPollingResume && (() => {
          const normalizedStage =
            extractionStage === 'extracting_text'
              ? 'reading_document'
              : extractionStage === 'processing_ai'
                ? 'enhancing_ai'
                : extractionStage === 'mapping_profile'
                  ? 'preparing_review'
                  : extractionStage;
          const stageLabels: Record<string, string> = {
            queued: 'Uploading resume & queuing job...',
            reading_document: 'Reading document...',
            extracting_sections: 'Extracting sections...',
            identifying_skills: 'Identifying skills...',
            enhancing_ai: 'Enhancing with local AI...',
            preparing_review: 'Preparing review...',
            ready: 'Ready for review',
          };
          const steps = [
            { id: 'reading_document', label: 'Read doc' },
            { id: 'extracting_sections', label: 'Sections' },
            { id: 'identifying_skills', label: 'Skills' },
            { id: 'enhancing_ai', label: 'Local AI' },
            { id: 'preparing_review', label: 'Review' },
          ];
          const activeOrder = steps.findIndex(x => x.id === normalizedStage);

          return (
            <div className="rounded-xl border border-aurora-violet/30 bg-aurora-violet/5 p-4 space-y-3" data-testid="extraction-progress">
              <div className="flex items-center gap-3">
                <RefreshCw className="w-5 h-5 text-aurora-violet animate-spin shrink-0" />
                <div className="text-xs space-y-0.5">
                  <p className="font-semibold text-aurora-ink">
                    {stageLabels[normalizedStage] || 'Extracting skills & career sections...'}
                  </p>
                  <p className="text-aurora-muted">
                    {pollingElapsedSec >= 20
                      ? `Still running (${pollingElapsedSec}s) — scanned PDFs or optional AI enrichment can take a few extra seconds. Your resume is safely saved.`
                      : 'Your resume is saved and processed in the background. Deterministic extraction runs first.'}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-5 gap-1.5 text-[11px] font-medium">
                {steps.map((st, idx) => {
                  const done = activeOrder > idx || normalizedStage === 'ready';
                  const active = st.id === normalizedStage;
                  return (
                    <div
                      key={st.id}
                      className={`rounded-lg px-2 py-1 text-center border ${
                        done
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : active
                            ? 'bg-aurora-violet/10 border-aurora-violet/40 text-aurora-violet font-semibold'
                            : 'bg-white/70 border-aurora-line text-aurora-muted'
                      }`}
                    >
                      {st.label}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {extractionNotice && !isPollingResume && (
          <Notice tone="warning">{extractionNotice}</Notice>
        )}

        {uploadError && (
          <div className="space-y-2">
            <Notice tone="error">{uploadError}</Notice>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  setUploadError(null);
                  setExtractionStage('queued');
                  try {
                    await apiClient.post('/resumes/reprocess');
                    setIsPollingResume(true);
                  } catch (e: unknown) {
                    setUploadError((e as { message?: string })?.message || 'Retry could not be started.');
                  }
                }}
                className={auroraButtonClass('secondary', 'md')}
              >
                <RefreshCw className="w-4 h-4" /> Retry Extraction
              </button>
            </div>
          </div>
        )}

        <div className="text-center">
          <button
            type="button"
            onClick={() => setMode('manual')}
            className="text-xs font-semibold text-aurora-violet hover:underline"
          >
            Don&apos;t have a resume handy? Switch to manual entry instead →
          </button>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 3: MANUAL ENTRY OR FULL PROFILE EDIT
  // =========================================================================
  if (mode === 'edit' && isLoadingProfile) {
    return (
      <div className="py-10 text-center text-sm text-aurora-muted">Loading your unified profile...</div>
    );
  }

  return (
    <ManualProfileForm
      initialData={mode === 'edit' ? existingProfile : undefined}
      mode="manual"
      userEmail={user?.email || existingProfile?.basicInfo?.email || ''}
      userName={user?.fullName || existingProfile?.basicInfo?.fullName || ''}
      draftStorageKey={mode === 'manual' && user?.id ? `sb-manual-profile-draft-${user.id}` : undefined}
      onSubmit={handleSaveProfile}
      onBackToChoice={mode === 'manual' ? () => setMode('choice') : undefined}
      isSubmitting={isSaving}
      submitError={saveError}
    />
  );
};
