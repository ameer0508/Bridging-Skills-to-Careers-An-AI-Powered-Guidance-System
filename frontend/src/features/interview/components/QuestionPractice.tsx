import React, { useEffect, useRef } from 'react';
import { Check, X } from 'lucide-react';
import type { InterviewSession, QuestionItem } from '../../../workspaces/InterviewPrepAgentWorkspace/InterviewPrepAgentWorkspace';
import { Badge, Button, Card, ProgressBar, cx } from '../../../design/sb';
import { DictationControl } from './DictationControl';
import { EvaluationDetails } from './EvaluationDetails';
import { SourceBadge, type EvaluationDimensions } from './EvaluationProvenance';
import { RecordingControl } from './RecordingControl';
import { ReadAloudButton } from './ReadAloudButton';

const DIMENSIONS: Array<{ key: keyof EvaluationDimensions; label: string }> = [
  { key: 'relevance', label: 'Relevance' },
  { key: 'completeness', label: 'Completeness' },
  { key: 'specificity', label: 'Specificity' },
  { key: 'structure', label: 'Structure' },
  { key: 'technicalAccuracy', label: 'Technical accuracy' },
];

const SOURCE_TEXT: Record<string, string> = {
  ai: 'written by AI',
  question_bank: 'from the question bank',
  follow_up: 'follow-up to your previous answer',
};

const List: React.FC<{ title: string; items: string[]; empty: string; testId: string }> = ({ title, items, empty, testId }) => (
  <div data-testid={testId}>
    <h4 className="text-sm font-semibold text-sb-ink">{title}</h4>
    {items.length === 0 ? (
      <p className="mt-1 text-sm text-sb-muted">{empty}</p>
    ) : (
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-sb-muted">
        {items.map((s, i) => (
          <li key={`${i}-${s}`}>{s}</li>
        ))}
      </ul>
    )}
  </div>
);

