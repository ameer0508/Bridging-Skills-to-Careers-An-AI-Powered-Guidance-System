import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  GraduationCap,
  Sparkles,
  Lock,
  CheckCircle2,
  Cpu,
  BookOpen,
  X,
  Target
} from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';
import { useToast } from '../../../components/composite/Toast';
import { invalidateProfileIntelligence, saveUnifiedProfile } from '../profileApi';
import { Portal } from '../../../components/primitives/Portal/Portal';
import apiClient from '../../../lib/axios';

export interface FinalYearProfileBuilderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

const DOMAINS = [
  {
    id: 'cloud-devops',
    name: 'Cloud & DevOps Engineering',
    roles: ['Cloud DevOps Engineer', 'Site Reliability Engineer', 'Cloud Infrastructure Engineer'],
    skills: ['Docker', 'Kubernetes', 'AWS', 'Linux', 'CI/CD', 'Terraform', 'Python', 'Git', 'Bash', 'Prometheus'],
  },
  {
    id: 'fullstack-dev',
    name: 'Full Stack Software Development',
    roles: ['Full Stack Software Engineer', 'Frontend Engineer', 'Backend API Engineer'],
    skills: ['React', 'TypeScript', 'Node.js', 'Express', 'MongoDB', 'PostgreSQL', 'REST APIs', 'Git', 'HTML/CSS', 'Redis'],
  },
  {
    id: 'ai-ml',
    name: 'AI & Machine Learning Engineering',
    roles: ['Machine Learning Engineer', 'AI Research Engineer', 'Data Scientist'],
    skills: ['Python', 'PyTorch', 'TensorFlow', 'Scikit-Learn', 'FastAPI', 'Pandas', 'NumPy', 'NLP', 'Computer Vision', 'LLMs'],
  },
  {
    id: 'cybersecurity',
    name: 'Cybersecurity & Network Defense',
    roles: ['Cybersecurity Analyst', 'Security Engineer', 'Penetration Tester'],
    skills: ['Network Security', 'Linux', 'Cryptography', 'SIEM', 'Wireshark', 'Python', 'Ethical Hacking', 'OWASP', 'Vulnerability Assessment'],
  },
  {
    id: 'data-engineering',
    name: 'Data Science & Big Data Analytics',
    roles: ['Data Engineer', 'Big Data Analyst', 'BI Solutions Developer'],
    skills: ['SQL', 'Python', 'Apache Spark', 'BigQuery', 'Kafka', 'Data Pipelines', 'Pandas', 'Power BI', 'Airflow'],
  },
];

