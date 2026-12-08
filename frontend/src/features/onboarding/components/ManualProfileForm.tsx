import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Briefcase,
  Check,
  CheckCircle2,
  Code2,
  FolderGit2,
  GraduationCap,
  Plus,
  Search,
  Sparkles,
  Target,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { auroraButtonClass } from '../../../design/aurora/buttonStyles';
import { fieldClass, labelClass, Notice, Pill } from '../../../design/aurora/kit';
import { Bar } from '../../../design/aurora/ui';
import { CAREER_DOMAINS, SECONDARY_INTEREST_TAGS } from '../careerDomains';
import {
  classifyProfileSkill,
  createCustomCareer,
  fetchCareerCatalog,
  fetchSkillLexicon,
  type LexiconSkill,
  type ProfileCertification,
  type ProfileEducation,
  type ProfileExperience,
  type ProfileProject,
  type ProfileSkillGroups,
  type SaveUnifiedProfilePayload,
  type UnifiedProfile,
} from '../../profile/profileApi';

interface ManualProfileFormProps {
  initialData?: Partial<UnifiedProfile> | null;
  mode: 'manual' | 'resume_review' | 'merge';
  userEmail?: string;
  userName?: string;
  draftStorageKey?: string;
  onSubmit: (payload: SaveUnifiedProfilePayload) => Promise<void>;
  onBackToChoice?: () => void;
  isSubmitting?: boolean;
  submitError?: string | null;
}

const STEPS = [
  { id: 'basic', label: 'Basic Info', icon: UserIcon, optional: false },
  { id: 'education', label: 'Education', icon: GraduationCap, optional: false },
  { id: 'skills', label: 'Skills', icon: Code2, optional: false },
  { id: 'experience', label: 'Experience', icon: Briefcase, optional: true },
  { id: 'projects', label: 'Projects', icon: FolderGit2, optional: false },
  { id: 'certifications', label: 'Certifications', icon: Award, optional: true },
  { id: 'preferences', label: 'Goals & Review', icon: Target, optional: false },
] as const;

const SKILL_CATEGORIES: Array<{
  key: keyof ProfileSkillGroups;
  label: string;
  hint: string;
  lexMatch: (cat: string) => boolean;
}> = [
  {
    key: 'programmingLanguages',
    label: 'Programming Languages',
    hint: 'e.g. Python, JavaScript, TypeScript, Java, C++',
    lexMatch: c => /language|programming/i.test(c),
  },
  {
    key: 'frameworks',
    label: 'Frameworks & Technologies',
    hint: 'e.g. React, Node.js, FastAPI, Django, Spring Boot',
    lexMatch: c => /framework|library|frontend|backend|web/i.test(c),
  },
  {
    key: 'databases',
    label: 'Databases & Data Stores',
    hint: 'e.g. PostgreSQL, MongoDB, MySQL, Redis',
    lexMatch: c => /database|sql|data/i.test(c),
  },
  {
    key: 'tools',
    label: 'Tools & Cloud Platforms',
    hint: 'e.g. Docker, AWS, Git, Kubernetes, Linux',
    lexMatch: c => /cloud|devops|tool|platform|infra/i.test(c),
  },
  {
    key: 'technical',
    label: 'Core Technical Skills',
    hint: 'e.g. System Design, REST APIs, Machine Learning, CI/CD',
    lexMatch: c => !/language|programming|framework|library|frontend|backend|web|database|sql|cloud|devops|tool|platform|soft/i.test(c),
  },
  {
    key: 'softSkills',
    label: 'Soft & Professional Skills',
    hint: 'e.g. Problem Solving, Technical Writing, Agile Collaboration',
    lexMatch: c => /soft|communication|leadership/i.test(c),
  },
];

const SUGGESTED_ROLES_BY_DOMAIN: Record<string, string[]> = {
  'Software Engineering': ['Full Stack Developer', 'Backend Engineer', 'Frontend Engineer', 'Software Engineer'],
  'Cloud & DevOps': ['Cloud DevOps Engineer', 'Site Reliability Engineer', 'Platform Engineer'],
  'AI & Machine Learning': ['AI/ML Engineer', 'Applied ML Engineer', 'NLP Engineer'],
  'Data Science & Analytics': ['Data Scientist', 'Data Analyst', 'Analytics Engineer'],
  'Cybersecurity': ['Security Analyst', 'Application Security Engineer', 'SOC Analyst'],
  'Product & Design': ['Product Engineer', 'UI/UX Engineer', 'Technical Product Manager'],
};

const emptyEducation = (): ProfileEducation => ({
  institution: '',
  degree: '',
  specialization: '',
  startYear: '',
  graduationYear: '',
  grade: '',
  source: 'manual',
});

const emptyExperience = (): ProfileExperience => ({
  organization: '',
  jobTitle: '',
  employmentType: 'Internship',
  duration: '',
  responsibilities: [],
  technologies: [],
  achievements: [],
  source: 'manual',
});

const emptyProject = (): ProfileProject => ({
  title: '',
  description: '',
  technologies: [],
  skillsDemonstrated: [],
  projectUrl: '',
  contributions: [],
  source: 'manual',
});

const emptyCertification = (): ProfileCertification => ({
  name: '',
  issuer: '',
  issueDate: '',
  credentialUrl: '',
  source: 'manual',
});

const splitCsv = (raw: string): string[] =>
  raw
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);

const splitLines = (raw: string): string[] =>
  raw
    .split('\n')
    .map(s => s.trim())
    .filter(Boolean);

