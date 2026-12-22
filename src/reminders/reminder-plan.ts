import { Schema } from 'mongoose';
import type { Language } from '../languages.js';
import type { Subscription } from '../push/push-sender.js';
import type { Reminder } from './next-occurrence.js';

export const REMINDER_PLAN = 'ReminderPlan';

/**
 * Everything the server knows about a device. Never add anything about the
 * patient, their diary, or what a reminder is for.
 */
export interface ReminderPlan {
  /** Random id made by the device; whoever knows it can change the plan. */
  _id: string;
  subscription: Subscription;
  language: Language;
  timeZone: string;
  reminders: Reminder[];
  /** When the next reminder is due, and its local time. */
  nextAt: Date;
  nextTime: string;
  updatedAt: Date;
}

export const reminderPlanSchema = new Schema<ReminderPlan>(
  {
    _id: { type: String, required: true },
    subscription: {
      _id: false,
      endpoint: { type: String, required: true },
      keys: {
        _id: false,
        p256dh: { type: String, required: true },
        auth: { type: String, required: true },
      },
    },
    language: { type: String, required: true },
    timeZone: { type: String, required: true },
    reminders: [
      {
        _id: false,
        time: { type: String, required: true },
        from: String,
        until: String,
      },
    ],
    nextAt: { type: Date, required: true, index: true },
    nextTime: { type: String, required: true },
    updatedAt: { type: Date, required: true },
  },
  { versionKey: false },
);
reminderPlanSchema.index({ 'subscription.endpoint': 1 }, { unique: true });
