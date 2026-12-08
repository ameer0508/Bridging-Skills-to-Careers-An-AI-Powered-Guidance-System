import mongoose, { Schema, Document, Model, Types } from 'mongoose';

export type EmailCategory = 'emailAlerts' | 'careerDigest' | 'roadmapReminders' | 'aiTips' | 'test';
export type EmailDeliveryStatus =
  | 'accepted'
  | 'delivered'
  | 'bounced'
  | 'delivery_delayed'
  | 'failed'
  | 'skipped_unconfigured'
  | 'skipped_preference'
  | 'throttled';

export interface IEmailDeliveryLog extends Document<Types.ObjectId> {
  userId: Types.ObjectId;
  category: EmailCategory;
  eventId: string;
  recipient: string;
  subject: string;
  status: EmailDeliveryStatus;
  providerMessageId?: string;
  error?: string;
  createdAt: Date;
}

const EmailDeliveryLogSchema = new Schema<IEmailDeliveryLog>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    category: {
      type: String,
      enum: ['emailAlerts', 'careerDigest', 'roadmapReminders', 'aiTips', 'test'],
      required: true,
    },
    eventId: { type: String, required: true },
    recipient: { type: String, required: true },
    subject: { type: String, required: true },
    status: {
      type: String,
      enum: ['accepted', 'delivered', 'bounced', 'delivery_delayed', 'failed', 'skipped_unconfigured', 'skipped_preference', 'throttled'],
      required: true,
    },
    providerMessageId: { type: String },
    error: { type: String },
  },
  { timestamps: true }
);

EmailDeliveryLogSchema.index({ userId: 1, eventId: 1 }, { unique: true });

export const EmailDeliveryLog: Model<IEmailDeliveryLog> =
  (mongoose.models.EmailDeliveryLog as Model<IEmailDeliveryLog>) ||
  mongoose.model<IEmailDeliveryLog>('EmailDeliveryLog', EmailDeliveryLogSchema);

export default EmailDeliveryLog;
