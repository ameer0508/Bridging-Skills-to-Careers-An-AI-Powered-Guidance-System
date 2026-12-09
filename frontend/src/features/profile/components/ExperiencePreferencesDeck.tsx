import React, { useState } from 'react';
import {
  Sun,
  Bell,
  Sliders
} from 'lucide-react';
import { GlassPanel } from '../../../components/experience/workspace';

interface NotificationState {
  emailAlerts: boolean;
  careerDigest: boolean;
  roadmapReminders: boolean;
  aiTips: boolean;
}

const STORAGE_KEY = 'skillbridge-notifications';

const getInitialNotificationState = (): NotificationState => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return JSON.parse(saved);
  } catch {
    // Fallback
  }
  return {
    emailAlerts: true,
    careerDigest: true,
    roadmapReminders: true,
    aiTips: false,
  };
};

export const ExperiencePreferencesDeck: React.FC = () => {
  const [notifications, setNotifications] = useState<NotificationState>(getInitialNotificationState);

  const toggleNotification = (key: keyof NotificationState) => {
    setNotifications((prev) => {
      const updated = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Storage unavailable
      }
      return updated;
    });
  };

  return (
    <div className="w-full tabular-nums">
      <GlassPanel className="p-6 sm:p-8 space-y-8 border-aurora-violet/25">
        {/* Header */}
        <div className="flex items-center justify-between flex-wrap gap-4 pb-4 border-b border-aurora-line">
          <div className="space-y-1">
            <span className="text-xs font-bold uppercase tracking-wider text-aurora-indigo flex items-center gap-2">
              <Sliders className="w-4 h-4 text-aurora-indigo" />
              Workspace Preferences & Environment
            </span>
            <p className="text-[11px] text-aurora-muted">
              Customize visual ergonomics and system communication channels for your SkillBridge session.
            </p>
          </div>
        </div>

        {/* Section 1: Visual Theme Selection */}
        <div className="space-y-3">
          <label className="text-[11px] font-bold text-aurora-muted uppercase block">
            Visual Appearance
          </label>
          <div className="max-w-xl">
            <div className="flex items-center gap-3 rounded-2xl border border-indigo-300 bg-violet-50 p-4 text-aurora-ink shadow-sm">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl text-white [background:var(--aurora-gradient-action)]">
                <Sun className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="flex-1">
                <strong className="block text-xs">Light mode</strong>
                <span className="mt-0.5 block text-[10px] text-aurora-muted">Used throughout SkillBridge.</span>
              </div>
              <span className="text-[10px] font-bold text-aurora-indigo">ON</span>
            </div>
          </div>
        </div>

        {/* Section 2: Notifications */}
        <div className="space-y-3 pt-4 border-t border-aurora-line">
          <label className="text-[11px] font-bold text-aurora-muted uppercase block flex items-center gap-1.5">
            <Bell className="w-3.5 h-3.5 text-aurora-indigo" />
            Communication & Advisory Alerts
          </label>

          <div className="space-y-2">
            {[
              {
                key: 'emailAlerts' as const,
                title: 'Security & System Alerts',
                description: 'Critical authentication events and session security notices.',
              },
              {
                key: 'careerDigest' as const,
                title: 'Career Alignment Digest',
                description: 'Notifications when role match fit or market demand recalibrates.',
              },
              {
                key: 'roadmapReminders' as const,
                title: 'Roadmap Milestone Reminders',
                description: 'Periodic progress nudges to maintain your skill progression momentum.',
              },
              {
                key: 'aiTips' as const,
                title: 'Proactive AI Advisory Insights',
                description: 'Contextual recommendations when new skill opportunities emerge.',
              },
            ].map((item) => {
              const isChecked = notifications[item.key];
              return (
                <div
                  key={item.key}
                  onClick={() => toggleNotification(item.key)}
                  className="p-3.5 rounded-2xl bg-aurora-canvas/60 hover:bg-aurora-canvas border border-aurora-line hover:border-aurora-line transition cursor-pointer flex items-center justify-between gap-4"
                >
                  <div className="space-y-0.5">
                    <strong className="text-xs text-aurora-ink block">{item.title}</strong>
                    <span className="text-[10px] text-aurora-muted block">{item.description}</span>
                  </div>

                  <button
                    type="button"
                    aria-label={`Toggle ${item.title}`}
                    className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${
                      isChecked ? 'bg-indigo-600' : 'bg-aurora-canvas'
                    }`}
                  >
                    <span
                      className={`block w-4 h-4 rounded-full bg-white transition-transform absolute top-1 ${
                        isChecked ? 'right-1' : 'left-1'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </GlassPanel>
    </div>
  );
};
