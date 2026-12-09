import mongoose from 'mongoose';
import env from '../config/env.js';
import User, { type INotificationPreferences } from '../models/User.js';
import EmailDeliveryLog, { type EmailCategory, type EmailDeliveryStatus } from '../models/EmailDeliveryLog.js';
import logger from '../config/logger.js';
import { checkLiveCall, guardedFetch, redactSecrets } from '../config/costPolicy.js';

export const DEFAULT_NOTIFICATION_PREFERENCES: INotificationPreferences = {
  emailAlerts: true,
  careerDigest: true,
  roadmapReminders: true,
  aiTips: false,
};

export interface SendEventEmailInput {
  userId: string;
  category: EmailCategory;
  eventId: string;
  subject: string;
  htmlBody: string;
  textBody: string;
  /** Security-critical alerts bypass optional preference filtering. */
  securityCritical?: boolean;
  recipientOverride?: string;
}

export interface SendEmailResult {
  status: EmailDeliveryStatus;
  configured: boolean;
  providerMessageId?: string;
  error?: string;
}

const WEEKLY_DIGEST_MS = 7 * 24 * 60 * 60 * 1000;

function mapFriendlyProviderError(statusCode: number, rawMessage: string): string {
  if (statusCode === 401 || statusCode === 403) {
    return 'Email provider rejected the request. Please check sender verification or server API key.';
  }
  if (statusCode === 422) {
    return 'Sender or recipient address was rejected by the email provider (verify RESEND_FROM_EMAIL domain).';
  }
  if (statusCode === 429) {
    return 'Email provider rate limit reached. Please retry shortly.';
  }
  if (statusCode >= 500) {
    return 'Email provider is temporarily unavailable.';
  }
  return rawMessage || `Email provider returned HTTP ${statusCode}`;
}

class EmailNotificationService {
  private policyEnv(): Record<string, string | undefined> {
    return {
      ...process.env,
      RESEND_API_KEY: env.RESEND_API_KEY || process.env.RESEND_API_KEY,
    };
  }

  public isConfigured(): boolean {
    return checkLiveCall('resend', this.policyEnv()).allowed;
  }

  public getConfigurationStatus() {
    return {
      configured: this.isConfigured(),
      fromAddressConfigured: Boolean(env.RESEND_FROM_EMAIL && env.RESEND_FROM_EMAIL.trim().length > 0),
      provider: 'Resend',
      appUrl: env.APP_PUBLIC_URL || env.FRONTEND_URL,
    };
  }

