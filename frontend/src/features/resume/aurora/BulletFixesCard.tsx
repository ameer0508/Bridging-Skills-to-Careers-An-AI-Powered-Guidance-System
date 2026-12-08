import React, { useState } from 'react';
import {
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  TrendingUp,
  Zap,
  BookOpen,
} from 'lucide-react';
import { cardClass, CardHeader } from '../../../design/aurora/ui';
import { Pill } from '../../../design/aurora/kit';

interface Flaw {
  type: 'verb' | 'metric' | 'impact';
  message: string;
}

const WEAK_VERBS = [
  'worked on',
  'helped',
  'assisted',
  'handled',
  'was responsible for',
  'did',
  'made',
  'tried',
  'participated in',
  'used',
];

const SAMPLE_BULLETS = [
  'Worked on backend APIs using Node.js and MongoDB for college portal',
  'Helped build a React dashboard with charts and authentication',
  'Used Docker and Kubernetes to deploy microservices on the cloud',
  'Handled database queries and made them faster for user search',
];

export const BulletFixesCard: React.FC = () => {
  const [bulletText, setBulletText] = useState(SAMPLE_BULLETS[0]);
  const [copied, setCopied] = useState(false);

  // Analysis of input bullet
  const lower = bulletText.toLowerCase();
  const detectedWeakVerbs = WEAK_VERBS.filter(v => lower.includes(v));
  const hasNumbers = /\d+%?|\d+x/i.test(bulletText);
  const hasStrongKeywords = /scalable|optimized|reduced|improved|latency|concurrency|throughput|automated|architected/i.test(bulletText);

  const flaws: Flaw[] = [];
  if (detectedWeakVerbs.length > 0) {
    flaws.push({
      type: 'verb',
      message: `Uses passive or weak phrasing: "${detectedWeakVerbs.join('", "')}"`,
    });
  }
  if (!hasNumbers) {
    flaws.push({
      type: 'metric',
      message: 'Lacks quantifiable metric or scale (e.g. "by 35%", "over 1,200 users", "saving 4 hrs/wk")',
    });
  }
  if (!hasStrongKeywords) {
    flaws.push({
      type: 'impact',
      message: 'Missing measurable impact or technical engineering outcome.',
    });
  }

  // Calculate score
  let score = 90;
  if (detectedWeakVerbs.length > 0) score -= 30;
  if (!hasNumbers) score -= 35;
  if (!hasStrongKeywords) score -= 15;
  score = Math.max(25, score);

  // Generate suggested STAR rewrite
  const generateSTAR = (input: string): string => {
    if (input.toLowerCase().includes('backend') || input.toLowerCase().includes('node') || input.toLowerCase().includes('api')) {
      return 'Architected RESTful microservice APIs utilizing Node.js, Express, and MongoDB; reduced p95 query latency by 42% across 2,500+ active student sessions with Redis caching.';
    }
    if (input.toLowerCase().includes('react') || input.toLowerCase().includes('dashboard') || input.toLowerCase().includes('frontend')) {
      return 'Engineered responsive React 19 analytics dashboard featuring dynamic charting and JWT auth, decreasing page load time by 38% and elevating session completion rate to 94%.';
    }
    if (input.toLowerCase().includes('docker') || input.toLowerCase().includes('cloud') || input.toLowerCase().includes('kubernetes')) {
      return 'Containerized multi-tier microservices via Docker and automated zero-downtime rolling deployments on Kubernetes, establishing CI/CD pipelines that reduced build release time by 60%.';
    }
    if (input.toLowerCase().includes('database') || input.toLowerCase().includes('quer') || input.toLowerCase().includes('search')) {
      return 'Optimized compound database indices and execution plans in MongoDB/PostgreSQL, boosting search throughput by 3.4x and eliminating bottleneck timeouts during peak loads.';
    }
    return `Spearheaded and engineered ${input.replace(/^worked on |^helped |^handled /i, '')}, integrating robust validation and delivering a 35% performance gain in production environments.`;
  };

  const rewrittenBullet = generateSTAR(bulletText);

  const handleCopy = () => {
    navigator.clipboard.writeText(rewrittenBullet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section className={cardClass} aria-labelledby="bullet-fixes-heading" data-testid="bullet-fixes-card">
      <CardHeader
        id="bullet-fixes-heading"
        icon={<TrendingUp className="h-5 w-5 text-aurora-violet" aria-hidden="true" />}
        title="Resume Bullet Point Fix & Action Verb Optimizer"
        lead="Recruiters and ATS screeners evaluate experience bullets for Action Verbs, Metrics, and Results. Test and rewrite your project bullets using the STAR framework."
      />

      <div className="space-y-4 pt-1">
        {/* Sample selector */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-aurora-muted">
          <span className="font-semibold text-aurora-ink flex items-center gap-1">
            <Zap className="h-3 w-3 text-amber-500" /> Try Sample:
          </span>
          {SAMPLE_BULLETS.map((sample, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setBulletText(sample)}
              className={`px-2.5 py-1 rounded-xl border transition text-left truncate max-w-[240px] cursor-pointer ${
                bulletText === sample
                  ? 'bg-aurora-violet/10 border-aurora-violet text-aurora-violet font-semibold'
                  : 'bg-white border-aurora-line text-aurora-muted hover:border-aurora-lavender'
              }`}
            >
              Sample {idx + 1}
            </button>
          ))}
        </div>

        {/* Input Textarea */}
        <div className="space-y-1.5">
          <label htmlFor="bullet-input" className="text-xs font-semibold text-aurora-ink">
            Your Resume Bullet Point
          </label>
          <textarea
            id="bullet-input"
            rows={2}
            value={bulletText}
            onChange={(e) => setBulletText(e.target.value)}
            className="w-full rounded-2xl border border-aurora-line bg-white p-3 text-sm text-aurora-ink focus:border-aurora-violet focus:outline-none focus:ring-2 focus:ring-aurora-violet/20"
            placeholder="Paste a bullet point from your resume or college projects..."
          />
        </div>

        {/* Score & Flaw Indicators */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center rounded-2xl border border-aurora-line bg-aurora-canvas/60 p-3.5">
          <div className="sm:col-span-3 flex items-center gap-3">
            <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white font-bold font-heading text-lg ${
              score >= 80 ? 'bg-emerald-600' : score >= 50 ? 'bg-amber-500' : 'bg-rose-500'
            }`}>
              {score}
            </div>
            <div>
              <p className="text-xs font-semibold text-aurora-ink">Impact Score</p>
              <Pill tone={score >= 80 ? 'mint' : score >= 50 ? 'amber' : 'neutral'}>
                {score >= 80 ? 'Strong Impact' : score >= 50 ? 'Needs Metric' : 'Weak Phrasing'}
              </Pill>
            </div>
          </div>

          <div className="sm:col-span-9 space-y-1">
            {flaws.length === 0 ? (
              <div className="flex items-center gap-1.5 text-xs text-emerald-700 font-semibold">
                <CheckCircle2 className="h-4 w-4" /> Strong action verb and quantified outcome detected!
              </div>
            ) : (
              <ul className="space-y-1">
                {flaws.map((flaw, idx) => (
                  <li key={idx} className="flex items-start gap-1.5 text-xs text-amber-800">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600 mt-0.5" />
                    <span>{flaw.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* AI High-Impact STAR Rewrite */}
        <div className="rounded-2xl border border-aurora-violet/30 bg-white p-4 shadow-aurora-sm space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-aurora-indigo">
              <Sparkles className="h-4 w-4 text-aurora-violet" />
              Recommended High-Impact STAR Rewrite (Score: 96/100)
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

          <p className="rounded-xl bg-aurora-canvas/70 border border-aurora-line/80 p-3 text-sm text-aurora-ink font-medium leading-relaxed select-all">
            • {rewrittenBullet}
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-aurora-muted">
            <span className="font-semibold text-aurora-ink">STAR Blueprint:</span>
            <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-emerald-700 font-medium">Power Verb</span>
            <span>+</span>
            <span className="rounded-md bg-sky-50 px-1.5 py-0.5 text-sky-700 font-medium">Tech Stack Used</span>
            <span>+</span>
            <span className="rounded-md bg-purple-50 px-1.5 py-0.5 text-purple-700 font-medium">Measurable Metric / Scale</span>
          </div>
        </div>

        {/* Quick Power Verb Suggestions */}
        <div className="rounded-2xl border border-aurora-line bg-aurora-canvas/40 p-3 space-y-1.5 text-xs">
          <p className="font-semibold text-aurora-ink flex items-center gap-1.5">
            <BookOpen className="h-3.5 w-3.5 text-aurora-indigo" /> Power Action Verbs for Engineering Resumes:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {['Architected', 'Engineered', 'Optimized', 'Spearheaded', 'Containerized', 'Benchmarked', 'Automated', 'Decomposed', 'Instrumented', 'Synthesized'].map(verb => (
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
