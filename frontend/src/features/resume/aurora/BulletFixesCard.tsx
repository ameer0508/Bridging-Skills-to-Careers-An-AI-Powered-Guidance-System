import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  TrendingUp,
  Zap,
  BookOpen,
  RefreshCw,
} from 'lucide-react';
import apiClient from '../../../lib/axios';
import { useAuthStore } from '../../../store/authStore';
import { cardClass, CardHeader } from '../../../design/aurora/ui';
import { Pill } from '../../../design/aurora/kit';
import { auroraButtonClass } from '../../../design/aurora/buttonStyles';

interface OptimizeBulletResult {
  original: string;
  improved: string;
  explanation: string;
  targetRole: string;
  score: number;
  aiPowered: boolean;
  weakVerbsFound: string[];
  hasMetrics: boolean;
  suggestedMetricsToMeasure: string[];
  starBreakdown: {
    situation: string;
    task: string;
    action: string;
    result: string;
  };
}

const SAMPLE_BULLETS = [
  'Worked on backend APIs using Node.js and MongoDB for college portal',
  'Helped build a React dashboard with charts and authentication',
  'Used Docker and Kubernetes to deploy microservices on the cloud',
  'Worked on a machine learning project for student skill prediction',
];

export const BulletFixesCard: React.FC = () => {
  const user = useAuthStore((s) => s.user);
  const [bulletText, setBulletText] = useState(SAMPLE_BULLETS[0]);
  const [copied, setCopied] = useState(false);

  const optimizeMutation = useMutation({
    mutationFn: async (bullet: string): Promise<OptimizeBulletResult> => {
      const res = await apiClient.post('/resumes/optimize-bullet', {
        bullet,
        targetRole: user?.targetRole || undefined,
      });
      return res.data.data;
    },
  });

  const result = optimizeMutation.data;
  const activeRole = result?.targetRole || user?.targetRole || 'Software Engineer';

  const handleCopy = () => {
    if (!result?.improved) return;
    navigator.clipboard.writeText(result.improved);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section className={cardClass} aria-labelledby="bullet-fixes-heading" data-testid="bullet-fixes-card">
      <CardHeader
        id="bullet-fixes-heading"
        icon={<TrendingUp className="h-5 w-5 text-aurora-violet" aria-hidden="true" />}
        title="Resume Bullet Point Fix & Action Verb Optimizer"
        lead={`Evaluates resume/project bullets using the STAR framework for ${activeRole}, strengthening weak verbs without fabricating numbers.`}
      />

      <div className="space-y-4 pt-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-aurora-muted">
            <span className="font-semibold text-aurora-ink flex items-center gap-1">
              <Zap className="h-3 w-3 text-amber-500" /> Sample:
            </span>
            {SAMPLE_BULLETS.map((sample, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setBulletText(sample)}
                className={`px-2.5 py-1 rounded-xl border transition text-left cursor-pointer ${
                  bulletText === sample
                    ? 'bg-aurora-violet/10 border-aurora-violet text-aurora-violet font-semibold'
                    : 'bg-white border-aurora-line text-aurora-muted hover:border-aurora-lavender'
                }`}
              >
                Sample {idx + 1}
              </button>
            ))}
          </div>
          <Pill tone="violet">Target: {activeRole}</Pill>
        </div>

        <div className="space-y-2">
          <label htmlFor="bullet-input" className="text-xs font-semibold text-aurora-ink block">
            Your Resume / Project Bullet Point
          </label>
          <textarea
            id="bullet-input"
            rows={2}
            value={bulletText}
            onChange={(e) => setBulletText(e.target.value)}
            className="w-full rounded-2xl border border-aurora-line bg-white p-3 text-sm text-aurora-ink focus:border-aurora-violet focus:outline-none focus:ring-2 focus:ring-aurora-violet/20"
            placeholder="Paste a bullet point from your resume or projects..."
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-aurora-muted">
              Only facts you provide are kept; missing metrics are flagged for you to measure.
            </span>
            <button
              type="button"
              disabled={bulletText.trim().length < 8 || optimizeMutation.isPending}
              onClick={() => optimizeMutation.mutate(bulletText)}
              className={auroraButtonClass('primary', 'md')}
            >
              {optimizeMutation.isPending ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Analyzing STAR Structure...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>Optimize with STAR</span>
                </>
              )}
            </button>
          </div>
        </div>

        {optimizeMutation.isError && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            Could not optimize bullet right now. Please check your input (8–600 characters) and try again.
          </div>
        )}

        {result && (
          <div className="space-y-4">
            {/* Score & STAR Breakdown */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start rounded-2xl border border-aurora-line bg-aurora-canvas/60 p-4">
              <div className="sm:col-span-3 flex items-center gap-3">
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white font-bold font-heading text-lg ${
                    result.score >= 80 ? 'bg-emerald-600' : result.score >= 55 ? 'bg-amber-500' : 'bg-rose-500'
                  }`}
                >
                  {result.score}
                </div>
                <div>
                  <p className="text-xs font-semibold text-aurora-ink">Input Clarity</p>
                  <Pill tone={result.score >= 80 ? 'mint' : result.score >= 55 ? 'amber' : 'neutral'}>
                    {result.score >= 80 ? 'Strong' : result.score >= 55 ? 'Needs Metric' : 'Needs STAR'}
                  </Pill>
                </div>
              </div>

              <div className="sm:col-span-9 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {(['situation', 'task', 'action', 'result'] as const).map((k) => (
                  <div key={k} className="rounded-xl bg-white border border-aurora-line px-3 py-2">
                    <span className="font-bold uppercase text-[10px] tracking-wider text-aurora-indigo block">
                      {k}
                    </span>
                    <span className="text-aurora-ink">{result.starBreakdown[k]}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Before / After Comparison */}
            <div className="rounded-2xl border border-aurora-violet/30 bg-white p-4 shadow-aurora-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-aurora-indigo">
                  <Sparkles className="h-4 w-4 text-aurora-violet" />
                  Improved Bullet ({result.aiPowered ? 'Local Qwen3 + STAR' : 'STAR Rule Engine'})
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-aurora-line bg-aurora-canvas px-3 py-1 text-xs font-semibold text-aurora-ink hover:border-aurora-violet hover:text-aurora-indigo transition cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" /> Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy Bullet
                    </>
                  )}
                </button>
              </div>

              <div className="grid gap-2 sm:grid-cols-2 text-xs">
                <div className="rounded-xl bg-aurora-canvas/60 border border-aurora-line p-3">
                  <span className="font-semibold text-aurora-muted uppercase text-[10px] block mb-1">Before</span>
                  <p className="text-aurora-slate">{result.original}</p>
                </div>
                <div className="rounded-xl bg-emerald-50/60 border border-emerald-200 p-3">
                  <span className="font-semibold text-emerald-800 uppercase text-[10px] block mb-1">After</span>
                  <p className="text-aurora-ink font-medium select-all">{result.improved}</p>
                </div>
              </div>

              <p className="text-xs text-aurora-muted flex items-start gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{result.explanation}</span>
              </p>

              {result.suggestedMetricsToMeasure.length > 0 && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-semibold">No metrics provided (not invented):</strong> consider measuring{' '}
                    {result.suggestedMetricsToMeasure.join(', ')} for your real project.
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Quick Power Verb Reference */}
        <div className="rounded-2xl border border-aurora-line bg-aurora-canvas/40 p-3 space-y-1.5 text-xs">
          <p className="font-semibold text-aurora-ink flex items-center gap-1.5">
            <BookOpen className="h-3.5 w-3.5 text-aurora-indigo" /> Strong Action Verbs:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {['Architected', 'Engineered', 'Optimized', 'Implemented', 'Containerized', 'Benchmarked', 'Automated', 'Evaluated', 'Instrumented', 'Designed'].map((verb) => (
              <span key={verb} className="rounded-lg bg-white border border-aurora-line px-2 py-0.5 font-medium text-aurora-ink">
                {verb}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
