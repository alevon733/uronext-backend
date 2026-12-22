import { Injectable, type OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { nextOccurrence } from './next-occurrence.js';
import { REMINDER_PLAN, type ReminderPlan } from './reminder-plan.js';
import type { ReminderRequest } from './reminder-request.js';

const DUPLICATE_KEY = 11000;

@Injectable()
export class RemindersService implements OnModuleInit {
  constructor(
    @InjectModel(REMINDER_PLAN) private readonly plans: Model<ReminderPlan>,
  ) {}

  /** Without its unique index, one device could be stored, and reminded, twice. */
  async onModuleInit(): Promise<void> {
    await this.plans.init();
  }

  async save(id: string, request: ReminderRequest): Promise<void> {
    const now = new Date();
    const next = nextOccurrence(request.reminders, request.timeZone, now);
    if (!next) return this.remove(id);
    const plan = {
      ...request,
      nextAt: next.at,
      nextTime: next.time,
      updatedAt: now,
    };
    const { endpoint } = request.subscription;
    for (let attemptsLeft = 10; ; attemptsLeft--) {
      // A reinstalled app has a new id but can keep its push address.
      await this.plans.deleteMany({
        'subscription.endpoint': endpoint,
        _id: { $ne: id },
      });
      try {
        await this.plans.replaceOne({ _id: id }, plan, { upsert: true });
        return;
      } catch (error) {
        // The same device saved under another id just now: clear that one too.
        const duplicate = (error as { code?: number }).code === DUPLICATE_KEY;
        if (!duplicate || attemptsLeft === 0) throw error;
      }
    }
  }

  async remove(id: string): Promise<void> {
    await this.plans.deleteOne({ _id: id });
  }
}