  /** Queries Resend GET /emails/:id to update accepted -> delivered / bounced / delivery_delayed when available. */
  public async syncDeliveryStatus(providerMessageId: string): Promise<EmailDeliveryStatus | null> {
    if (!this.isConfigured() || !providerMessageId) return null;
    try {
      const res = await guardedFetch(
        'resend',
        `https://api.resend.com/emails/${encodeURIComponent(providerMessageId)}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${env.RESEND_API_KEY.trim()}`,
            Accept: 'application/json',
          },
        },
        this.policyEnv()
      );
      if (!res.ok) return null;
      const json = (await res.json()) as { last_event?: string };
      const ev = (json.last_event || '').toLowerCase();
      let mapped: EmailDeliveryStatus | null = null;
      if (ev === 'delivered') mapped = 'delivered';
      else if (ev === 'bounced' || ev === 'complained') mapped = 'bounced';
      else if (ev === 'delivery_delayed') mapped = 'delivery_delayed';
      if (mapped) {
        await EmailDeliveryLog.updateMany({ providerMessageId }, { $set: { status: mapped } });
      }
      return mapped;
    } catch {
      return null;
    }
  }

  public async getSettings(userId: string) {
    const user = await User.findById(userId).select('email notificationPreferences').lean();
    const uid = new mongoose.Types.ObjectId(userId);
    const pendingLogs = await EmailDeliveryLog.find({ userId: uid, status: 'accepted', providerMessageId: { $exists: true, $ne: '' } })
      .sort({ createdAt: -1 })
      .limit(3)
      .select('providerMessageId')
      .lean();
    if (this.isConfigured() && pendingLogs.length > 0) {
      await Promise.all(pendingLogs.map(l => (l.providerMessageId ? this.syncDeliveryStatus(l.providerMessageId) : null)));
    }
    const recentDeliveries = await EmailDeliveryLog.find({ userId: uid })
      .sort({ createdAt: -1 })
      .limit(10)
      .select('category subject status providerMessageId error createdAt')
      .lean();
    return {
      preferences: { ...DEFAULT_NOTIFICATION_PREFERENCES, ...(user?.notificationPreferences || {}) },
      email: user?.email || '',
      ...this.getConfigurationStatus(),
      recentDeliveries,
    };
  }

  public async updateSettings(userId: string, prefs: Partial<INotificationPreferences>) {
    const current = await User.findById(userId).select('notificationPreferences').lean();
    const merged: INotificationPreferences = {
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      ...(current?.notificationPreferences || {}),
      ...prefs,
    };
    await User.updateOne({ _id: userId }, { $set: { notificationPreferences: merged } });
    return merged;
  }

  public async sendForEvent(input: SendEventEmailInput): Promise<SendEmailResult> {
    if (!mongoose.Types.ObjectId.isValid(input.userId)) {
      return { status: 'failed', configured: this.isConfigured(), error: 'Invalid user ID' };
    }
    const uid = new mongoose.Types.ObjectId(input.userId);

    // Idempotency guard: prevent duplicate emails for the same eventId
    const existing = await EmailDeliveryLog.findOne({ userId: uid, eventId: input.eventId }).lean();
    if (existing) {
      return {
        status: existing.status,
        configured: this.isConfigured(),
        providerMessageId: existing.providerMessageId,
      };
    }

    const user = await User.findById(uid).select('email fullName notificationPreferences lastDigestSentAt').lean();
    if (!user?.email) {
      return { status: 'failed', configured: this.isConfigured(), error: 'User email not found' };
    }

    const recipient = (input.recipientOverride || user.email).trim();
    const prefs: INotificationPreferences = {
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      ...(user.notificationPreferences || {}),
    };

    if (input.category !== 'test' && !input.securityCritical && !prefs[input.category]) {
      await this.recordLog(uid, input.category, input.eventId, recipient, input.subject, 'skipped_preference');
      return { status: 'skipped_preference', configured: this.isConfigured() };
    }

    if (input.category === 'careerDigest' && user.lastDigestSentAt) {
      if (Date.now() - new Date(user.lastDigestSentAt).getTime() < WEEKLY_DIGEST_MS) {
        await this.recordLog(uid, input.category, input.eventId, recipient, input.subject, 'throttled');
        return { status: 'throttled', configured: this.isConfigured() };
      }
    }

    const decision = checkLiveCall('resend', this.policyEnv());
    if (!decision.allowed) {
      await this.recordLog(
        uid,
        input.category,
        input.eventId,
        recipient,
        input.subject,
        'skipped_unconfigured',
        undefined,
        decision.message
      );
      return {
        status: 'skipped_unconfigured',
        configured: false,
        error: decision.message,
      };
    }

    const maxAttempts = 3;
    let lastError = 'Email delivery failed';
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const response = await guardedFetch(
          'resend',
          'https://api.resend.com/emails',
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${env.RESEND_API_KEY.trim()}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: env.RESEND_FROM_EMAIL || 'SkillBridge <onboarding@resend.dev>',
              to: [recipient],
              subject: input.subject,
              html: input.htmlBody,
              text: input.textBody,
              headers: {
                'Idempotency-Key': input.eventId.slice(0, 128),
              },
            }),
          },
          this.policyEnv()
        );

        const bodyText = await response.text();
        let bodyJson: { id?: string; message?: string } = {};
        try {
          bodyJson = JSON.parse(bodyText);
        } catch {
          // non-JSON fallback
        }

        if (response.ok) {
          if (input.category === 'careerDigest') {
            await User.updateOne({ _id: uid }, { $set: { lastDigestSentAt: new Date() } });
          }
          await this.recordLog(uid, input.category, input.eventId, recipient, input.subject, 'accepted', bodyJson.id);
          return { status: 'accepted', configured: true, providerMessageId: bodyJson.id };
        }

        lastError = mapFriendlyProviderError(response.status, bodyJson.message || '');
        const isTransient = response.status === 429 || response.status >= 500;
        if (!isTransient || attempt === maxAttempts) {
          await this.recordLog(uid, input.category, input.eventId, recipient, input.subject, 'failed', undefined, lastError);
          return { status: 'failed', configured: true, error: lastError };
        }
        const retryAfterSec = Math.min(5, Math.max(1, Number(response.headers.get('retry-after')) || attempt));
        await new Promise(r => setTimeout(r, retryAfterSec * 1000));
      } catch (err) {
        lastError = redactSecrets(err instanceof Error ? err.message : String(err), this.policyEnv());
        if (attempt === maxAttempts) {
          logger.warn(`Resend email send failed for user ${input.userId} after ${maxAttempts} attempts: ${lastError}`);
          await this.recordLog(uid, input.category, input.eventId, recipient, input.subject, 'failed', undefined, 'Email provider is temporarily unreachable.');
          return { status: 'failed', configured: true, error: 'Email provider is temporarily unreachable.' };
        }
        await new Promise(r => setTimeout(r, 1000 * attempt));
      }
    }

    return { status: 'failed', configured: true, error: lastError };
  }

  public async sendTestEmail(userId: string): Promise<SendEmailResult> {
    const appUrl = env.APP_PUBLIC_URL || env.FRONTEND_URL;
    const eventId = `test:${userId}:${Date.now()}`;
    const result = await this.sendForEvent({
      userId,
      category: 'test',
      eventId,
      subject: 'SkillBridge Email Notifications — Test Verification',
      htmlBody: `<p>Your SkillBridge notification channel is connected and accepted by Resend.</p><p><a href="${appUrl}/settings">Manage notification preferences</a></p>`,
      textBody: `Your SkillBridge notification channel is connected and accepted by Resend. Manage preferences at ${appUrl}/settings`,
    });
    if (result.status === 'accepted' && result.providerMessageId) {
      const synced = await this.syncDeliveryStatus(result.providerMessageId);
      if (synced) {
        result.status = synced;
      }
    }
    return result;
  }

  private async recordLog(
    userId: mongoose.Types.ObjectId,
    category: EmailCategory,
    eventId: string,
    recipient: string,
    subject: string,
    status: EmailDeliveryStatus,
    providerMessageId?: string,
    error?: string
  ) {
    try {
      await EmailDeliveryLog.updateOne(
        { userId, eventId },
        {
          $setOnInsert: {
            category,
            recipient,
            subject,
            status,
            ...(providerMessageId ? { providerMessageId } : {}),
            ...(error ? { error } : {}),
          },
        },
        { upsert: true }
      );
    } catch (err) {
      logger.warn(`Failed to write EmailDeliveryLog: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

export default new EmailNotificationService();
