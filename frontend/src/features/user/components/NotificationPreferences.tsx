import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCircle2, Mail, Send } from 'lucide-react';
import apiClient from '../../../lib/axios';
import { Switch } from '../../../components/base/Switch';

export interface NotificationState {
  emailAlerts: boolean;
  careerDigest: boolean;
  roadmapReminders: boolean;
  aiTips: boolean;
}

interface DeliveryLogItem {
  _id: string;
  category: string;
  subject: string;
  status: string;
  providerMessageId?: string;
  error?: string;
  createdAt: string;
}

interface NotificationSettingsResponse {
  preferences: NotificationState;
  email: string;
  configured: boolean;
  fromAddressConfigured: boolean;
  provider: string;
  recentDeliveries: DeliveryLogItem[];
}

export const NotificationPreferences: React.FC = () => {
  const queryClient = useQueryClient();
  const [testResult, setTestResult] = useState<{ status: string; error?: string; providerMessageId?: string } | null>(null);

  const settingsQuery = useQuery<NotificationSettingsResponse>({
    queryKey: ['notification-settings'],
    queryFn: async () => (await apiClient.get('/users/me/notifications/settings')).data.data,
  });

  const updateMutation = useMutation({
    mutationFn: async (next: NotificationState) =>
      (await apiClient.put('/users/me/notifications/settings', next)).data.data.preferences as NotificationState,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notification-settings'] });
    },
  });

  const testMutation = useMutation({
    mutationFn: async () => (await apiClient.post('/users/me/notifications/test', {})).data.data,
    onSuccess: data => {
      setTestResult(data);
      queryClient.invalidateQueries({ queryKey: ['notification-settings'] });
    },
    onError: (err: unknown) => {
      setTestResult({
        status: 'failed',
        error: (err as { message?: string })?.message || 'Could not send test email.',
      });
    },
  });

  const prefs: NotificationState = settingsQuery.data?.preferences ?? {
    emailAlerts: true,
    careerDigest: true,
    roadmapReminders: true,
    aiTips: false,
  };

  const togglePref = (key: keyof NotificationState, val: boolean) => {
    const next = { ...prefs, [key]: val };
    updateMutation.mutate(next);
  };

  const configured = settingsQuery.data?.configured ?? false;

  return (
    <div
      className="bg-white border border-aurora-line rounded-[28px] p-5 sm:p-6 shadow-aurora-sm flex flex-col gap-4"
      data-testid="notification-preferences"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-aurora-violet/10 border border-aurora-violet/20 text-aurora-violet">
            <Bell className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-base font-bold text-aurora-ink">Recommendation &amp; Notification Rules</h4>
            <p className="text-xs text-aurora-muted">
              Real email delivery via Resend to {settingsQuery.data?.email || 'your account email'}.
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
            configured
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-amber-50 border-amber-200 text-amber-800'
          }`}
        >
          <Mail className="w-3.5 h-3.5" />
          {configured ? 'Resend Configured' : 'Resend Key Not Configured'}
        </span>
      </div>

      {!configured && (
        <p className="text-xs text-aurora-muted rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2">
          Email sending is currently inactive on the server (requires <code>RESEND_API_KEY</code> and explicit opt-in via <code>SKILLBRIDGE_ENABLE_RESEND=true</code>).
        </p>
      )}

      <div className="space-y-3 pt-1">
        <div className="flex items-center justify-between p-3 rounded-xl bg-aurora-canvas/50 border border-aurora-line">
          <div className="pr-3">
            <p className="text-sm font-semibold text-aurora-ink">Email System Alerts</p>
            <p className="text-xs text-aurora-muted">Account security alerts and resume parsing completion notifications</p>
          </div>
          <Switch
            checked={prefs.emailAlerts}
            onChange={(e) => togglePref('emailAlerts', e.target.checked)}
            aria-label="Security and system alerts"
          />
        </div>

        <div className="flex items-center justify-between p-3 rounded-xl bg-aurora-canvas/50 border border-aurora-line opacity-75">
          <div className="pr-3">
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-aurora-ink">Career Alignment Digest</p>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                Not yet supported
              </span>
            </div>
            <p className="text-xs text-aurora-muted">
              Scheduled weekly digest delivery is not yet implemented on the backend.
            </p>
          </div>
          <Switch
            checked={false}
            disabled
            onChange={() => undefined}
            aria-label="Career alignment digest (not yet supported)"
          />
        </div>

        <div className="flex items-center justify-between p-3 rounded-xl bg-aurora-canvas/50 border border-aurora-line">
          <div className="pr-3">
            <p className="text-sm font-semibold text-aurora-ink">Roadmap Progress Reminders</p>
            <p className="text-xs text-aurora-muted">Updates on pending learning milestones and curriculum tasks</p>
          </div>
          <Switch
            checked={prefs.roadmapReminders}
            onChange={(e) => togglePref('roadmapReminders', e.target.checked)}
            aria-label="Roadmap milestone reminders"
          />
        </div>

        <div className="flex items-center justify-between p-3 rounded-xl bg-aurora-canvas/50 border border-aurora-line opacity-75">
          <div className="pr-3">
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-aurora-ink">AI Advisory Insights</p>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                Not yet supported
              </span>
            </div>
            <p className="text-xs text-aurora-muted">
              Automated AI advisory emails are not yet implemented on the backend.
            </p>
          </div>
          <Switch
            checked={false}
            disabled
            onChange={() => undefined}
            aria-label="AI advisory insights (not yet supported)"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-aurora-line">
        <button
          type="button"
          disabled={testMutation.isPending}
          onClick={() => {
            setTestResult(null);
            testMutation.mutate();
          }}
          data-testid="send-test-email-btn"
          className="inline-flex items-center gap-2 rounded-xl border border-aurora-line bg-aurora-canvas px-4 py-2 text-xs font-semibold text-aurora-ink hover:border-aurora-violet/40 hover:text-aurora-violet disabled:opacity-50 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          {testMutation.isPending ? 'Sending test email...' : 'Send test email'}
        </button>

        {testResult && (
          <span
            data-testid="test-email-status"
            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
              testResult.status === 'delivered' || testResult.status === 'accepted'
                ? 'text-emerald-700'
                : 'text-amber-700'
            }`}
          >
            {testResult.status === 'delivered' ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" /> Delivered to inbox (ID: {testResult.providerMessageId})
              </>
            ) : testResult.status === 'accepted' ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" /> Accepted by Resend for delivery (ID: {testResult.providerMessageId})
              </>
            ) : (
              testResult.error || `Status: ${testResult.status}`
            )}
          </span>
        )}
      </div>

      {settingsQuery.data?.recentDeliveries && settingsQuery.data.recentDeliveries.length > 0 && (
        <div className="pt-2 border-t border-aurora-line space-y-1.5" data-testid="recent-email-deliveries">
          <p className="text-xs font-semibold text-aurora-muted">Recent notification attempts</p>
          <ul className="space-y-1">
            {settingsQuery.data.recentDeliveries.slice(0, 4).map(item => (
              <li key={item._id} className="flex flex-wrap items-center justify-between gap-2 text-xs text-aurora-muted">
                <span className="truncate max-w-xs text-aurora-ink font-medium">{item.subject}</span>
                <span className="rounded-full border border-aurora-line px-2 py-0.5 text-[11px] font-semibold">
                  {item.status}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
