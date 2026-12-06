import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import apiClient from '../../lib/axios';
import { useToast } from '../../components/composite/Toast';
import { RubricPicker } from '../../features/interview/components/RubricControls';
import { InterviewProgressPanel } from '../../features/interview/components/InterviewProgressPanel';
import { PerformanceReview } from '../../features/interview/components/PerformanceReview';
import { InterviewJourneyHistory } from '../../features/interview/components/InterviewJourneyHistory';
import { QuestionPractice } from '../../features/interview/components/QuestionPractice';
import type { EvaluationDimensions } from '../../features/interview/components/EvaluationProvenance';
import type { EvaluationQuality } from '../../features/interview/components/EvaluationDetails';
import { useCareerFocus } from '../../features/careers/careersApi';
import { CareerFocusLine } from '../../features/careers/components/CareerFocusLine';
import { Badge, Button, ButtonLink, Card, Notice, Page, PageHeader, TabPanel, Tabs, inputClass, labelClass } from '../../design/sb';

/** Which expected concepts an answer covered, when the evaluator reports it. */
export interface ConceptCoverage {
  covered: string[];
  missing: string[];
  total: number;
}

export interface QuestionItem {
  questionId: string;
  question: string;
  category: 'technical' | 'behavioral' | 'project' | 'resume' | 'career' | 'general';
  /** Who wrote the question: an AI provider, the built-in question bank, or a follow-up to the previous answer (D3). */
  source?: 'ai' | 'question_bank' | 'follow_up';
  /** Set on follow-up questions: the question they follow up. */
  followUpOf?: string;
  /** The fact on record the question is based on. */
  groundedIn?: string;
  difficulty: 'easy' | 'medium' | 'hard';
  /** Points a strong answer covers. Older bank questions sent them as `concepts`; see normaliseSession. */
  expectedConcepts: string[];
  conceptCoverage?: ConceptCoverage;
  candidateResponse?: string;
  evaluation?: {
    score: number;
    starFormatted: boolean;
    strengths: string[];
    improvements: string[];
    missingConcepts: string[];
    feedback: string;
    /** Which evaluator scored this answer. */
    source?: 'ai' | 'heuristic';
    dimensions?: EvaluationDimensions;
    evaluatedAt?: string;
    conceptCoverage?: ConceptCoverage;
  } & EvaluationQuality;
}

export interface InterviewSession {
  _id: string;
  targetCareerTitle: string;
  mode: 'technical' | 'behavioral' | 'project' | 'resume' | 'career' | 'mixed';
  status: 'active' | 'completed' | 'abandoned';
  startedAt: string;
  completedAt?: string;
  questionCount: number;
  currentQuestionIndex: number;
  overallScore?: number;
  /** Averages of the rubric dimensions over answered questions; null where never judged. */
  dimensionScores?: EvaluationDimensions;
  answeredCount?: number;
  questionSource?: 'ai' | 'question_bank';
  /** Role rubric the answers are weighted with (D5); absent on older sessions, which used General. */
  rubricId?: string;
  /** D3: follow-ups asked and answered, kept out of the overall score. */
  followUpSummary?: { asked: number; answered: number; recovered: number; averageScore: number | null } | null;
  /** 'ai', 'heuristic' or 'mixed'. */
  evaluationSource?: string;
  /** The job posting this session prepared for, when it was started from one. */
  opportunityContext?: { title?: string; company?: string };
  questions: QuestionItem[];
  strengths: string[];
  weaknesses: string[];
  preparationRecommendations: string[];
}

/** Accepts questions that still carry `concepts` instead of `expectedConcepts`. */
const normaliseSession = (s: InterviewSession): InterviewSession => ({
  ...s,
  questions: (s.questions ?? []).map((q) => {
    const legacy = (q as QuestionItem & { concepts?: string[] }).concepts;
    return { ...q, expectedConcepts: q.expectedConcepts ?? legacy ?? [] };
  }),
});

/**
 * Starting a session and scoring an answer may wait on the AI service (up to 15s and 12s on the
 * server before it falls back), so these requests get more time than the client default.
 */
const AI_BACKED_REQUEST_TIMEOUT_MS = 30000;

type Track = 'technical' | 'behavioral' | 'project';
const TRACKS: Array<{ id: Track; label: string; blurb: string }> = [
  { id: 'technical', label: 'Technical', blurb: 'Concepts and problem solving for the role.' },
  { id: 'behavioral', label: 'Behavioural', blurb: 'Situations from your experience: what happened, what you did and the result.' },
  { id: 'project', label: 'My projects', blurb: 'Questions about the projects on your resume and portfolio.' },
];

type View = 'practice' | 'review' | 'history';

