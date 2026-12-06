import React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { messageOf } from '../../../lib/collections';
import { useAuthStore } from '../../../store/authStore';
import { Button, Dialog, SkeletonBlock } from '../../../design/sb';
import { RecordSummary } from '../../user/components/RecordCard';
import { useUserRecord } from '../../user/useUserData';
import { userApi } from '../../user/userApi';
import type { CareerMatchData } from '../aurora/types';
import { refreshAfterTargetChange } from '../careersApi';

/** Confirms a new target and lists what the student keeps, from GET /users/me/record. */
export const TargetDialog: React.FC<{ match: CareerMatchData; onClose: () => void; onDone: (title: string) => void }> = ({ match, onClose, onDone }) => {
  const queryClient = useQueryClient();
  const updateUser = useAuthStore((s) => s.updateUser);
  const record = useUserRecord();
  const title = match.careerId.title;
  const save = useMutation({
    mutationFn: () => userApi.setTarget(match.careerId._id, title),
    onSuccess: (user) => {
      updateUser({ targetCareerId: user?.targetCareerId ?? match.careerId._id, targetRole: user?.targetRole ?? title });
      refreshAfterTargetChange(queryClient);
      onDone(title);
    },
  });
  return (
    <Dialog
      title={`Make ${title} your target?`}
      onClose={onClose}
      testId="target-dialog"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Make this my target'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sb-muted">Your readiness, roadmap and next steps will be worked out for {title}. Nothing you have done is lost.</p>
        {record.isLoading ? (
          <SkeletonBlock label="Loading what you keep" lines={3} />
        ) : record.data ? (
          <div className="space-y-2">
            <p className="font-semibold text-sb-ink">You keep</p>
            <RecordSummary record={record.data} compact />
          </div>
        ) : (
          <p className="text-sb-muted">You keep your verified skills, finished tasks, achievements and interview history.</p>
        )}
        {save.isError && (
          <p role="alert" className="text-sb-danger">
            The target could not be saved: {messageOf(save.error, 'please try again.')}
          </p>
        )}
      </div>
    </Dialog>
  );
};
