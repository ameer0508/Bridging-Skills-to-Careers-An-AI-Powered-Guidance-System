import React, { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Compass, X, Search, Plus } from 'lucide-react';
import {
  CAREER_DOMAINS,
  SECONDARY_INTEREST_TAGS
} from '../../onboarding/careerDomains';
import { DialogFrame } from '../../../design/aurora/DialogFrame';
import { fetchCareerDomains, createCustomCareer, type CareerDomainWithRoles } from '../profileApi';

export interface CareerPreferencesEditorProps {
  isOpen: boolean;
  onClose: () => void;
  currentPrimaryDomain: string;
  currentSecondaryDomains: string[];
  currentTargetRole: string;
  currentExperienceLevel: string;
  currentLocation?: string;
  onSave: (data: {
    primaryCareerDomain: string;
    secondaryCareerDomains: string[];
    targetRole: string;
    experienceLevel: string;
    location?: string;
  }) => Promise<void>;
  isSaving?: boolean;
}

export const CareerPreferencesEditor: React.FC<CareerPreferencesEditorProps> = ({
  isOpen,
  onClose,
  currentPrimaryDomain,
  currentSecondaryDomains,
  currentTargetRole,
  currentExperienceLevel,
  currentLocation = '',
  onSave,
  isSaving = false,
}) => {
  const queryClient = useQueryClient();
  const [selectedDomainId, setSelectedDomainId] = useState(() => {
    const match = CAREER_DOMAINS.find(
      (d) => d.name.toLowerCase() === currentPrimaryDomain.toLowerCase() || d.id === currentPrimaryDomain
    );
    return match ? match.id : 'software-engineering';
  });

  const [targetRole, setTargetRole] = useState(currentTargetRole || '');
  const [roleQuery, setRoleQuery] = useState('');
  const [customRoleInput, setCustomRoleInput] = useState('');
  const [isAddingCustomRole, setIsAddingCustomRole] = useState(false);
  const [customRoleFeedback, setCustomRoleFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [selectedTags, setSelectedTags] = useState<string[]>(currentSecondaryDomains || []);
  const [experienceLevel, setExperienceLevel] = useState(currentExperienceLevel || 'entry');
  const [location, setLocation] = useState(currentLocation || 'Remote Flexible');
  const [error, setError] = useState<string | null>(null);

  const { data: dbDomains = [] } = useQuery<CareerDomainWithRoles[]>({
    queryKey: ['careers', 'domains'],
    queryFn: fetchCareerDomains,
    enabled: isOpen,
  });

  const domainOptions = useMemo(() => {
    if (dbDomains.length > 0) {
      return dbDomains.map((d) => ({
        id: d.id,
        name: d.name,
        desc: d.description,
        specializations: d.specializations,
        roles: d.roles,
      }));
    }
    return CAREER_DOMAINS.map((d) => ({
      id: d.id,
      name: d.name,
      desc: d.desc,
      specializations: SECONDARY_INTEREST_TAGS[d.id] || [],
      roles: [],
    }));
  }, [dbDomains]);

  const currentDomain = domainOptions.find((d) => d.id === selectedDomainId) || domainOptions[0];
  const domainRoles = useMemo(() => currentDomain?.roles || [], [currentDomain]);
  const availableTags =
    (currentDomain?.specializations?.length ? currentDomain.specializations : SECONDARY_INTEREST_TAGS[selectedDomainId]) || [];

  const filteredRoles = useMemo(() => {
    const q = roleQuery.trim().toLowerCase();
    return domainRoles.filter((r) =>
      !q ? true : r.title.toLowerCase().includes(q) || r.category.toLowerCase().includes(q)
    );
  }, [domainRoles, roleQuery]);

  if (!isOpen) return null;

  const handleDomainChange = (domainId: string) => {
    setSelectedDomainId(domainId);
    setSelectedTags([]);
    setRoleQuery('');
    setCustomRoleFeedback(null);
    const nextDomain = domainOptions.find((d) => d.id === domainId);
    if (nextDomain && targetRole) {
      const stillValid = nextDomain.roles.some(
        (r) => r.title.toLowerCase() === targetRole.trim().toLowerCase()
      );
      if (!stillValid) {
        setTargetRole('');
        setError(`Switched domain to ${nextDomain.name}. Please choose a target role from this domain.`);
      } else {
        setError(null);
      }
    }
  };

  const handleAddCustomRole = async () => {
    const clean = customRoleInput.trim();
    if (clean.length < 2) {
      setCustomRoleFeedback({ type: 'error', text: 'Enter at least 2 characters for a custom role.' });
      return;
    }
    setIsAddingCustomRole(true);
    setCustomRoleFeedback(null);
    try {
      const res = await createCustomCareer({ title: clean, domain: currentDomain.name });
      queryClient.invalidateQueries({ queryKey: ['careers', 'domains'] });
      queryClient.invalidateQueries({ queryKey: ['careers', 'catalog'] });
      setTargetRole(res.career.title);
      setCustomRoleInput('');
      setError(null);
      setCustomRoleFeedback({
        type: 'success',
        text: res.alreadyExists
          ? `Matched existing role "${res.career.title}" (${res.career.domain}).`
          : `Created custom role "${res.career.title}" under ${res.career.domain}.`,
      });
    } catch (err: unknown) {
      setCustomRoleFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to create custom role.',
      });
    } finally {
      setIsAddingCustomRole(false);
    }
  };

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!targetRole.trim()) {
      setError(`Please select a target role within ${currentDomain.name}.`);
      return;
    }
    if (
      domainRoles.length > 0 &&
      !domainRoles.some((r) => r.title.toLowerCase() === targetRole.trim().toLowerCase())
    ) {
      setError(`"${targetRole}" does not belong to ${currentDomain.name}. Please pick a role in this domain or add it as a custom role.`);
      return;
    }
    try {
      await onSave({
        primaryCareerDomain: currentDomain.name,
        secondaryCareerDomains: selectedTags,
        targetRole: targetRole.trim(),
        experienceLevel,
        location: location.trim() || 'Remote Flexible',
      });
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update career preferences');
    }
  };

  return (
    <DialogFrame onClose={onClose} label="Career preferences">
      <div className="relative w-full max-w-2xl max-h-[92vh] overflow-y-auto p-6 sm:p-8 rounded-t-3xl sm:rounded-3xl bg-white border border-aurora-line shadow-aurora-lg space-y-6 text-xs custom-scrollbar">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-aurora-line pb-4">
          <div>
            <h3 className="text-base font-bold text-aurora-ink tracking-tight flex items-center gap-2">
              <Compass className="w-4 h-4 text-aurora-indigo" />
              Configure Career Direction & Preferences
            </h3>
            <p className="text-[11px] text-aurora-muted">
              Your choices recalibrate skill gap analysis, recommendations, and job matching.
            </p>
          </div>
          <button
            onClick={onClose}
            type="button"
            className="p-1.5 rounded-xl hover:bg-aurora-canvas text-aurora-muted hover:text-aurora-indigo transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-5">
          {/* Step 1: Primary Career Domain */}
          <div className="space-y-2">
            <label className="text-[11px] font-bold text-aurora-muted uppercase block">
              1. Primary Career Domain
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {domainOptions.map((domain) => {
                const isSelected = selectedDomainId === domain.id;
                return (
                  <button
                    key={domain.id}
                    type="button"
                    onClick={() => handleDomainChange(domain.id)}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer flex items-start gap-2.5 ${
                      isSelected
                        ? 'bg-violet-50 border-indigo-500 text-aurora-ink shadow-md'
                        : 'bg-aurora-canvas/60 border-aurora-line text-aurora-muted hover:border-aurora-line'
                    }`}
                  >
                    <div className="space-y-0.5 min-w-0">
                      <strong className="text-xs font-bold block truncate text-aurora-ink">
                        {domain.name}
                      </strong>
                      <span className="text-[10px] text-aurora-muted block line-clamp-1">
                        {domain.desc}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Specific Target Role (Searchable Catalogue + Custom Role) */}
          <div className="space-y-2.5">
            <label className="text-[11px] font-bold text-aurora-muted uppercase block">
              2. Target Career Direction
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-aurora-muted absolute left-3.5 top-3" />
              <input
                type="text"
                value={roleQuery}
                onChange={(e) => setRoleQuery(e.target.value)}
                placeholder={`Search ${domainRoles.length} roles in ${currentDomain?.name || 'domain'}...`}
                className="w-full pl-9 pr-4 py-2 rounded-xl bg-aurora-canvas border border-aurora-line text-aurora-ink placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-xs"
              />
            </div>

            <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto p-1 custom-scrollbar">
              {filteredRoles.map((role) => {
                const selected = targetRole.toLowerCase() === role.title.toLowerCase();
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => {
                      setTargetRole(role.title);
                      setError(null);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold border transition cursor-pointer ${
                      selected
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                        : 'bg-aurora-canvas text-aurora-ink border-aurora-line hover:border-indigo-400'
                    }`}
                  >
                    {role.title}
                  </button>
                );
              })}
            </div>

            <div className="flex gap-2 items-center">
              <input
                type="text"
                value={customRoleInput}
                onChange={(e) => setCustomRoleInput(e.target.value)}
                placeholder="Or add a custom target role..."
                className="flex-1 px-3.5 py-2 rounded-xl bg-aurora-canvas border border-aurora-line text-aurora-ink placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-xs"
              />
              <button
                type="button"
                onClick={handleAddCustomRole}
                disabled={isAddingCustomRole || !customRoleInput.trim()}
                className="px-3.5 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 font-bold text-xs flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {isAddingCustomRole ? 'Adding...' : 'Add'}
              </button>
            </div>

            {customRoleFeedback && (
              <div
                className={`px-3 py-2 rounded-xl text-[11px] border ${
                  customRoleFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                {customRoleFeedback.text}
              </div>
            )}

            <div className="text-[11px] text-aurora-muted">
              Selected target role: <strong className="text-aurora-ink">{targetRole || 'None'}</strong>
            </div>
          </div>

          {/* Step 2b: Geographic Preference */}
          <div className="space-y-2">
            <label className="text-[11px] font-bold text-aurora-muted uppercase block">
              Geographic / Work-Mode Preference
            </label>
            <div className="flex flex-wrap gap-1.5">
              {['Remote', 'Hybrid', 'On-site', 'Remote Flexible'].map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setLocation(mode)}
                  className={`px-3 py-1 rounded-xl text-[11px] font-semibold border cursor-pointer transition ${
                    location.toLowerCase() === mode.toLowerCase()
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-aurora-canvas text-aurora-muted border-aurora-line hover:text-aurora-ink'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Remote Flexible, Hybrid - Bengaluru, On-site"
              className="w-full px-3.5 py-2 rounded-xl bg-aurora-canvas border border-aurora-line text-aurora-ink placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-xs"
            />
          </div>

          {/* Step 3: Seniority / Experience Tier */}
          <div className="space-y-2">
            <label className="text-[11px] font-bold text-aurora-muted uppercase block">
              3. Experience Tier
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {[
                { id: 'entry', label: 'Entry' },
                { id: 'mid', label: 'Mid' },
                { id: 'senior', label: 'Senior' },
                { id: 'lead', label: 'Staff / Lead' },
                { id: 'executive', label: 'Executive' },
              ].map((tier) => (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => setExperienceLevel(tier.id)}
                  className={`py-2 px-3 rounded-xl border text-center font-bold text-xs transition cursor-pointer ${
                    experienceLevel === tier.id
                      ? 'text-white [background:var(--aurora-gradient-action)] border-indigo-500 shadow-aurora-sm'
                      : 'bg-aurora-canvas text-aurora-muted border-aurora-line hover:text-aurora-indigo'
                  }`}
                >
                  {tier.label}
                </button>
              ))}
            </div>
          </div>

          {/* Step 4: Specialization Focus Areas */}
          {availableTags.length > 0 && (
            <div className="space-y-2">
              <label className="text-[11px] font-bold text-aurora-muted uppercase block">
                4. Secondary Specialization Tags
              </label>
              <div className="flex items-center gap-2 flex-wrap">
                {availableTags.map((tag) => {
                  const isSelected = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      className={`px-3 py-1 rounded-xl text-[10px] font-bold transition cursor-pointer border ${
                        isSelected
                          ? 'bg-aurora-violet/[0.06] text-aurora-indigo border-aurora-violet/25 shadow-sm'
                          : 'bg-aurora-canvas text-aurora-muted border-aurora-line hover:border-aurora-line'
                      }`}
                    >
                      # {tag}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-aurora-line">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-aurora-canvas hover:bg-aurora-line text-aurora-muted transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || !targetRole.trim()}
              className="px-5 py-2 rounded-xl [background:var(--aurora-gradient-action)] hover:brightness-110 text-white font-bold transition cursor-pointer shadow-lg shadow-indigo-600/30 flex items-center gap-2"
            >
              {isSaving ? 'Synchronizing...' : 'Save & Recalibrate'}
            </button>
          </div>
        </form>
      </div>
    </DialogFrame>
  );
};