/** Interview prep: one question at a time in three tracks, with the feedback on each answer. */
export const InterviewPrepAgentWorkspace: React.FC = () => {
  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { focus } = useCareerFocus();

  // A posting handed over from Jobs makes the round job-specific
  const handoff = (location.state as { opportunity?: { id?: string; externalId?: string; title?: string; company?: string; location?: string; description?: string } } | null)?.opportunity;
  const [opportunity, setOpportunity] = useState(
    handoff ? { id: handoff.id || handoff.externalId, title: handoff.title, company: handoff.company, location: handoff.location, description: handoff.description } : null
  );
  const [targetCompany, setTargetCompany] = useState(handoff?.company || '');
  const [track, setTrack] = useState<Track>('technical');
  const [view, setView] = useState<View>('practice');
  const [session, setSession] = useState<InterviewSession | null>(null);
  const [answer, setAnswer] = useState('');
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [rubricChoice, setRubricChoice] = useState('');
  const [adaptiveFollowUps, setAdaptiveFollowUps] = useState(false);
  const [inputMethod, setInputMethod] = useState<'typed' | 'dictated' | 'mixed'>('typed');

  const history = useQuery<InterviewSession[]>({
    queryKey: ['interviews', 'history'],
    queryFn: async () => ((await apiClient.get('/interviews/history')).data.data.history || []).map(normaliseSession),
  });

  const roleTitle = opportunity?.title || focus?.title || undefined;
  const activeHere = session && session.status === 'active' && session.mode === track ? session : null;

  const question = useMemo(() => {
    if (!activeHere?.questions?.length) return null;
    return activeHere.questions[Math.min(activeHere.currentQuestionIndex, activeHere.questions.length - 1)] ?? null;
  }, [activeHere]);

  useEffect(() => {
    setAnswer(question?.candidateResponse ?? '');
  }, [question]);

  const start = async () => {
    setIsStarting(true);
    try {
      const response = await apiClient.post(
        '/interviews',
        {
          targetCareerTitle: roleTitle,
          // Questions and gaps follow the focus career unless a job posting set the role
          targetCareerId: opportunity ? undefined : focus?.careerId,
          mode: track,
          questionCount: 5,
          rubricId: rubricChoice || undefined,
          adaptiveFollowUps,
          // Only a real posting or an employer the user typed makes this a job-specific session
          opportunityContext:
            targetCompany.trim() || opportunity?.description
              ? { title: roleTitle, company: targetCompany.trim() || undefined, description: opportunity?.description?.slice(0, 20000) }
              : undefined,
        },
        { timeout: AI_BACKED_REQUEST_TIMEOUT_MS }
      );
      const started = normaliseSession(response.data.data);
      setSession(started);
      setView('practice');
      history.refetch();
      addToast({
        type: 'success',
        message: started.questionSource === 'ai' ? 'Round started with AI-written questions.' : 'Round started. AI question writing is unavailable, so questions come from the built-in question bank.',
      });
    } catch (err) {
      addToast({ type: 'error', message: err instanceof Error ? err.message : (err as { message?: string })?.message || 'The round could not be started.' });
    } finally {
      setIsStarting(false);
    }
  };

  const evaluate = async () => {
    if (!activeHere || !question) return;
    if (!answer.trim()) return;
    setIsEvaluating(true);
    try {
      const response = await apiClient.post(
        `/interviews/${activeHere._id}/respond`,
        { questionIndex: activeHere.currentQuestionIndex, candidateResponse: answer, inputMethod },
        { timeout: AI_BACKED_REQUEST_TIMEOUT_MS }
      );
      const updated = normaliseSession(response.data.data);
      // The server moves its pointer to the next question; stay on this one so its feedback can be
      // read, and move on with "Next question"
      setSession({ ...updated, currentQuestionIndex: activeHere.currentQuestionIndex });
      const score = updated.questions[activeHere.currentQuestionIndex]?.evaluation?.score;
      addToast({ type: 'success', message: typeof score === 'number' ? `Answer scored ${score}/100.` : 'Answer saved.' });
    } catch (err) {
      addToast({ type: 'error', message: (err as { message?: string })?.message || 'The answer could not be scored.' });
    } finally {
      setIsEvaluating(false);
    }
  };

  const next = () => {
    if (!activeHere) return;
    const idx = activeHere.currentQuestionIndex + 1;
    if (idx < activeHere.questions.length) setSession({ ...activeHere, currentQuestionIndex: idx });
  };

  const finish = async () => {
    if (!activeHere) return;
    try {
      const completed = normaliseSession((await apiClient.post(`/interviews/${activeHere._id}/complete`)).data.data);
      setSession(completed);
      setView('review');
      history.refetch();
      queryClient.invalidateQueries({ queryKey: ['career-snapshot'] });
      queryClient.invalidateQueries({ queryKey: ['userProfile', 'record'] });
      addToast({ type: 'success', message: typeof completed.overallScore === 'number' ? `Round finished. Overall score ${completed.overallScore}/100.` : 'Round finished.' });
    } catch (err) {
      addToast({ type: 'error', message: (err as { message?: string })?.message || 'The round could not be finished.' });
    }
  };

  const header = (
    <PageHeader
      title="Interview prep"
      lead="Practise one question at a time. Each answer is scored against a rubric you can see; scores describe the answer, not your chance of being hired."
      actions={
        view === 'practice' ? (
          <Button onClick={() => setView('history')}>Past rounds{history.data?.length ? ` (${history.data.length})` : ''}</Button>
        ) : (
          <Button onClick={() => setView('practice')}>Back to practice</Button>
        )
      }
    >
      {!opportunity && <CareerFocusLine focus={focus} />}
    </PageHeader>
  );

  if (view === 'review' && session) {
    return (
      <Page>
        {header}
        <PerformanceReview
          session={session}
          opportunityContext={opportunity}
          onPracticeAgain={() => {
            setSession(null);
            setView('practice');
          }}
          onNavigateToRoadmap={() => navigate('/roadmap')}
          onNavigateToReadiness={() => navigate('/readiness')}
          onReturnToOpportunity={opportunity ? () => navigate('/job-agent', { state: { selectedOpportunityId: opportunity.id } }) : undefined}
        />
      </Page>
    );
  }

  if (view === 'history') {
    return (
      <Page>
        {header}
        <InterviewJourneyHistory
          history={history.data || []}
          onSelectSession={(s) => {
            setSession(s);
            setView('review');
          }}
          onClose={() => setView('practice')}
        />
        <InterviewProgressPanel />
      </Page>
    );
  }

  const current = TRACKS.find((t) => t.id === track)!;

  return (
    <Page testId="interview-page">
      {header}
      {opportunity && (
        <Notice
          title={`Preparing for ${opportunity.title ?? 'a saved job'}${opportunity.company ? ` at ${opportunity.company}` : ''}`}
          action={
            <Button size="sm" variant="ghost" onClick={() => setOpportunity(null)}>
              Practise for the role instead
            </Button>
          }
        >
          Questions draw on the posting you came from.
        </Notice>
      )}

      <Tabs label="Question type" idPrefix="interview-track" items={TRACKS.map((t) => ({ id: t.id, label: t.label }))} value={track} onChange={setTrack} />
      <TabPanel idPrefix="interview-track" active={track} className="space-y-4">
        {activeHere ? (
          <QuestionPractice
            session={activeHere}
            question={question}
            answer={answer}
            onAnswerChange={setAnswer}
            isEvaluating={isEvaluating}
            onEvaluate={evaluate}
            onNext={next}
            onFinish={finish}
            onInputMethodChange={setInputMethod}
          />
        ) : (
          <Card title={`${current.label} questions`} description={current.blurb} testId="interview-start">
            <div className="space-y-4">
              {session?.status === 'active' && session.mode !== track && (
                <Notice tone="warning" title="You have a round in progress on another tab.">
                  Starting here leaves it unfinished; it is kept in Past rounds.
                </Notice>
              )}
              <p className="text-sm text-sb-muted">
                Five questions for <span className="font-semibold text-sb-ink">{roleTitle ?? 'the role saved on your profile'}</span>, drawn from the role and your own evidence.
              </p>
              <div className="max-w-sm">
                <label htmlFor="interview-company" className={labelClass}>
                  Company (optional)
                </label>
                <input id="interview-company" value={targetCompany} onChange={(e) => setTargetCompany(e.target.value)} placeholder="e.g. a company you applied to" className={inputClass} />
              </div>
              <RubricPicker roleTitle={roleTitle ?? 'your target role'} value={rubricChoice} onChange={setRubricChoice} />
              <label className="flex items-start gap-2 text-sm text-sb-muted">
                <input type="checkbox" className="mt-1 accent-sb-accent" checked={adaptiveFollowUps} onChange={(e) => setAdaptiveFollowUps(e.target.checked)} />
                <span>
                  <span className="font-semibold text-sb-ink">Ask follow-up questions</span> when an answer misses an expected point (at most one per question, three per round).
                  Follow-ups are reported separately and do not change your overall score.
                </span>
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="primary" onClick={start} disabled={isStarting}>
                  {isStarting ? 'Preparing questions…' : `Start a ${current.label.toLowerCase()} round`}
                </Button>
                <ButtonLink to="/interview-agent/assessments" variant="ghost">
                  Technical assessment (code reading)
                </ButtonLink>
              </div>
              <p className="text-xs text-sb-muted">
                <Badge>How answers are scored</Badge> By an AI rubric when a language model is reachable, otherwise by the built-in rule-based rubric. Every answer says which one scored it.
              </p>
            </div>
          </Card>
        )}
      </TabPanel>
    </Page>
  );
};

export default InterviewPrepAgentWorkspace;
