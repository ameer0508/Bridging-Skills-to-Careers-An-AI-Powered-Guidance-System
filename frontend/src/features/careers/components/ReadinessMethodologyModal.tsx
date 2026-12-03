import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ShieldCheck, Scale, Cpu, AlertTriangle, Award, CheckCircle2 } from 'lucide-react';

interface ReadinessMethodologyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ReadinessMethodologyModal: React.FC<ReadinessMethodologyModalProps> = ({
  isOpen,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 overflow-y-auto">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          className="relative w-full max-w-3xl rounded-3xl border border-aurora-line bg-aurora-canvas p-6 sm:p-8 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto custom-scrollbar"
        >
          {/* Header */}
          <div className="flex items-start justify-between border-b border-aurora-line pb-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full border border-aurora-violet/25 bg-aurora-violet/[0.06] text-[10px] font-bold text-aurora-violet uppercase tracking-widest">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Deterministic Scoring Architecture</span>
              </div>
              <h3 className="text-lg sm:text-xl font-display font-bold text-aurora-ink tracking-tight">
                Career Readiness Diagnostic Methodology
              </h3>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-aurora-canvas hover:bg-aurora-canvas text-aurora-muted hover:text-aurora-indigo transition-all cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Core Formula Section */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-aurora-violet uppercase tracking-wider">
              <Scale className="w-4 h-4 text-aurora-violet" />
              <span>1. Multidimensional Composite Formula</span>
            </div>
            <div className="p-4 rounded-2xl bg-aurora-canvas/60 border border-aurora-line space-y-2 text-xs">
              <p className="text-aurora-indigo font-bold">
                Base = weighted sum of the dimensions below (technical skills, experience, projects, education)
              </p>
              <p className="text-amber-700 font-bold">
                Penalty = 0.3 × (missing required skills / required skills)
              </p>
              <p className="text-emerald-700 font-bold">
                Readiness = Base × (1 − Penalty)
              </p>
            </div>
            <p className="text-xs text-aurora-muted leading-relaxed">
              The same penalty is applied to the match score, to readiness and to job matches, so a missing required skill counts the same everywhere. Each dimension scores your recorded evidence against the career's requirements; none of it predicts hiring.
            </p>
          </div>

          {/* 4 Pillars Breakdown */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-aurora-indigo uppercase tracking-wider">
              <Cpu className="w-4 h-4 text-aurora-indigo" />
              <span>2. The dimensions</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-aurora-canvas/60 border border-aurora-line space-y-1">
                <span className="font-bold text-aurora-ink block">Technical skills</span>
                <p className="text-aurora-muted text-[11px] leading-relaxed">
                  How much of the career's skill list your evidence covers, weighted by how strongly each skill is shown.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-aurora-canvas/60 border border-aurora-line space-y-1">
                <span className="font-bold text-aurora-ink block">Experience</span>
                <p className="text-aurora-muted text-[11px] leading-relaxed">
                  Required skills used in roles on your resume. For entry-level students, projects also count as experience at half credit.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-aurora-canvas/60 border border-aurora-line space-y-1">
                <span className="font-bold text-aurora-ink block">Projects</span>
                <p className="text-aurora-muted text-[11px] leading-relaxed">
                  Skills applied in projects on your resume or portfolio.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-aurora-canvas/60 border border-aurora-line space-y-1">
                <span className="font-bold text-aurora-ink block">Education</span>
                <p className="text-aurora-muted text-[11px] leading-relaxed">
                  Your degree, whether its branch is relevant to the career, and your grade, from the education on your profile.
                </p>
              </div>
            </div>
          </div>

          {/* Penalty and Tier Classification */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-700 uppercase tracking-wider">
              <AlertTriangle className="w-4 h-4 text-amber-700" />
              <span>3. Missing required skills and tiers</span>
            </div>
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-2 text-xs">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <p className="text-aurora-muted leading-relaxed">
                  <span className="text-aurora-ink font-bold">Missing required skills:</span> each required skill with no evidence lowers readiness; with every required skill missing the reduction is 30%.
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-amber-200 text-[11px]">
                <div className="p-2 rounded-lg bg-aurora-canvas/60 border border-aurora-line text-center">
                  <span className="text-aurora-muted block text-[9px]">≥ 75%</span>
                  <span className="text-emerald-700 font-bold">Strong evidence</span>
                </div>
                <div className="p-2 rounded-lg bg-aurora-canvas/60 border border-aurora-line text-center">
                  <span className="text-aurora-muted block text-[9px]">≥ 50%</span>
                  <span className="text-aurora-violet font-bold">Solid foundation</span>
                </div>
                <div className="p-2 rounded-lg bg-aurora-canvas/60 border border-aurora-line text-center">
                  <span className="text-aurora-muted block text-[9px]">≥ 25%</span>
                  <span className="text-aurora-indigo font-bold">Developing</span>
                </div>
                <div className="p-2 rounded-lg bg-aurora-canvas/60 border border-aurora-line text-center">
                  <span className="text-aurora-muted block text-[9px]">&lt; 25%</span>
                  <span className="text-rose-700 font-bold">Early stage</span>
                </div>
              </div>
            </div>
          </div>

          {/* Zero Hallucination Guarantee */}
          <div className="p-4 rounded-2xl bg-aurora-canvas/60 border border-aurora-line flex items-center gap-3">
            <Award className="w-5 h-5 text-emerald-700 shrink-0" />
            <p className="text-xs text-aurora-muted leading-relaxed">
              <span className="text-aurora-ink font-bold">Zero-Hallucination Policy:</span> SkillBridge does not prompt language models to generate arbitrary readiness numbers. Scores are computed deterministically via <code className="text-aurora-violet">ReadinessCalculator.ts</code> directly on the server.
            </p>
          </div>

          {/* Footer Action */}
          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl bg-aurora-violet hover:bg-aurora-indigo text-white font-bold text-xs shadow-lg transition-all cursor-pointer"
            >
              Understood
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default ReadinessMethodologyModal;