/** The feedback on one answer: score, rubric dimensions, what was good, what to add, and the concepts. */
export const AnswerFeedback: React.FC<{ question: QuestionItem }> = ({ question }) => {
  const e = question.evaluation;
  if (!e) return null;
  const dims = (e.dimensions ?? {}) as Record<string, number | null | undefined>;
  const hasDims = DIMENSIONS.some((d) => typeof dims[d.key] === 'number');
  const coverage = e.conceptCoverage ?? question.conceptCoverage;
  const strong = question.expectedConcepts?.length ? question.expectedConcepts : coverage ? [...coverage.covered, ...coverage.missing] : [];
  return (
    <section aria-labelledby={`feedback-${question.questionId}`} className="space-y-5 rounded-sb-lg border border-sb-line bg-white p-5 sm:p-6" data-testid="answer-feedback">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`feedback-${question.questionId}`} className="font-sb-heading text-lg font-semibold text-sb-ink">
          Feedback
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          <SourceBadge kind="scoring" source={e.source} />
          <span className="font-sb-heading text-xl font-semibold text-sb-ink" data-testid="answer-score">
            {e.notScored ? 'Not scored' : `${e.score}/100`}
          </span>
        </div>
      </div>
      {e.feedback && <p className="text-sm text-sb-ink">{e.feedback}</p>}

      <div>
        <h4 className="text-sm font-semibold text-sb-ink">Scores by dimension</h4>
        {hasDims ? (
          <dl className="mt-2 space-y-2.5" data-testid="evaluation-dimensions">
            {DIMENSIONS.map((d) => {
              const v = dims[d.key];
              return (
                <div key={d.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm">
                  <dt className="text-sb-muted">{d.label}</dt>
                  <dd className={cx('font-semibold', typeof v === 'number' ? 'text-sb-ink' : 'text-sb-muted')}>{typeof v === 'number' ? `${v}/100` : 'Not assessed'}</dd>
                  {typeof v === 'number' && (
                    <dd className="col-span-2">
                      <ProgressBar value={v} label={`${d.label} score`} />
                    </dd>
                  )}
                </div>
              );
            })}
          </dl>
        ) : (
          <p className="mt-1 text-sm text-sb-muted">No dimension scores were recorded for this answer.</p>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <List title="Good" items={e.strengths ?? []} empty="Nothing noted." testId="feedback-good" />
        <List title="Add next time" items={e.improvements ?? []} empty="Nothing major to add." testId="feedback-add" />
      </div>

      {strong.length > 0 && (
        <div data-testid="feedback-strong-answer">
          <h4 className="text-sm font-semibold text-sb-ink">Points a strong answer covers</h4>
          {coverage ? (
            <ul className="mt-2 grid gap-1.5 sm:grid-cols-2" data-testid="concept-checklist" data-covered={coverage.covered.length} data-total={coverage.total}>
              {strong.map((c) => {
                const covered = coverage.covered.some((x) => x.toLowerCase() === c.toLowerCase());
                return (
                  <li key={c} className="flex items-start gap-2 text-sm">
                    {covered ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-sb-success" aria-hidden="true" /> : <X className="mt-0.5 h-4 w-4 shrink-0 text-sb-warning" aria-hidden="true" />}
                    <span className={covered ? 'text-sb-ink' : 'text-sb-muted'}>
                      {c}
                      <span className="sr-only">{covered ? ': covered' : ': missing'}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-sb-muted">
              {strong.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          )}
          {coverage && (
            <p className="mt-2 text-xs text-sb-muted">
              Covered {coverage.covered.length} of {coverage.total}.
            </p>
          )}
        </div>
      )}

      <EvaluationDetails evaluation={e} tone="light" />
    </section>
  );
};

/** One question at a time: the question card with the answer box, then the feedback once scored. */
export const QuestionPractice: React.FC<{
  session: InterviewSession;
  question: QuestionItem | null;
  answer: string;
  onAnswerChange: (text: string) => void;
  isEvaluating: boolean;
  onEvaluate: () => void;
  onNext: () => void;
  onFinish: () => void;
  onInputMethodChange?: (method: 'typed' | 'dictated' | 'mixed') => void;
}> = ({ session, question, answer, onAnswerChange, isEvaluating, onEvaluate, onNext, onFinish, onInputMethodChange }) => {
  // Dictated text is appended to the current answer, read through a ref
  const answerRef = useRef(answer);
  useEffect(() => {
    answerRef.current = answer;
  }, [answer]);
  // Whether this answer was typed, dictated or both; reset for every question
  const methodRef = useRef({ typed: false, dictated: false });
  const questionKey = question?.questionId;
  useEffect(() => {
    methodRef.current = { typed: false, dictated: false };
    onInputMethodChange?.('typed');
  }, [questionKey, onInputMethodChange]);
  const noteMethod = (kind: 'typed' | 'dictated') => {
    methodRef.current[kind] = true;
    const { typed, dictated } = methodRef.current;
    onInputMethodChange?.(typed && dictated ? 'mixed' : dictated ? 'dictated' : 'typed');
  };

  if (!question) {
    return (
      <Card>
        <p className="text-sm text-sb-muted">This round has no question to show.</p>
      </Card>
    );
  }

  const index = session.currentQuestionIndex;
  const total = session.questions.length;
  const isLast = index >= total - 1;
  const answerId = `answer-${question.questionId}`;
  const words = answer.trim() ? answer.trim().split(/\s+/).length : 0;

  return (
    <div className="space-y-4">
      <section aria-labelledby={`q-${question.questionId}`} className="rounded-sb-lg border border-sb-line bg-white p-5 sm:p-6" data-testid="question-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium text-sb-muted">
            Question {index + 1} of {total}
            {session.targetCareerTitle ? ` · ${session.targetCareerTitle}` : ''}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <SourceBadge kind="questions" source={session.questionSource} />
            {question.difficulty && <Badge>{question.difficulty}</Badge>}
            {question.source === 'follow_up' && (
              <Badge tone="warning" testId="follow-up-badge">
                Follow-up · not part of the overall score
              </Badge>
            )}
          </div>
        </div>
        <h2 id={`q-${question.questionId}`} className="mt-3 font-sb-heading text-lg font-semibold leading-snug text-sb-ink">
          {question.question}
        </h2>
        {question.groundedIn && (
          <p className="mt-2 text-xs text-sb-muted" data-testid="question-grounding">
            Based on: {question.groundedIn}
            {question.source && SOURCE_TEXT[question.source] ? ` · ${SOURCE_TEXT[question.source]}` : ''}
          </p>
        )}

        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor={answerId} className="text-sm font-semibold text-sb-ink">
              Your answer
            </label>
            <span className="text-xs text-sb-muted">{words} words</span>
          </div>
          <textarea
            id={answerId}
            value={answer}
            onChange={(e) => {
              onAnswerChange(e.target.value);
              noteMethod('typed');
            }}
            disabled={isEvaluating}
            rows={7}
            placeholder={question.category === 'behavioral' ? 'Situation, task, what you did, and the result.' : 'Explain your reasoning and name the tools or trade-offs involved.'}
            className="w-full resize-y rounded-[10px] border border-sb-line-strong bg-white p-3 text-sm leading-relaxed text-sb-ink placeholder:text-sb-muted/80 focus:border-sb-accent focus:outline-none focus:ring-2 focus:ring-sb-accent/30"
          />
          <DictationControl
            onTranscript={(text) => {
              const current = answerRef.current;
              onAnswerChange(current ? `${current} ${text}` : text);
              noteMethod('dictated');
            }}
            disabled={isEvaluating}
          />
          <div className="flex flex-wrap items-start gap-3">
            <ReadAloudButton text={question.question} />
            <RecordingControl sessionId={session._id} questionIndex={index} questionId={question.questionId} disabled={isEvaluating} />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-sb-line pt-4">
          <Button variant="ghost" onClick={onFinish}>
            Finish round
          </Button>
          <div className="flex flex-wrap gap-2">
            {question.evaluation && (
              <Button onClick={isLast ? onFinish : onNext}>{isLast ? 'Finish and see the report' : 'Next question'}</Button>
            )}
            <Button variant="primary" onClick={onEvaluate} disabled={isEvaluating || !answer.trim()}>
              {isEvaluating ? 'Scoring your answer…' : question.evaluation ? 'Score the updated answer' : 'Submit answer for evaluation'}
            </Button>
          </div>
        </div>
      </section>

      <AnswerFeedback question={question} />
    </div>
  );
};