export const FinalYearProfileBuilderModal: React.FC<FinalYearProfileBuilderModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { addToast } = useToast();
  const queryClient = useQueryClient();
  const { user, updateUser } = useAuthStore();

  const [degree, setDegree] = useState('B.E. Computer Science & Engineering');
  const [semester, setSemester] = useState('4th Year');
  const [cgpa, setCgpa] = useState('8.5');
  const [selectedDomain, setSelectedDomain] = useState(DOMAINS[0].id);
  const [targetRole, setTargetRole] = useState(DOMAINS[0].roles[0]);
  const [selectedSkills, setSelectedSkills] = useState<string[]>(['Docker', 'Python', 'Git', 'Linux']);
  const [projectTitle, setProjectTitle] = useState('AI-Powered Career Guidance System');
  const [projectDesc, setProjectDesc] = useState('Built a full-stack guidance platform utilizing microservices, React 19, FastAPI, and deterministic NLP skill mapping.');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const currentDomain = DOMAINS.find(d => d.id === selectedDomain) || DOMAINS[0];

  const handleDomainChange = (domainId: string) => {
    setSelectedDomain(domainId);
    const dom = DOMAINS.find(d => d.id === domainId) || DOMAINS[0];
    setTargetRole(dom.roles[0]);
    // Pre-select default skills from that domain
    setSelectedSkills(dom.skills.slice(0, 4));
  };

  const toggleSkill = (skill: string) => {
    if (selectedSkills.includes(skill)) {
      setSelectedSkills(selectedSkills.filter(s => s !== skill));
    } else {
      setSelectedSkills([...selectedSkills, skill]);
    }
  };

  const handleSaveAndLockIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericCgpa = Number(cgpa);
    if (cgpa.trim() && (Number.isNaN(numericCgpa) || numericCgpa < 0 || numericCgpa > 10)) {
      addToast({ type: 'error', message: 'Cumulative CGPA must be a valid number between 0 and 10.' });
      return;
    }
    setIsSubmitting(true);

    try {
      const chosenRole = targetRole.trim() || currentDomain.roles[0];
      const saved = await saveUnifiedProfile({
        mode: 'manual',
        mergeStrategy: 'merge',
        basicInfo: {
          fullName: user?.fullName || 'SkillBridge Student',
          email: user?.email || '',
          phone: user?.phone || '',
          location: user?.location || 'Remote Flexible',
          bio: '',
        },
        education: degree.trim()
          ? [
              {
                institution: 'Engineering College',
                degree: degree.trim(),
                specialization: degree.includes('Computer Science') ? 'Computer Science & Engineering' : '',
                startYear: '',
                graduationYear: semester,
                grade: cgpa.trim(),
                source: 'manual',
              },
            ]
          : [],
        skills: {
          technical: [],
          programmingLanguages: [],
          frameworks: [],
          databases: [],
          tools: [],
          softSkills: [],
        },
        flatSkills: selectedSkills,
        experience: [],
        projects: projectTitle.trim()
          ? [
              {
                title: projectTitle.trim(),
                description: projectDesc.trim(),
                technologies: selectedSkills,
                skillsDemonstrated: selectedSkills,
                projectUrl: '',
                contributions: projectDesc.trim() ? [projectDesc.trim()] : [],
                source: 'manual',
              },
            ]
          : [],
        certifications: [],
        careerPreferences: {
          targetRoles: [chosenRole],
          preferredDomains: [currentDomain.name],
          careerInterests: currentDomain.roles,
          experienceLevel: 'entry',
          learningGoals: [],
        },
      });

      const meRes = await apiClient.get('/users/me').catch(() => null);
      const meUser = meRes?.data?.data?.user;

      updateUser({
        primaryCareerDomain: meUser?.primaryCareerDomain || saved.careerPreferences.preferredDomains[0] || currentDomain.name,
        targetRole: meUser?.targetRole || saved.careerPreferences.targetRoles[0] || chosenRole,
        targetCareerId: meUser?.targetCareerId || undefined,
        secondaryCareerDomains: saved.careerPreferences.careerInterests,
        onboardingCompleted: true,
        profileCompleted: true,
        profileSource: saved.profileSource,
      });

      invalidateProfileIntelligence(queryClient);

      addToast({
        type: 'success',
        message: `Profile saved! Target role locked in as: "${chosenRole}".`,
      });

      onSuccess?.();
      onClose();
    } catch {
      addToast({
        type: 'error',
        message: 'Could not update profile. Please try again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Portal>
      <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
        <div className="relative w-full max-w-3xl my-8 rounded-3xl border border-aurora-line bg-white shadow-2xl overflow-hidden text-aurora-ink">
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b border-aurora-line bg-aurora-canvas/60">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl text-white shadow-aurora-sm [background:var(--aurora-gradient-action)]">
                <GraduationCap className="h-6 w-6" />
              </span>
              <div>
                <h2 className="text-lg font-bold font-heading text-aurora-ink">
                  Final-Year Student Profile & Role Lock-In
                </h2>
                <p className="text-xs text-aurora-muted">
                  Direct profile creation for final-year students — no pre-existing PDF resume required!
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-aurora-muted hover:text-aurora-ink hover:bg-aurora-canvas transition cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSaveAndLockIn} className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
            {/* Academic Information */}
            <div className="space-y-3">
              <span className="text-xs font-bold uppercase tracking-wider text-aurora-indigo flex items-center gap-1.5">
                <BookOpen className="h-4 w-4" /> 1. Academic Credentials
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-aurora-ink">Degree & Branch</label>
                  <input
                    type="text"
                    value={degree}
                    onChange={e => setDegree(e.target.value)}
                    className="w-full rounded-xl border border-aurora-line bg-aurora-canvas/50 px-3 py-2 text-xs text-aurora-ink focus:outline-none focus:ring-1 focus:ring-aurora-violet"
                    placeholder="e.g. B.E. Computer Science"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-aurora-ink">Current Year</label>
                  <select
                    value={semester}
                    onChange={e => setSemester(e.target.value)}
                    className="w-full rounded-xl border border-aurora-line bg-aurora-canvas/50 px-3 py-2 text-xs text-aurora-ink focus:outline-none focus:ring-1 focus:ring-aurora-violet"
                  >
                    <option value="1st Year">1st Year</option>
                    <option value="2nd Year">2nd Year</option>
                    <option value="3rd Year">3rd Year</option>
                    <option value="4th Year">4th Year</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-aurora-ink">Cumulative CGPA</label>
                  <input
                    type="text"
                    value={cgpa}
                    onChange={e => setCgpa(e.target.value)}
                    className="w-full rounded-xl border border-aurora-line bg-aurora-canvas/50 px-3 py-2 text-xs text-aurora-ink focus:outline-none focus:ring-1 focus:ring-aurora-violet"
                    placeholder="e.g. 8.6"
                  />
                </div>
              </div>
            </div>

            {/* Target Career Domain & Role Lock-In */}
            <div className="space-y-3">
              <span className="text-xs font-bold uppercase tracking-wider text-aurora-indigo flex items-center gap-1.5">
                <Target className="h-4 w-4" /> 2. Target Domain & Role Lock-In
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-aurora-ink">Career Domain</label>
                  <select
                    value={selectedDomain}
                    onChange={e => handleDomainChange(e.target.value)}
                    className="w-full rounded-xl border border-aurora-line bg-aurora-canvas/50 px-3 py-2 text-xs text-aurora-ink font-semibold focus:outline-none focus:ring-1 focus:ring-aurora-violet"
                  >
                    {DOMAINS.map(d => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-aurora-ink flex items-center gap-1">
                    <Lock className="h-3.5 w-3.5 text-aurora-violet" /> Lock-In Target Role
                  </label>
                  <select
                    value={targetRole}
                    onChange={e => setTargetRole(e.target.value)}
                    className="w-full rounded-xl border border-aurora-violet/40 bg-white px-3 py-2 text-xs text-aurora-indigo font-bold focus:outline-none focus:ring-2 focus:ring-aurora-violet/30"
                  >
                    {currentDomain.roles.map(r => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Technical Skills Selectors */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-aurora-indigo flex items-center gap-1.5">
                  <Cpu className="h-4 w-4" /> 3. Skills Known ({selectedSkills.length} selected)
                </span>
                <span className="text-[11px] text-aurora-muted">Click to toggle skills</span>
              </div>
              <div className="flex flex-wrap gap-1.5 p-3 rounded-2xl border border-aurora-line bg-aurora-canvas/50">
                {currentDomain.skills.map(skill => {
                  const isChecked = selectedSkills.includes(skill);
                  return (
                    <button
                      key={skill}
                      type="button"
                      onClick={() => toggleSkill(skill)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                        isChecked
                          ? '[background:var(--aurora-gradient-action)] text-white shadow-aurora-xs'
                          : 'bg-white border border-aurora-line text-aurora-ink hover:border-aurora-lavender'
                      }`}
                    >
                      {isChecked && <CheckCircle2 className="h-3 w-3" />}
                      {skill}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Academic / Capstone Project */}
            <div className="space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider text-aurora-indigo flex items-center gap-1.5">
                <Sparkles className="h-4 w-4" /> 4. Final Year Capstone Project
              </span>
              <div className="space-y-2">
                <input
                  type="text"
                  value={projectTitle}
                  onChange={e => setProjectTitle(e.target.value)}
                  className="w-full rounded-xl border border-aurora-line bg-aurora-canvas/50 px-3 py-2 text-xs text-aurora-ink font-semibold focus:outline-none focus:ring-1 focus:ring-aurora-violet"
                  placeholder="Project Title (e.g. AI-Powered Career Guidance System)"
                />
                <textarea
                  rows={2}
                  value={projectDesc}
                  onChange={e => setProjectDesc(e.target.value)}
                  className="w-full rounded-xl border border-aurora-line bg-aurora-canvas/50 p-3 text-xs text-aurora-ink focus:outline-none focus:ring-1 focus:ring-aurora-violet"
                  placeholder="Brief summary of technologies, architecture, and outcomes..."
                />
              </div>
            </div>

            {/* Submit / Lock-In Button */}
            <div className="pt-2 flex items-center justify-end gap-3 border-t border-aurora-line">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-aurora-line text-xs font-semibold text-aurora-muted hover:text-aurora-ink cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 rounded-2xl [background:var(--aurora-gradient-action)] px-5 py-2.5 text-xs font-bold text-white shadow-aurora-md hover:opacity-95 transition cursor-pointer disabled:opacity-50"
              >
                <Lock className="h-3.5 w-3.5" />
                {isSubmitting ? 'Locking in Role...' : `Lock in "${targetRole}" & Save Profile`}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Portal>
  );
};
