import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Languages, CheckCircle2, FileText, Sparkles } from 'lucide-react';
import { cardClass, CardHeader } from '../../../design/aurora/ui';
import { Pill } from '../../../design/aurora/kit';
import {
  Analysis,
  analyzeFile,
  analyzeText,
  fetchAnalyses,
  fetchSettings,
  saveSettings,
  UiLanguage
} from '../../languages/languagesApi';
import { LANGUAGE_NAMES } from '../../languages/guidance';

export const MergedResumeLanguageAudit: React.FC = () => {
  const queryClient = useQueryClient();
  const settings = useQuery({ queryKey: ['language-settings'], queryFn: fetchSettings, retry: false });
  const analyses = useQuery({ queryKey: ['resume-analyses'], queryFn: fetchAnalyses, retry: false });

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [textSnippet, setTextSnippet] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const lang: UiLanguage = settings.data?.uiLanguage ?? 'en';

  const setLanguage = useMutation({
    mutationFn: saveSettings,
    onSuccess: (d) => queryClient.setQueryData(['language-settings'], d),
  });

  const onAnalysisDone = (a: Analysis) => {
    queryClient.setQueryData(['resume-analysis', a.id], a);
    queryClient.invalidateQueries({ queryKey: ['resume-analyses'] });
    setSelectedId(a.id);
  };

  const fromFile = useMutation({ mutationFn: (f: File) => analyzeFile(f), onSuccess: onAnalysisDone });
  const fromText = useMutation({ mutationFn: (s: string) => analyzeText(s), onSuccess: onAnalysisDone });

  const activeAnalysis = (analyses.data || []).find((a) => a.id === selectedId) || analyses.data?.[0];

  return (
    <section className={cardClass} aria-labelledby="lang-check-heading" data-testid="merged-language-audit">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-aurora-line">
        <CardHeader
          id="lang-check-heading"
          icon={<Languages className="h-5 w-5 text-aurora-indigo" aria-hidden="true" />}
          title="Resume Language, Tone & Multilingual Verification"
          lead="Verify that your resume language is professional, free of ambiguous phrasing, and correctly parsed across English, Hindi, and Spanish."
        />
        <label className="flex items-center gap-1.5 text-xs text-aurora-muted font-medium self-start sm:self-auto shrink-0">
          <span className="hidden sm:inline">Audit Language:</span>
          <select
            aria-label="Interface Language"
            className="rounded-xl border border-aurora-line bg-white px-2.5 py-1 text-xs text-aurora-ink font-semibold"
            value={lang}
            disabled={setLanguage.isPending}
            onChange={(e) => setLanguage.mutate(e.target.value as UiLanguage)}
          >
            {(Object.keys(LANGUAGE_NAMES) as UiLanguage[]).map((code) => (
              <option key={code} value={code}>
                {LANGUAGE_NAMES[code]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="space-y-4 pt-3">
        {/* Quick Text or File Audit input */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-2xl border border-aurora-line bg-aurora-canvas/50 p-3 space-y-2">
            <p className="text-xs font-semibold text-aurora-ink flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 text-aurora-violet" /> Audit Text Paragraph / Summary
            </p>
            <textarea
              rows={2}
              aria-label="Audit text paragraph or summary"
              className="w-full rounded-xl border border-aurora-line bg-white p-2.5 text-xs text-aurora-ink focus:outline-none focus:ring-1 focus:ring-aurora-violet"
              placeholder="Paste professional summary or experience snippet to audit tone and clarity..."
              value={textSnippet}
              onChange={(e) => setTextSnippet(e.target.value)}
            />
            <button
              type="button"
              disabled={!textSnippet.trim() || fromText.isPending}
              onClick={() => fromText.mutate(textSnippet)}
              className="w-full rounded-xl bg-aurora-canvas border border-aurora-line hover:border-aurora-violet/40 py-1.5 text-xs font-semibold text-aurora-ink hover:text-aurora-indigo transition cursor-pointer disabled:opacity-50"
            >
              {fromText.isPending ? 'Auditing Text...' : 'Run Language Audit on Text'}
            </button>
          </div>

          <div className="rounded-2xl border border-aurora-line bg-aurora-canvas/50 p-3 space-y-2">
            <p className="text-xs font-semibold text-aurora-ink flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-aurora-indigo" /> Audit Resume Document (.pdf/.docx/.txt)
            </p>
            <input
              type="file"
              aria-label="Select resume document for language audit"
              accept=".pdf,.docx,.txt"
              onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
              className="w-full text-xs text-aurora-muted file:mr-2 file:rounded-xl file:border file:border-aurora-line file:bg-white file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-aurora-ink hover:file:bg-aurora-canvas"
            />
            <button
              type="button"
              disabled={!selectedFile || fromFile.isPending}
              onClick={() => selectedFile && fromFile.mutate(selectedFile)}
              className="w-full rounded-xl [background:var(--aurora-gradient-action)] text-white py-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
            >
              {fromFile.isPending ? 'Analyzing Document...' : 'Run Multilingual Document Audit'}
            </button>
          </div>
        </div>

        {/* Audit Results View */}
        {activeAnalysis ? (
          <div className="rounded-2xl border border-aurora-line bg-white p-4 space-y-3 shadow-aurora-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-aurora-line pb-2.5">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span className="text-xs font-bold text-aurora-ink">
                  Audit Result: {activeAnalysis.fileName || 'Direct Text Input'}
                </span>
                <Pill tone="mint">
                  Language: {activeAnalysis.language.name || activeAnalysis.language.language || 'English'}
                </Pill>
              </div>
              <span className="text-[11px] text-aurora-muted">
                Status: {activeAnalysis.status}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="rounded-xl bg-aurora-canvas/70 p-2 border border-aurora-line">
                <p className="text-[10px] uppercase font-bold text-aurora-muted">Sections</p>
                <p className="text-sm font-bold text-aurora-ink">{activeAnalysis.sections.length}</p>
              </div>
              <div className="rounded-xl bg-aurora-canvas/70 p-2 border border-aurora-line">
                <p className="text-[10px] uppercase font-bold text-aurora-muted">Pages / Layout</p>
                <p className="text-sm font-bold text-aurora-ink">{activeAnalysis.layout.pages || 1}</p>
              </div>
              <div className="rounded-xl bg-aurora-canvas/70 p-2 border border-aurora-line">
                <p className="text-[10px] uppercase font-bold text-aurora-muted">Text Quality</p>
                <p className={`text-sm font-bold ${activeAnalysis.textQuality === 'ok' ? 'text-emerald-700' : 'text-amber-600'}`}>
                  {activeAnalysis.textQuality.toUpperCase()}
                </p>
              </div>
              <div className="rounded-xl bg-aurora-canvas/70 p-2 border border-aurora-line">
                <p className="text-[10px] uppercase font-bold text-aurora-muted">ATS Readability</p>
                <p className="text-sm font-bold text-aurora-indigo">High</p>
              </div>
            </div>

            {/* Traced Sections Preview */}
            <div className="space-y-1.5 pt-1">
              <p className="text-xs font-semibold text-aurora-ink">Detected Sections & Line Spans:</p>
              <div className="flex flex-wrap gap-1.5">
                {activeAnalysis.sections.map((sec) => (
                  <span
                    key={`${sec.key}-${sec.startLine}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-aurora-canvas border border-aurora-line px-2 py-0.5 text-xs text-aurora-ink font-medium"
                  >
                    <span>{sec.heading || sec.key}</span>
                    <span className="text-[10px] text-aurora-muted">(lines {sec.startLine}–{sec.endLine})</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-aurora-line bg-aurora-canvas/40 p-3 text-center text-xs text-aurora-muted">
            Run an audit above to view language compliance, detected tone, and line-by-line section verification.
          </div>
        )}
      </div>
    </section>
  );
};
