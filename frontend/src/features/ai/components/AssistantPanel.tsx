import React, { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RotateCw, Send } from 'lucide-react';
import { messageOf } from '../../../lib/collections';
import { Button, Sheet, SkeletonBlock, cx, inputClass } from '../../../design/sb';
import { CONVERSATIONS_KEY, assistantApi, conversationKey, isFallbackReply, type ChatMessage } from '../assistantApi';
import { AIPendingIndicator } from './AIPendingIndicator';

const SUGGESTIONS = ['What should I learn next?', 'How ready am I for my target career?', 'Which careers fit my skills best?'];

const Message: React.FC<{ message: ChatMessage; onRetry?: () => void; isRetrying: boolean }> = ({ message, onRetry, isRetrying }) => {
  const isUser = message.role === 'user';
  const isFallback = isFallbackReply(message);
  return (
    <li
      className={cx('max-w-[88%] space-y-2 rounded-sb border px-3.5 py-2.5', isUser ? 'ml-auto border-violet-200 bg-sb-accent-soft' : 'mr-auto border-sb-line bg-white')}
      data-testid="chat-message"
      data-role={message.role}
      data-source={isUser ? 'user' : isFallback ? 'fallback' : message.source || 'ai'}
    >
      {isFallback && <p className="text-xs font-semibold text-sb-warning">AI is off: this answer comes from your data, not an AI model</p>}
      <p className="whitespace-pre-wrap text-sm leading-relaxed text-sb-ink">{message.content}</p>
      {!isUser && !isFallback && (message.aiProvider || message.aiModel) && (
        <p className="text-xs text-sb-muted" data-testid="chat-reply-source">
          Written by {[message.aiProvider, message.aiModel].filter(Boolean).join(' / ')}
        </p>
      )}
      {!isUser && message.contextTrimmed && message.contextTrimmed.droppedMessages > 0 && (
        <p className="text-xs text-sb-muted" data-testid="chat-context-trimmed">
          Based on your profile and the latest {message.contextTrimmed.keptMessages} messages; {message.contextTrimmed.droppedMessages} earlier ones were left out to fit the model.
        </p>
      )}
      {isFallback && onRetry && (
        <Button size="sm" onClick={onRetry} disabled={isRetrying}>
          <RotateCw className={cx('h-3.5 w-3.5', isRetrying && 'animate-spin motion-reduce:animate-none')} aria-hidden="true" />
          {isRetrying ? 'Asking again…' : 'Retry'}
        </Button>
      )}
    </li>
  );
};

/** The assistant chat in a side sheet: the latest conversation, suggested questions and a message box. */
export const AssistantPanel: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const queryClient = useQueryClient();
  // undefined: the latest conversation; null: a new one, created with the first message
  const [chosenId, setChosenId] = useState<string | null | undefined>(undefined);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const conversations = useQuery({ queryKey: CONVERSATIONS_KEY, queryFn: assistantApi.list });
  const activeId = chosenId === undefined ? conversations.data?.[0]?._id ?? null : chosenId;
  const messages = useQuery({ queryKey: conversationKey(activeId), queryFn: () => assistantApi.messages(activeId as string), enabled: Boolean(activeId) });
  const list = activeId ? messages.data ?? [] : [];

  const refresh = (id: string | null) =>
    Promise.all([queryClient.invalidateQueries({ queryKey: CONVERSATIONS_KEY }), id ? queryClient.invalidateQueries({ queryKey: conversationKey(id) }) : null]);
  const send = useMutation({
    mutationFn: async (content: string) => {
      const id = activeId ?? (await assistantApi.create())._id;
      setChosenId(id);
      await assistantApi.send(id, content);
      return id;
    },
    onMutate: (content) => {
      setSending(content);
      setDraft('');
    },
    onError: (_error, content) => setDraft(content),
    // The question stays on screen until the stored conversation, with its reply, has loaded
    onSettled: async (id) => {
      await refresh(id ?? activeId);
      setSending(null);
    },
  });
  const retry = useMutation({ mutationFn: assistantApi.retry, onSettled: (_reply, _error, id) => refresh(id) });

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [list.length, sending, retry.isPending]);

  const ask = (text: string) => {
    const content = text.trim();
    if (content && !send.isPending) send.mutate(content);
  };
  const last = list[list.length - 1];
  const busy = send.isPending || retry.isPending;
  // The question being sent, until the server's stored copy of it has loaded
  const unsent = sending && !(last?.role === 'user' && last.content === sending) ? sending : null;

  return (
    <Sheet
      title="Assistant"
      description="Answers questions about your skills, careers, roadmap and next steps, using your SkillBridge data."
      onClose={onClose}
      testId="assistant-panel"
      footer={
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            ask(draft);
          }}
        >
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                ask(draft);
              }
            }}
            rows={2}
            aria-label="Message the assistant"
            placeholder="Ask about your skills, careers or next steps"
            className={cx(inputClass, 'h-auto min-h-[44px] resize-none py-2 text-sm')}
          />
          <Button type="submit" variant="primary" disabled={!draft.trim() || busy} aria-label="Send">
            <Send className="h-4 w-4" aria-hidden="true" />
          </Button>
        </form>
      }
    >
      <div className="space-y-4">
        {activeId && list.length > 0 && (
          <Button size="sm" variant="ghost" onClick={() => setChosenId(null)} disabled={busy}>
            New conversation
          </Button>
        )}
        {conversations.isLoading || (activeId && messages.isLoading) ? (
          <SkeletonBlock label="Loading the conversation" lines={3} />
        ) : (
          list.length === 0 &&
          !sending && (
            <div className="space-y-2">
              <p className="text-sm text-sb-muted">Try one of these:</p>
              <ul className="flex flex-col items-start gap-2">
                {SUGGESTIONS.map((q) => (
                  <li key={q}>
                    <Button size="sm" onClick={() => ask(q)}>
                      {q}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )
        )}
        <ol className="flex flex-col gap-3" aria-label="Conversation">
          {list
            .filter((m) => m.role !== 'system')
            .map((m) => (
              <Message
                key={m._id}
                message={m}
                isRetrying={retry.isPending}
                onRetry={m === last && activeId ? () => retry.mutate(activeId) : undefined}
              />
            ))}
          {unsent && <Message message={{ _id: 'sending', role: 'user', content: unsent }} isRetrying={false} />}
        </ol>
        {busy && <AIPendingIndicator />}
        {(send.isError || retry.isError) && (
          <p role="alert" className="text-sm text-sb-danger">
            {messageOf(send.error ?? retry.error, 'The assistant could not be reached. Please try again.')}
          </p>
        )}
        <div ref={endRef} />
      </div>
    </Sheet>
  );
};