export const ManualProfileForm: React.FC<ManualProfileFormProps> = ({
  initialData,
  mode,
  userEmail = '',
  userName = '',
  draftStorageKey,
  onSubmit,
  onBackToChoice,
  isSubmitting = false,
  submitError = null,
}) => {
  const [step, setStep] = useState(0);
  const [stepError, setStepError] = useState<string | null>(null);
  const [errorSeq, setErrorSeq] = useState(0);
  const errorBannerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (stepError || submitError) {
      errorBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      errorBannerRef.current?.focus({ preventScroll: true });
    }
  }, [stepError, submitError, errorSeq]);
  const [mergeStrategy, setMergeStrategy] = useState<'replace' | 'merge'>(
    mode === 'merge' ? 'merge' : 'replace'
  );

  // Load saved local draft if in manual mode and no initialData overrides
  const savedDraft = useMemo(() => {
    if (!draftStorageKey || mode !== 'manual') return null;
    try {
      const raw = localStorage.getItem(draftStorageKey);
      return raw ? (JSON.parse(raw) as Partial<SaveUnifiedProfilePayload>) : null;
    } catch {
      return null;
    }
  }, [draftStorageKey, mode]);

  const [fullName, setFullName] = useState(
    initialData?.basicInfo?.fullName || savedDraft?.basicInfo?.fullName || userName || ''
  );
  const [phone, setPhone] = useState(
    initialData?.basicInfo?.phone || savedDraft?.basicInfo?.phone || ''
  );
  const [location, setLocation] = useState(
    initialData?.basicInfo?.location || savedDraft?.basicInfo?.location || ''
  );
  const [bio, setBio] = useState(
    initialData?.basicInfo?.bio || savedDraft?.basicInfo?.bio || ''
  );

  const [education, setEducation] = useState<ProfileEducation[]>(() => {
    const src = initialData?.education?.length ? initialData.education : savedDraft?.education;
    return src && src.length > 0 ? src : [emptyEducation()];
  });

  const [skillGroups, setSkillGroups] = useState<ProfileSkillGroups>(() => ({
    technical: initialData?.skills?.technical || savedDraft?.skills?.technical || [],
    programmingLanguages:
      initialData?.skills?.programmingLanguages || savedDraft?.skills?.programmingLanguages || [],
    frameworks: initialData?.skills?.frameworks || savedDraft?.skills?.frameworks || [],
    databases: initialData?.skills?.databases || savedDraft?.skills?.databases || [],
    tools: initialData?.skills?.tools || savedDraft?.skills?.tools || [],
    softSkills: initialData?.skills?.softSkills || savedDraft?.skills?.softSkills || [],
  }));

  const [experience, setExperience] = useState<ProfileExperience[]>(() => {
    const src = initialData?.experience?.length ? initialData.experience : savedDraft?.experience;
    return src && src.length > 0 ? src : [];
  });
  const [isFresherNoExp, setIsFresherNoExp] = useState<boolean>(
    () => (initialData?.experience?.length || savedDraft?.experience?.length || 0) === 0
  );

  const [projects, setProjects] = useState<ProfileProject[]>(() => {
    const src = initialData?.projects?.length ? initialData.projects : savedDraft?.projects;
    return src && src.length > 0 ? src : [];
  });

  const [certifications, setCertifications] = useState<ProfileCertification[]>(() => {
    const src = initialData?.certifications?.length
      ? initialData.certifications
      : savedDraft?.certifications;
    return src && src.length > 0 ? src : [];
  });

  const [preferredDomains, setPreferredDomains] = useState<string[]>(
    initialData?.careerPreferences?.preferredDomains ||
      savedDraft?.careerPreferences?.preferredDomains ||
      []
  );
  const [targetRoles, setTargetRoles] = useState<string[]>(
    initialData?.careerPreferences?.targetRoles ||
      savedDraft?.careerPreferences?.targetRoles ||
      []
  );
  const queryClient = useQueryClient();
  const [customRoleInput, setCustomRoleInput] = useState('');
  const [roleSearchQuery, setRoleSearchQuery] = useState('');
  const [isAddingCustomRole, setIsAddingCustomRole] = useState(false);
  const [customRoleFeedback, setCustomRoleFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [careerInterests, setCareerInterests] = useState<string[]>(
    initialData?.careerPreferences?.careerInterests ||
      savedDraft?.careerPreferences?.careerInterests ||
      []
  );
  const [experienceLevel, setExperienceLevel] = useState<
    'entry' | 'mid' | 'senior' | 'lead' | 'executive'
  >(
    initialData?.careerPreferences?.experienceLevel ||
      savedDraft?.careerPreferences?.experienceLevel ||
      'entry'
  );
  const [learningGoalsText, setLearningGoalsText] = useState<string>(
    (
      initialData?.careerPreferences?.learningGoals ||
      savedDraft?.careerPreferences?.learningGoals ||
      []
    ).join('\n')
  );

  // Skill picker state
  const [activeSkillCat, setActiveSkillCat] =
    useState<keyof ProfileSkillGroups>('programmingLanguages');
  const [skillQuery, setSkillQuery] = useState('');
  const [isClassifyingSkill, setIsClassifyingSkill] = useState(false);
  const [skillFeedback, setSkillFeedback] = useState<{
    type: 'info' | 'warning' | 'error';
    text: string;
    canMove?: { skill: string; fromGroup: keyof ProfileSkillGroups; toGroup: keyof ProfileSkillGroups };
  } | null>(null);
  const [unclassifiedSkills, setUnclassifiedSkills] = useState<
    Array<{ term: string; rationale: string; selectedGroup: keyof ProfileSkillGroups }>
  >([]);

  const { data: lexicon = [] } = useQuery<LexiconSkill[]>({
    queryKey: ['profileLexicon'],
    queryFn: fetchSkillLexicon,
    staleTime: 1000 * 60 * 30,
  });

  const { data: catalogRoles = [] } = useQuery({
    queryKey: ['careers', 'catalog'],
    queryFn: () => fetchCareerCatalog(),
    staleTime: 1000 * 60 * 5,
  });

  // Auto-save draft for manual mode
  useEffect(() => {
    if (!draftStorageKey || mode !== 'manual') return;
    const draftPayload: Partial<SaveUnifiedProfilePayload> = {
      basicInfo: { fullName, email: userEmail, phone, location, bio },
      education,
      skills: skillGroups,
      experience,
      projects,
      certifications,
      careerPreferences: {
        targetRoles,
        preferredDomains,
        careerInterests,
        experienceLevel,
        learningGoals: splitLines(learningGoalsText),
      },
    };
    try {
      localStorage.setItem(draftStorageKey, JSON.stringify(draftPayload));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    draftStorageKey,
    mode,
    fullName,
    userEmail,
    phone,
    location,
    bio,
    education,
    skillGroups,
    experience,
    projects,
    certifications,
    targetRoles,
    preferredDomains,
    careerInterests,
    experienceLevel,
    learningGoalsText,
  ]);

  const allSelectedSkills = useMemo(() => {
    const combined = [
      ...skillGroups.programmingLanguages,
      ...skillGroups.frameworks,
      ...skillGroups.databases,
      ...skillGroups.tools,
      ...skillGroups.technical,
      ...skillGroups.softSkills,
    ];
    return [...new Set(combined.map(s => s.trim()).filter(Boolean))];
  }, [skillGroups]);

  const resolveLexiconEntry = (raw: string): LexiconSkill | undefined => {
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    const lower = trimmed.toLowerCase();
    const compact = lower.replace(/[\s._-]+/g, '');
    return lexicon.find(
      item =>
        item.name.toLowerCase() === lower ||
        item.name.toLowerCase().replace(/[\s._-]+/g, '') === compact ||
        item.aliases.some(
          a => a.toLowerCase() === lower || a.toLowerCase().replace(/[\s._-]+/g, '') === compact
        )
    );
  };

  const addSkillToExactGroup = (group: keyof ProfileSkillGroups, canonical: string) => {
    if (!canonical) return;
    if (allSelectedSkills.some(s => s.toLowerCase() === canonical.toLowerCase())) {
      setSkillFeedback({ type: 'info', text: `"${canonical}" is already in your skills list.` });
      setSkillQuery('');
      return;
    }
    setSkillGroups(prev => ({
      ...prev,
      [group]: [...prev[group], canonical],
    }));
    setSkillQuery('');
  };

  const handleClassifyAndAddSkill = async (rawName: string, forceFromSuggestion?: LexiconSkill) => {
    const trimmed = rawName.trim();
    if (!trimmed) return;
    setSkillFeedback(null);

    if (allSelectedSkills.some(s => s.toLowerCase() === trimmed.toLowerCase())) {
      setSkillFeedback({ type: 'info', text: `"${trimmed}" is already added.` });
      setSkillQuery('');
      return;
    }

    // 1. Deterministic local lexicon check first
    const lexMatch = forceFromSuggestion || resolveLexiconEntry(trimmed);
    if (lexMatch && lexMatch.group) {
      if (allSelectedSkills.some(s => s.toLowerCase() === lexMatch.name.toLowerCase())) {
        setSkillFeedback({ type: 'info', text: `"${lexMatch.name}" is already added.` });
        setSkillQuery('');
        return;
      }
      addSkillToExactGroup(lexMatch.group, lexMatch.name);
      if (lexMatch.group !== activeSkillCat) {
        const targetLabel = SKILL_CATEGORIES.find(c => c.key === lexMatch.group)?.label || lexMatch.group;
        const activeLabel = SKILL_CATEGORIES.find(c => c.key === activeSkillCat)?.label || activeSkillCat;
        setSkillFeedback({
          type: 'warning',
          text: `"${lexMatch.name}" belongs to ${lexMatch.taxonomyLabel || lexMatch.category} (${targetLabel}), not ${activeLabel}. Placed in ${targetLabel}.`,
          canMove: { skill: lexMatch.name, fromGroup: lexMatch.group, toGroup: activeSkillCat },
        });
      } else {
        setSkillFeedback({
          type: 'info',
          text: `Classified "${lexMatch.name}" under ${lexMatch.taxonomyLabel || lexMatch.category}.`,
        });
      }
      return;
    }

    // 2. Backend taxonomy + AI fallback classification for unknown/ambiguous entries
    setIsClassifyingSkill(true);
    try {
      const result = await classifyProfileSkill(trimmed, activeSkillCat);
      if (result.needsReview || !result.group) {
        if (!unclassifiedSkills.some(u => u.term.toLowerCase() === trimmed.toLowerCase())) {
          setUnclassifiedSkills(prev => [
            ...prev,
            { term: result.canonicalName || trimmed, rationale: result.rationale, selectedGroup: 'technical' },
          ]);
        }
        setSkillFeedback({
          type: 'warning',
          text: result.rationale,
        });
        setSkillQuery('');
        return;
      }

      addSkillToExactGroup(result.group, result.canonicalName);
      if (result.mismatch) {
        setSkillFeedback({
          type: 'warning',
          text: `${result.mismatchMessage} Placed in ${result.groupLabel}.`,
          canMove: { skill: result.canonicalName, fromGroup: result.group, toGroup: activeSkillCat },
        });
      } else {
        setSkillFeedback({
          type: 'info',
          text: `${result.rationale}`,
        });
      }
    } catch {
      // Never silently append unknown entries to the wrong/last category on network failure
      if (!unclassifiedSkills.some(u => u.term.toLowerCase() === trimmed.toLowerCase())) {
        setUnclassifiedSkills(prev => [
          ...prev,
          {
            term: trimmed,
            rationale: 'Could not verify category automatically. Please assign a category below.',
            selectedGroup: 'technical',
          },
        ]);
      }
      setSkillQuery('');
    } finally {
      setIsClassifyingSkill(false);
    }
  };

  const removeSkillFromGroup = (group: keyof ProfileSkillGroups, name: string) => {
    setSkillGroups(prev => ({
      ...prev,
      [group]: prev[group].filter(s => s !== name),
    }));
  };

  const filteredLexiconSuggestions = useMemo(() => {
    const activeCatMeta = SKILL_CATEGORIES.find(c => c.key === activeSkillCat);
    const q = skillQuery.trim().toLowerCase();
    const selectedSet = new Set(allSelectedSkills.map(s => s.toLowerCase()));

    return lexicon
      .filter(item => {
        if (selectedSet.has(item.name.toLowerCase())) return false;
        if (q) {
          return (
            item.name.toLowerCase().includes(q) ||
            item.aliases.some(a => a.toLowerCase().includes(q))
          );
        }
        return activeCatMeta ? activeCatMeta.lexMatch(item.category) : true;
      })
      .slice(0, 14);
  }, [lexicon, activeSkillCat, skillQuery, allSelectedSkills]);

  const validateCurrentStep = (): boolean => {
    setStepError(null);
    if (step === 0) {
      if (fullName.trim().length < 2) {
        setStepError('Please enter your full name (at least 2 characters).');
        return false;
      }
    }
    if (step === 1) {
      const validEdu = education.filter(e => e.institution.trim() || e.degree.trim());
      if (validEdu.length === 0) {
        setStepError('Please add at least one education record (institution and degree).');
        return false;
      }
      for (const e of validEdu) {
        if (!e.institution.trim() || !e.degree.trim()) {
          setStepError('Each education entry must include both Institution Name and Degree/Course.');
          return false;
        }
      }
    }
    if (step === 2) {
      if (allSelectedSkills.length === 0) {
        setStepError('Please add at least one skill so SkillBridge can match you to careers.');
        return false;
      }
    }
    if (step === 3 && !isFresherNoExp) {
      for (const exp of experience) {
        if ((exp.organization.trim() || exp.jobTitle.trim()) && (!exp.organization.trim() || !exp.jobTitle.trim())) {
          setStepError('Each work experience entry needs both Organization and Job Title.');
          return false;
        }
      }
    }
    if (step === 4) {
      for (const proj of projects) {
        if (proj.projectUrl && proj.projectUrl.trim() && !/^(?:https?:\/\/|github\.com\/|www\.)/i.test(proj.projectUrl.trim())) {
          setStepError(`Project URL for "${proj.title || 'project'}" must start with http://, https://, or github.com/`);
          return false;
        }
      }
    }
    if (step === 5) {
      for (const cert of certifications) {
        if (cert.credentialUrl && cert.credentialUrl.trim() && !/^https?:\/\/.+/i.test(cert.credentialUrl.trim())) {
          setStepError(`Credential URL for "${cert.name || 'certification'}" must start with http:// or https://`);
          return false;
        }
      }
    }
    return true;
  };

  const goNext = () => {
    if (!validateCurrentStep()) return;
    setStep(s => Math.min(STEPS.length - 1, s + 1));
  };

  const goPrev = () => {
    setStepError(null);
    setStep(s => Math.max(0, s - 1));
  };

  const handleFinalSubmit = async () => {
    if (!validateCurrentStep()) {
      setErrorSeq(n => n + 1);
      return;
    }
    if (preferredDomains.length === 0 && targetRoles.length === 0) {
      setStepError('Please select at least one preferred career domain or target role.');
      setErrorSeq(n => n + 1);
      return;
    }

    const cleanEdu = education.filter(e => e.institution.trim() && e.degree.trim());
    const cleanExp = isFresherNoExp
      ? []
      : experience.filter(e => e.organization.trim() && e.jobTitle.trim());
    const cleanProj = projects.filter(p => p.title.trim().length >= 2);
    const cleanCert = certifications.filter(c => c.name.trim().length >= 2);

    const payload: SaveUnifiedProfilePayload = {
      mode,
      mergeStrategy,
      basicInfo: {
        fullName: fullName.trim(),
        email: userEmail || '',
        phone: phone.trim(),
        location: location.trim(),
        bio: bio.trim(),
      },
      education: cleanEdu,
      skills: skillGroups,
      flatSkills: allSelectedSkills,
      experience: cleanExp,
      projects: cleanProj,
      certifications: cleanCert,
      careerPreferences: {
        targetRoles,
        preferredDomains,
        careerInterests,
        experienceLevel,
        learningGoals: splitLines(learningGoalsText),
      },
    };

    await onSubmit(payload);
    if (draftStorageKey) {
      try {
        localStorage.removeItem(draftStorageKey);
      } catch {
        // ignore
      }
    }
  };

  const progressPct = Math.round(((step + 1) / STEPS.length) * 100);
  const availableInterestTags = useMemo(() => {
    const fromSelected = preferredDomains.flatMap(d => SECONDARY_INTEREST_TAGS[d] || []);
    return [...new Set([...fromSelected, 'Cloud Architecture', 'Backend APIs', 'AI Systems', 'Data Engineering', 'Security'])].slice(0, 14);
  }, [preferredDomains]);

  const suggestedRoles = useMemo(() => {
    const roles = preferredDomains.flatMap(d => SUGGESTED_ROLES_BY_DOMAIN[d] || []);
    if (roles.length > 0) return [...new Set(roles)];
    return [
      'Full Stack Developer',
      'Backend Engineer',
      'Cloud DevOps Engineer',
      'AI/ML Engineer',
      'Data Scientist',
      'Cybersecurity Analyst',
    ];
  }, [preferredDomains]);

  return (
    <div className="space-y-5">
      {/* Progress & Stepper */}
      <div className="rounded-2xl border border-aurora-line bg-white/80 p-4">
        <div className="flex items-center justify-between gap-3 mb-2.5">
          <div className="flex items-center gap-2">
            <Pill tone="violet">
              Step {step + 1} of {STEPS.length}
            </Pill>
            <span className="text-xs font-medium text-aurora-muted">
              {mode === 'resume_review'
                ? 'Review & Correct Extracted Resume Details'
                : mode === 'merge'
                  ? 'Review & Merge Profile Details'
                  : 'Manual Career Profile Builder'}
            </span>
          </div>
          <span className="text-xs font-semibold text-aurora-ink tabular-nums">{progressPct}%</span>
        </div>
        <Bar value={progressPct} label="Profile completion progress" />
        <div className="mt-3 grid grid-cols-4 sm:grid-cols-7 gap-1.5">
          {STEPS.map((s, idx) => {
            const Icon = s.icon;
            const active = idx === step;
            const completed = idx < step;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setStepError(null);
                  setStep(idx);
                }}
                className={`flex flex-col items-center gap-1 rounded-xl px-2 py-2 text-center transition-all border ${
                  active
                    ? 'border-aurora-violet bg-aurora-violet/10 text-aurora-violet font-semibold'
                    : completed
                      ? 'border-emerald-200 bg-emerald-50/60 text-emerald-700'
                      : 'border-transparent bg-aurora-canvas/50 text-aurora-muted hover:bg-aurora-canvas'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="text-[11px] leading-tight truncate max-w-full">{s.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {(stepError || submitError) && (
        <div ref={errorBannerRef} tabIndex={-1} className="outline-none" data-testid="onboarding-validation-error">
          <Notice tone="error">{stepError || submitError}</Notice>
        </div>
      )}

      {/* STEP 1: BASIC INFO */}
      {step === 0 && (
        <div className="space-y-4">
          <div>
            <h3 className="text-base font-bold text-aurora-ink">A. Basic Information</h3>
            <p className="text-xs text-aurora-muted mt-0.5">
              Your core identity details. Account email is automatically linked.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Full Name *</label>
              <input
                type="text"
                className={fieldClass}
                value={fullName}
                onChange={e => setFullName(e.target.value)}
                placeholder="e.g. Aarav Sharma"
              />
            </div>
            <div>
              <label className={labelClass}>Account Email</label>
              <input
                type="email"
                className={`${fieldClass} bg-aurora-canvas/70 text-aurora-muted cursor-not-allowed`}
                value={userEmail}
                readOnly
              />
            </div>
            <div>
              <label className={labelClass}>Phone Number (Optional)</label>
              <input
                type="tel"
                className={fieldClass}
                value={phone}
                onChange={e => setPhone(e.target.value)}
                placeholder="e.g. +91 98765 43210"
              />
            </div>
            <div>
              <label className={labelClass}>Location (Optional)</label>
              <input
                type="text"
                className={fieldClass}
                value={location}
                onChange={e => setLocation(e.target.value)}
                placeholder="e.g. Bengaluru, India"
              />
            </div>
          </div>
          <div>
            <label className={labelClass}>Professional Summary / About Me (Optional)</label>
            <textarea
              rows={3}
              maxLength={1500}
              className={fieldClass}
              value={bio}
              onChange={e => setBio(e.target.value)}
              placeholder="Briefly describe your academic background, engineering strengths, and what kind of roles you are targeting..."
            />
          </div>
        </div>
      )}

      {/* STEP 2: EDUCATION */}
      {step === 1 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-aurora-ink">B. Education</h3>
              <p className="text-xs text-aurora-muted mt-0.5">
                Add your degree(s), specialization, and graduation timeline.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEducation(prev => [...prev, emptyEducation()])}
              className={auroraButtonClass('secondary', 'md')}
            >
              <Plus className="w-4 h-4" /> Add Education
            </button>
          </div>

          <div className="space-y-3">
            {education.map((edu, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-aurora-line bg-white p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-aurora-muted uppercase tracking-wider">
                    Education #{idx + 1}
                  </span>
                  {education.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setEducation(prev => prev.filter((_, i) => i !== idx))}
                      className="text-xs text-rose-600 hover:text-rose-700 inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>Institution Name *</label>
                    <input
                      type="text"
                      className={fieldClass}
                      value={edu.institution}
                      onChange={e =>
                        setEducation(prev =>
                          prev.map((item, i) => (i === idx ? { ...item, institution: e.target.value } : item))
                        )
                      }
                      placeholder="e.g. New Horizon College of Engineering"
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Degree / Course *</label>
                    <input
                      type="text"
                      className={fieldClass}
                      value={edu.degree}
                      onChange={e =>
                        setEducation(prev =>
                          prev.map((item, i) => (i === idx ? { ...item, degree: e.target.value } : item))
                        )
                      }
                      placeholder="e.g. B.E. / B.Tech"
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Specialization / Branch</label>
                    <input
                      type="text"
                      className={fieldClass}
                      value={edu.specialization || ''}
                      onChange={e =>
                        setEducation(prev =>
                          prev.map((item, i) => (i === idx ? { ...item, specialization: e.target.value } : item))
                        )
                      }
                      placeholder="e.g. Computer Science & Engineering"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className={labelClass}>Start Year</label>
                      <input
                        type="text"
                        className={fieldClass}
                        value={edu.startYear || ''}
                        onChange={e =>
                          setEducation(prev =>
                            prev.map((item, i) => (i === idx ? { ...item, startYear: e.target.value } : item))
                          )
                        }
                        placeholder="2022"
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Grad Year</label>
                      <input
                        type="text"
                        className={fieldClass}
                        value={edu.graduationYear || ''}
                        onChange={e =>
                          setEducation(prev =>
                            prev.map((item, i) => (i === idx ? { ...item, graduationYear: e.target.value } : item))
                          )
                        }
                        placeholder="2026"
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Grade / Score</label>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          className={fieldClass}
                          value={edu.grade || ''}
                          onChange={e =>
                            setEducation(prev =>
                              prev.map((item, i) => (i === idx ? { ...item, grade: e.target.value } : item))
                            )
                          }
                          placeholder="85% / 8.5 CGPA / 3.8 GPA"
                        />
                        <select
                          aria-label="Grading format"
                          className="rounded-xl border border-aurora-line bg-white px-2 py-2 text-xs text-aurora-ink"
                          value={edu.gradeType || ''}
                          onChange={e =>
                            setEducation(prev =>
                              prev.map((item, i) => (i === idx ? { ...item, gradeType: e.target.value } : item))
                            )
                          }
                        >
                          <option value="">Auto</option>
                          <option value="percentage">%</option>
                          <option value="cgpa">CGPA</option>
                          <option value="gpa">GPA</option>
                          <option value="letter_grade">Letter</option>
                          <option value="classification">Class</option>
                          <option value="unknown">Other</option>
                        </select>
                      </div>
                      {edu.originalGradeText && edu.originalGradeText !== edu.grade && (
                        <p className="mt-1 text-[11px] text-aurora-muted">Detected: {edu.originalGradeText}</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STEP 3: SKILLS (NORMALIZED LEXICON) */}
      {step === 2 && (
        <div className="space-y-4">
          <div>
            <h3 className="text-base font-bold text-aurora-ink">C. Skills & Competencies</h3>
            <p className="text-xs text-aurora-muted mt-0.5">
              Select from SkillBridge&apos;s normalized skill lexicon or add your own. Spelling variations
              (e.g. React.js → React) are normalized automatically to prevent duplicates.
            </p>
          </div>

          {/* Category Tabs */}
          <div className="flex flex-wrap gap-1.5">
            {SKILL_CATEGORIES.map(cat => {
              const count = skillGroups[cat.key].length;
              const active = activeSkillCat === cat.key;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setActiveSkillCat(cat.key)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                    active
                      ? 'bg-aurora-violet text-white border-aurora-violet'
                      : 'bg-white text-aurora-ink border-aurora-line hover:border-aurora-violet/50'
                  }`}
                >
                  {cat.label} {count > 0 ? `(${count})` : ''}
                </button>
              );
            })}
          </div>

          {/* Skill Search + Quick Add */}
          <div className="rounded-2xl border border-aurora-line bg-white p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-aurora-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  className={`${fieldClass} pl-9`}
                  value={skillQuery}
                  onChange={e => setSkillQuery(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && skillQuery.trim() && !isClassifyingSkill) {
                      e.preventDefault();
                      void handleClassifyAndAddSkill(skillQuery);
                    }
                  }}
                  placeholder={`Search or type a skill (${SKILL_CATEGORIES.find(c => c.key === activeSkillCat)?.hint})`}
                />
              </div>
              <button
                type="button"
                disabled={!skillQuery.trim() || isClassifyingSkill}
                onClick={() => void handleClassifyAndAddSkill(skillQuery)}
                className={auroraButtonClass('primary', 'md')}
              >
                <Plus className="w-4 h-4" /> {isClassifyingSkill ? 'Classifying...' : 'Add Skill'}
              </button>
            </div>

            {skillFeedback && (
              <div
                className={`rounded-xl border px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2 ${
                  skillFeedback.type === 'warning'
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : skillFeedback.type === 'error'
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : 'bg-indigo-50 border-indigo-200 text-indigo-900'
                }`}
              >
                <span>{skillFeedback.text}</span>
                {skillFeedback.canMove && (
                  <button
                    type="button"
                    onClick={() => {
                      const { skill, fromGroup, toGroup } = skillFeedback.canMove!;
                      setSkillGroups(prev => ({
                        ...prev,
                        [fromGroup]: prev[fromGroup].filter(s => s !== skill),
                        [toGroup]: prev[toGroup].includes(skill) ? prev[toGroup] : [...prev[toGroup], skill],
                      }));
                      setSkillFeedback({ type: 'info', text: `Moved "${skill}" as requested.` });
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                  >
                    Keep in selected tab instead
                  </button>
                )}
              </div>
            )}

            {unclassifiedSkills.length > 0 && (
              <div className="rounded-xl border border-amber-300 bg-amber-50/80 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-900">
                    Needs Review / Unclassified ({unclassifiedSkills.length})
                  </span>
                  <span className="text-[11px] text-amber-800">
                    Choose the right category before adding to your profile
                  </span>
                </div>
                <div className="space-y-2">
                  {unclassifiedSkills.map((item) => (
                    <div
                      key={item.term}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white border border-amber-200 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <strong className="text-aurora-ink">{item.term}</strong>
                        <p className="text-[11px] text-aurora-muted">{item.rationale}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          value={item.selectedGroup}
                          onChange={(e) => {
                            const val = e.target.value as keyof ProfileSkillGroups;
                            setUnclassifiedSkills(prev =>
                              prev.map(u => (u.term === item.term ? { ...u, selectedGroup: val } : u))
                            );
                          }}
                          className="rounded-lg border border-aurora-line bg-aurora-canvas px-2 py-1 text-xs text-aurora-ink"
                        >
                          {SKILL_CATEGORIES.map(c => (
                            <option key={c.key} value={c.key}>{c.label}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            addSkillToExactGroup(item.selectedGroup, item.term);
                            setUnclassifiedSkills(prev => prev.filter(u => u.term !== item.term));
                            setSkillFeedback({
                              type: 'info',
                              text: `Confirmed "${item.term}" in ${SKILL_CATEGORIES.find(c => c.key === item.selectedGroup)?.label}.`,
                            });
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700 cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setUnclassifiedSkills(prev => prev.filter(u => u.term !== item.term))}
                          className="px-2 py-1 rounded-lg text-[11px] text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Lexicon Suggestions */}
            {filteredLexiconSuggestions.length > 0 && (
              <div>
                <p className="text-[11px] font-medium text-aurora-muted mb-1.5">
                  Suggested normalized skills (click to add):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {filteredLexiconSuggestions.map(item => (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => void handleClassifyAndAddSkill(item.name, item)}
                      className="inline-flex items-center gap-1 rounded-full border border-aurora-line bg-aurora-canvas/70 px-2.5 py-1 text-xs text-aurora-ink hover:border-aurora-violet hover:bg-aurora-violet/10 transition-colors"
                    >
                      <Plus className="w-3 h-3 text-aurora-violet" />
                      {item.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Selected Skills Summary */}
          <div className="rounded-2xl border border-aurora-line bg-aurora-canvas/40 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-aurora-ink">
                Selected Skills ({allSelectedSkills.length})
              </span>
              <span className="text-[11px] text-aurora-muted">
                User-provided skills are tagged as self-attested until backed by projects or skill checks
              </span>
            </div>
            {allSelectedSkills.length === 0 ? (
              <p className="text-xs text-aurora-muted italic">
                No skills added yet. Search or click suggestions above.
              </p>
            ) : (
              <div className="space-y-2">
                {SKILL_CATEGORIES.map(cat =>
                  skillGroups[cat.key].length > 0 ? (
                    <div key={cat.key} className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-aurora-muted mr-1">
                        {cat.label}:
                      </span>
                      {skillGroups[cat.key].map(sk => (
                        <span
                          key={sk}
                          className="inline-flex items-center gap-1 rounded-full bg-white border border-aurora-violet/30 px-2.5 py-0.5 text-xs font-medium text-aurora-ink"
                        >
                          {sk}
                          <button
                            type="button"
                            onClick={() => removeSkillFromGroup(cat.key, sk)}
                            className="text-aurora-muted hover:text-rose-600"
                            aria-label={`Remove ${sk}`}
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : null
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* STEP 4: WORK EXPERIENCE (OPTIONAL) */}
      {step === 3 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-aurora-ink">
                D. Work Experience <Pill tone="neutral">Optional</Pill>
              </h3>
              <p className="text-xs text-aurora-muted mt-0.5">
                Include internships, part-time roles, or full-time jobs. Students and freshers can skip this step.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsFresherNoExp(false);
                setExperience(prev => [...prev, emptyExperience()]);
              }}
              className={auroraButtonClass('secondary', 'md')}
            >
              <Plus className="w-4 h-4" /> Add Experience
            </button>
          </div>

          <label className="flex items-center gap-2.5 rounded-xl border border-aurora-line bg-aurora-canvas/50 px-3.5 py-2.5 text-xs font-medium text-aurora-ink cursor-pointer">
            <input
              type="checkbox"
              checked={isFresherNoExp}
              onChange={e => setIsFresherNoExp(e.target.checked)}
              className="rounded border-aurora-line text-aurora-violet"
            />
            I&apos;m a student or fresher with no formal work experience yet (focus on my education, skills & projects)
          </label>

          {!isFresherNoExp && experience.length === 0 && (
            <div className="rounded-2xl border border-dashed border-aurora-line bg-white/60 p-6 text-center">
              <p className="text-sm text-aurora-muted">No experience entries added yet.</p>
              <button
                type="button"
                onClick={() => setExperience([emptyExperience()])}
                className={`${auroraButtonClass('secondary', 'md')} mt-3`}
              >
                <Plus className="w-4 h-4" /> Add Internship or Role
              </button>
            </div>
          )}

          {!isFresherNoExp &&
            experience.map((exp, idx) => (
              <div key={idx} className="rounded-2xl border border-aurora-line bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-aurora-muted uppercase tracking-wider">
                    Experience #{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => setExperience(prev => prev.filter((_, i) => i !== idx))}
                    className="text-xs text-rose-600 hover:text-rose-700 inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>Organization / Company *</label>
                    <input
                      type="text"
                      className={fieldClass}
                      value={exp.organization}
                      onChange={e =>
                        setExperience(prev =>
                          prev.map((item, i) => (i === idx ? { ...item, organization: e.target.value } : item))
                        )
                      }
                      placeholder="e.g. Acme Cloud Systems"
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Job Title / Role *</label>
                    <input
                      type="text"
                      className={fieldClass}
                      value={exp.jobTitle}
                      onChange={e =>
                        setExperience(prev =>
                          prev.map((item, i) => (i === idx ? { ...item, jobTitle: e.target.value } : item))
                        )
                      }
                      placeholder="e.g. Software Engineering Intern"
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Employment Type (Optional)</label>
                    <select
                      className={fieldClass}
                      value={exp.employmentType || ''}
                      onChange={e =>
                        setExperience(prev =>
                          prev.map((item, i) => (i === idx ? { ...item, employmentType: e.target.value } : item))
                        )
                      }
                    >
                      <option value="">Select type</option>
                      <option value="Internship">Internship</option>
                      <option value="Full-time">Full-time</option>
                      <option value="Part-time">Part-time</option>
                      <option value="Freelance">Freelance / Contract</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>Duration</label>
                    <input
                      type="text"
                      className={fieldClass}
                      value={exp.duration || ''}
                      onChange={e =>
                        setExperience(prev =>
                          prev.map((item, i) => (i === idx ? { ...item, duration: e.target.value } : item))
                        )
                      }
                      placeholder="e.g. Jun 2025 - Aug 2025 (or Present)"
                    />
                  </div>
                </div>
                <div>
                  <label className={labelClass}>Technologies Used (comma-separated)</label>
                  <input
                    type="text"
                    className={fieldClass}
                    value={(exp.technologies || []).join(', ')}
                    onChange={e =>
                      setExperience(prev =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, technologies: splitCsv(e.target.value) } : item
                        )
                      )
                    }
                    placeholder="e.g. TypeScript, React, Docker, PostgreSQL"
                  />
                </div>
                <div>
                  <label className={labelClass}>Key Responsibilities (one per line)</label>
                  <textarea
                    rows={2}
                    className={fieldClass}
                    value={(exp.responsibilities || []).join('\n')}
                    onChange={e =>
                      setExperience(prev =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, responsibilities: splitLines(e.target.value) } : item
                        )
                      )
                    }
                    placeholder="Built REST endpoints using Node.js and Express..."
                  />
                </div>
                <div>
                  <label className={labelClass}>Achievements (Optional, one per line)</label>
                  <textarea
                    rows={2}
                    className={fieldClass}
                    value={(exp.achievements || []).join('\n')}
                    onChange={e =>
                      setExperience(prev =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, achievements: splitLines(e.target.value) } : item
                        )
                      )
                    }
                    placeholder="Reduced API p95 latency by 30%..."
                  />
                </div>
              </div>
            ))}
        </div>
      )}

      {/* STEP 5: PROJECTS */}
      {step === 4 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-aurora-ink">E. Projects</h3>
              <p className="text-xs text-aurora-muted mt-0.5">
                Academic capstones, personal builds, or hackathon projects strengthen your skill evidence.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setProjects(prev => [...prev, emptyProject()])}
              className={auroraButtonClass('secondary', 'md')}
            >
              <Plus className="w-4 h-4" /> Add Project
            </button>
          </div>

          {projects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-aurora-line bg-white/60 p-6 text-center space-y-2">
              <p className="text-sm font-medium text-aurora-ink">No projects added yet</p>
              <p className="text-xs text-aurora-muted">
                Adding at least one project helps SkillBridge credit applied skills beyond a flat list.
              </p>
              <button
                type="button"
                onClick={() => setProjects([emptyProject()])}
                className={`${auroraButtonClass('secondary', 'md')} mt-2`}
              >
                <Plus className="w-4 h-4" /> Add Your First Project
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {projects.map((proj, idx) => (
                <div key={idx} className="rounded-2xl border border-aurora-line bg-white p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-aurora-muted uppercase tracking-wider">
                      Project #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => setProjects(prev => prev.filter((_, i) => i !== idx))}
                      className="text-xs text-rose-600 hover:text-rose-700 inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>Project Title *</label>
                      <input
                        type="text"
                        className={fieldClass}
                        value={proj.title}
                        onChange={e =>
                          setProjects(prev =>
                            prev.map((item, i) => (i === idx ? { ...item, title: e.target.value } : item))
                          )
                        }
                        placeholder="e.g. Cloud-Native Skill Analytics Platform"
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Project URL / GitHub (Optional)</label>
                      <input
                        type="url"
                        className={fieldClass}
                        value={proj.projectUrl || ''}
                        onChange={e =>
                          setProjects(prev =>
                            prev.map((item, i) => (i === idx ? { ...item, projectUrl: e.target.value } : item))
                          )
                        }
                        placeholder="https://github.com/username/project"
                      />
                    </div>
                  </div>
                  <div>
                    <label className={labelClass}>Description</label>
                    <textarea
                      rows={2}
                      className={fieldClass}
                      value={proj.description}
                      onChange={e =>
                        setProjects(prev =>
                          prev.map((item, i) => (i === idx ? { ...item, description: e.target.value } : item))
                        )
                      }
                      placeholder="What problem does it solve and what did you build?"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>Technologies Used (comma-separated)</label>
                      <input
                        type="text"
                        className={fieldClass}
                        value={(proj.technologies || []).join(', ')}
                        onChange={e =>
                          setProjects(prev =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, technologies: splitCsv(e.target.value) } : item
                            )
                          )
                        }
                        placeholder="e.g. React, Python, FastAPI, MongoDB"
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Skills Demonstrated (comma-separated)</label>
                      <input
                        type="text"
                        className={fieldClass}
                        value={(proj.skillsDemonstrated || []).join(', ')}
                        onChange={e =>
                          setProjects(prev =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, skillsDemonstrated: splitCsv(e.target.value) } : item
                            )
                          )
                        }
                        placeholder="e.g. REST APIs, System Design, Testing"
                      />
                    </div>
                  </div>
                  <div>
                    <label className={labelClass}>Individual Contributions (one per line)</label>
                    <textarea
                      rows={2}
                      className={fieldClass}
                      value={(proj.contributions || []).join('\n')}
                      onChange={e =>
                        setProjects(prev =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, contributions: splitLines(e.target.value) } : item
                          )
                        )
                      }
                      placeholder="Designed the data schema and built the scoring pipeline..."
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* STEP 6: CERTIFICATIONS (OPTIONAL) */}
      {step === 5 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-aurora-ink">
                F. Certifications <Pill tone="neutral">Optional</Pill>
              </h3>
              <p className="text-xs text-aurora-muted mt-0.5">
                Add verified courses, cloud certifications, or credentials if you have any.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCertifications(prev => [...prev, emptyCertification()])}
              className={auroraButtonClass('secondary', 'md')}
            >
              <Plus className="w-4 h-4" /> Add Certification
            </button>
          </div>

          {certifications.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-aurora-line bg-white/60 p-6 text-center space-y-2">
              <p className="text-sm font-medium text-aurora-ink">No certifications added</p>
              <p className="text-xs text-aurora-muted">
                You can skip this step now and add certifications anytime from your Profile.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {certifications.map((cert, idx) => (
                <div key={idx} className="rounded-2xl border border-aurora-line bg-white p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-aurora-muted uppercase tracking-wider">
                      Certification #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCertifications(prev => prev.filter((_, i) => i !== idx))}
                      className="text-xs text-rose-600 hover:text-rose-700 inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>Certification Name *</label>
                      <input
                        type="text"
                        className={fieldClass}
                        value={cert.name}
                        onChange={e =>
                          setCertifications(prev =>
                            prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                          )
                        }
                        placeholder="e.g. AWS Certified Cloud Practitioner"
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Issuing Organization</label>
                      <input
                        type="text"
                        className={fieldClass}
                        value={cert.issuer}
                        onChange={e =>
                          setCertifications(prev =>
                            prev.map((item, i) => (i === idx ? { ...item, issuer: e.target.value } : item))
                          )
                        }
                        placeholder="e.g. Amazon Web Services"
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Issue Date (Optional)</label>
                      <input
                        type="text"
                        className={fieldClass}
                        value={cert.issueDate || ''}
                        onChange={e =>
                          setCertifications(prev =>
                            prev.map((item, i) => (i === idx ? { ...item, issueDate: e.target.value } : item))
                          )
                        }
                        placeholder="e.g. Oct 2025"
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Credential URL (Optional)</label>
                      <input
                        type="url"
                        className={fieldClass}
                        value={cert.credentialUrl || ''}
                        onChange={e =>
                          setCertifications(prev =>
                            prev.map((item, i) => (i === idx ? { ...item, credentialUrl: e.target.value } : item))
                          )
                        }
                        placeholder="https://www.credly.com/..."
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* STEP 7: CAREER PREFERENCES & FINAL REVIEW */}
      {step === 6 && (
        <div className="space-y-5">
          <div>
            <h3 className="text-base font-bold text-aurora-ink">G. Career Preferences & Final Review</h3>
            <p className="text-xs text-aurora-muted mt-0.5">
              Set your target roles, preferred domains, and review your unified profile before saving.
            </p>
          </div>

          {/* Preferred Domains */}
          <div className="space-y-2">
            <label className={labelClass}>Preferred Career Domains *</label>
            <div className="flex flex-wrap gap-1.5">
              {CAREER_DOMAINS.map(domain => {
                const selected = preferredDomains.includes(domain.name);
                return (
                  <button
                    key={domain.id}
                    type="button"
                    onClick={() =>
                      setPreferredDomains(prev =>
                        selected ? prev.filter(d => d !== domain.name) : [...prev, domain.name]
                      )
                    }
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                      selected
                        ? 'bg-aurora-violet text-white border-aurora-violet'
                        : 'bg-white text-aurora-ink border-aurora-line hover:border-aurora-violet/50'
                    }`}
                  >
                    {selected && <Check className="w-3 h-3 inline mr-1" />}
                    {domain.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Target Career Roles (Searchable Catalogue + Custom Role Creation) */}
          <div className="space-y-2.5">
            <label className={labelClass}>Target Career Roles *</label>

            {/* Selected Target Roles (includes both catalogue and custom roles) */}
            {targetRoles.length > 0 && (
              <div className="flex flex-wrap gap-1.5 p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                {targetRoles.map((role) => (
                  <span
                    key={role}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-600 text-white"
                  >
                    {role}
                    <button
                      type="button"
                      onClick={() => setTargetRoles(prev => prev.filter(r => r !== role))}
                      className="hover:text-emerald-100 cursor-pointer"
                      aria-label={`Remove ${role}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-aurora-muted absolute left-3 top-3" />
              <input
                type="text"
                className={`${fieldClass} pl-9`}
                value={roleSearchQuery}
                onChange={e => setRoleSearchQuery(e.target.value)}
                placeholder="Search career roles across 35+ roles and domains..."
              />
            </div>

            <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto p-1">
              {(() => {
                const q = roleSearchQuery.trim().toLowerCase();
                const mergedTitles = Array.from(
                  new Set([
                    ...catalogRoles.map(c => c.title),
                    ...suggestedRoles,
                  ])
                );
                const visible = mergedTitles.filter((title) => {
                  const catalogItem = catalogRoles.find(c => c.title === title);
                  if (q) {
                    return (
                      title.toLowerCase().includes(q) ||
                      (catalogItem?.domain || '').toLowerCase().includes(q) ||
                      (catalogItem?.category || '').toLowerCase().includes(q)
                    );
                  }
                  if (preferredDomains.length > 0 && catalogItem) {
                    return preferredDomains.some(d => d.toLowerCase() === catalogItem.domain.toLowerCase());
                  }
                  return true;
                });
                return (visible.length > 0 ? visible : mergedTitles).slice(0, 24).map(role => {
                  const selected = targetRoles.some(r => r.toLowerCase() === role.toLowerCase());
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() =>
                        setTargetRoles(prev =>
                          selected
                            ? prev.filter(r => r.toLowerCase() !== role.toLowerCase())
                            : [...prev, role]
                        )
                      }
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                        selected
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-aurora-ink border-aurora-line hover:border-emerald-400'
                      }`}
                    >
                      {role}
                    </button>
                  );
                });
              })()}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                className={fieldClass}
                value={customRoleInput}
                onChange={e => setCustomRoleInput(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && customRoleInput.trim() && !isAddingCustomRole) {
                    e.preventDefault();
                    void (async () => {
                      const clean = customRoleInput.trim();
                      if (clean.length < 2) {
                        setCustomRoleFeedback({ type: 'error', text: 'Enter at least 2 characters for a role name.' });
                        return;
                      }
                      setIsAddingCustomRole(true);
                      setCustomRoleFeedback(null);
                      try {
                        const res = await createCustomCareer({ title: clean, domain: preferredDomains[0] });
                        queryClient.invalidateQueries({ queryKey: ['careers', 'catalog'] });
                        const canonicalTitle = res.career.title;
                        setTargetRoles(prev =>
                          prev.some(r => r.toLowerCase() === canonicalTitle.toLowerCase())
                            ? prev
                            : [...prev, canonicalTitle]
                        );
                        setCustomRoleInput('');
                        setCustomRoleFeedback({
                          type: 'success',
                          text: res.alreadyExists
                            ? `Added existing role "${canonicalTitle}" (${res.career.domain}).`
                            : `Created custom role "${canonicalTitle}" under ${res.career.domain}.`,
                        });
                      } catch (err: unknown) {
                        setCustomRoleFeedback({
                          type: 'error',
                          text: err instanceof Error ? err.message : 'Could not save custom role.',
                        });
                      } finally {
                        setIsAddingCustomRole(false);
                      }
                    })();
                  }
                }}
                placeholder="Or type a custom target role and press Add"
              />
              <button
                type="button"
                disabled={isAddingCustomRole || !customRoleInput.trim()}
                onClick={() => {
                  void (async () => {
                    const clean = customRoleInput.trim();
                    if (clean.length < 2) {
                      setCustomRoleFeedback({ type: 'error', text: 'Enter at least 2 characters for a role name.' });
                      return;
                    }
                    setIsAddingCustomRole(true);
                    setCustomRoleFeedback(null);
                    try {
                      const res = await createCustomCareer({ title: clean, domain: preferredDomains[0] });
                      queryClient.invalidateQueries({ queryKey: ['careers', 'catalog'] });
                      const canonicalTitle = res.career.title;
                      setTargetRoles(prev =>
                        prev.some(r => r.toLowerCase() === canonicalTitle.toLowerCase())
                          ? prev
                          : [...prev, canonicalTitle]
                      );
                      setCustomRoleInput('');
                      setCustomRoleFeedback({
                        type: 'success',
                        text: res.alreadyExists
                          ? `Added existing role "${canonicalTitle}" (${res.career.domain}).`
                          : `Created custom role "${canonicalTitle}" under ${res.career.domain}.`,
                      });
                    } catch (err: unknown) {
                      setCustomRoleFeedback({
                        type: 'error',
                        text: err instanceof Error ? err.message : 'Could not save custom role.',
                      });
                    } finally {
                      setIsAddingCustomRole(false);
                    }
                  })();
                }}
                className={auroraButtonClass('secondary', 'md')}
              >
                {isAddingCustomRole ? 'Adding...' : 'Add'}
              </button>
            </div>

            {customRoleFeedback && (
              <div
                className={`rounded-xl border px-3 py-2 text-xs ${
                  customRoleFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {customRoleFeedback.text}
              </div>
            )}
          </div>

          {/* Career Interests & Experience Level */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Experience Level</label>
              <select
                className={fieldClass}
                value={experienceLevel}
                onChange={e =>
                  setExperienceLevel(
                    e.target.value as 'entry' | 'mid' | 'senior' | 'lead' | 'executive'
                  )
                }
              >
                <option value="entry">Student / Fresher / Entry Level</option>
                <option value="mid">Mid-Level (2–5 years)</option>
                <option value="senior">Senior (5+ years)</option>
                <option value="lead">Lead / Architect</option>
                <option value="executive">Executive / Director</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Career Interests</label>
              <div className="flex flex-wrap gap-1.5">
                {availableInterestTags.map(tag => {
                  const active = careerInterests.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() =>
                        setCareerInterests(prev =>
                          active ? prev.filter(t => t !== tag) : [...prev, tag]
                        )
                      }
                      className={`px-2.5 py-1 rounded-full text-[11px] border ${
                        active
                          ? 'bg-aurora-violet/15 border-aurora-violet text-aurora-violet font-semibold'
                          : 'bg-white border-aurora-line text-aurora-muted'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div>
            <label className={labelClass}>Learning Goals (Optional, one per line)</label>
            <textarea
              rows={2}
              className={fieldClass}
              value={learningGoalsText}
              onChange={e => setLearningGoalsText(e.target.value)}
              placeholder="e.g. Master Kubernetes deployments&#10;Build 2 production-grade full-stack projects"
            />
          </div>

          {mode === 'merge' && (
            <div className="rounded-xl border border-aurora-violet/30 bg-aurora-violet/5 p-3 text-xs space-y-1.5">
              <p className="font-semibold text-aurora-ink">Merge Strategy</p>
              <div className="flex flex-wrap gap-4">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    checked={mergeStrategy === 'merge'}
                    onChange={() => setMergeStrategy('merge')}
                  />
                  Merge with my existing profile (preserve existing records, add new non-duplicates)
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    checked={mergeStrategy === 'replace'}
                    onChange={() => setMergeStrategy('replace')}
                  />
                  Use exactly this reviewed version
                </label>
              </div>
            </div>
          )}

          {/* Review Summary */}
          <div className="rounded-2xl border border-aurora-line bg-aurora-canvas/50 p-4 space-y-2.5">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span className="text-xs font-bold text-aurora-ink uppercase tracking-wider">
                Profile Review Summary
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-xl bg-white p-2.5 border border-aurora-line">
                <div className="text-aurora-muted">Basic Info</div>
                <div className="font-semibold text-aurora-ink truncate">{fullName || '—'}</div>
                <button type="button" onClick={() => setStep(0)} className="text-[11px] text-aurora-violet underline mt-0.5">
                  Edit
                </button>
              </div>
              <div className="rounded-xl bg-white p-2.5 border border-aurora-line">
                <div className="text-aurora-muted">Education</div>
                <div className="font-semibold text-aurora-ink">
                  {education.filter(e => e.institution && e.degree).length} record(s)
                </div>
                <button type="button" onClick={() => setStep(1)} className="text-[11px] text-aurora-violet underline mt-0.5">
                  Edit
                </button>
              </div>
              <div className="rounded-xl bg-white p-2.5 border border-aurora-line">
                <div className="text-aurora-muted">Normalized Skills</div>
                <div className="font-semibold text-aurora-ink">{allSelectedSkills.length} skill(s)</div>
                <button type="button" onClick={() => setStep(2)} className="text-[11px] text-aurora-violet underline mt-0.5">
                  Edit
                </button>
              </div>
              <div className="rounded-xl bg-white p-2.5 border border-aurora-line">
                <div className="text-aurora-muted">Work Experience</div>
                <div className="font-semibold text-aurora-ink">
                  {isFresherNoExp ? 'Student / Fresher' : `${experience.filter(e => e.organization).length} role(s)`}
                </div>
                <button type="button" onClick={() => setStep(3)} className="text-[11px] text-aurora-violet underline mt-0.5">
                  Edit
                </button>
              </div>
              <div className="rounded-xl bg-white p-2.5 border border-aurora-line">
                <div className="text-aurora-muted">Projects</div>
                <div className="font-semibold text-aurora-ink">
                  {projects.filter(p => p.title).length} project(s)
                </div>
                <button type="button" onClick={() => setStep(4)} className="text-[11px] text-aurora-violet underline mt-0.5">
                  Edit
                </button>
              </div>
              <div className="rounded-xl bg-white p-2.5 border border-aurora-line">
                <div className="text-aurora-muted">Certifications</div>
                <div className="font-semibold text-aurora-ink">
                  {certifications.filter(c => c.name).length} cert(s)
                </div>
                <button type="button" onClick={() => setStep(5)} className="text-[11px] text-aurora-violet underline mt-0.5">
                  Edit
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Footer Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-aurora-line">
        <div className="flex items-center gap-2">
          {step === 0 && onBackToChoice && (
            <button
              type="button"
              onClick={onBackToChoice}
              className={auroraButtonClass('ghost', 'md')}
            >
              <ArrowLeft className="w-4 h-4" /> Change Method
            </button>
          )}
          {step > 0 && (
            <button
              type="button"
              onClick={goPrev}
              className={auroraButtonClass('secondary', 'md')}
            >
              <ArrowLeft className="w-4 h-4" /> Previous
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {STEPS[step]?.optional && step < STEPS.length - 1 && (
            <button
              type="button"
              onClick={() => {
                setStepError(null);
                setStep(s => s + 1);
              }}
              className={auroraButtonClass('ghost', 'md')}
            >
              Skip for now
            </button>
          )}
          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={goNext}
              className={auroraButtonClass('primary', 'md')}
            >
              Continue <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleFinalSubmit}
              className={auroraButtonClass('primary', 'lg')}
            >
              <Sparkles className="w-4 h-4" />
              {isSubmitting ? 'Saving & Running Career Engine...' : 'Save & Activate Career Profile'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
