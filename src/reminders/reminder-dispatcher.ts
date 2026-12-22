import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { PushSender } from '../push/push-sender.js';
import { nextOccurrence } from './next-occurrence.js';
import { REMINDER_PLAN, type ReminderPlan } from './reminder-plan.js';
import { REMINDER_TITLE } from './reminder-text.js';

const CHECK_EVERY_MS = 10_000;
const PARALLEL = 20;
/** After downtime, reminders older than this are skipped, not sent late. */
const TOO_LATE_MS = 10 * 60_000;

/**
 * Sends reminders when they are due. Several servers can run at once: each
 * reminder is claimed in the database before it is sent.
 */
@Injectable()
export class ReminderDispatcher
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(ReminderDispatcher.name);
  private timer?: NodeJS.Timeout;
  private current?: Promise<void>;

  constructor(
    @InjectModel(REMINDER_PLAN) private readonly plans: Model<ReminderPlan>,
    private readonly push: PushSender,
  ) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => {
      this.current ??= this.run(new Date())
        .catch((error: Error) => this.logger.error(error.message))
        .finally(() => (this.current = undefined));
    }, CHECK_EVERY_MS);
  }

  async onApplicationShutdown(): Promise<void> {
    clearInterval(this.timer);
    await this.current;
  }

  /** Sends everything that is due at `now`. */
  async run(now: Date): Promise<void> {
    const worker = async () => {
      let plan: ReminderPlan | null;
      while ((plan = await this.claim(now))) await this.deliver(plan, now);
    };
    await Promise.all(Array.from({ length: PARALLEL }, worker));
  }

  /** Takes one due plan and moves it to its next reminder. */
  private async claim(now: Date): Promise<ReminderPlan | null> {
    for (;;) {
      const plan = await this.plans.findOne({ nextAt: { $lte: now } }).lean();
      if (!plan) return null;
      const { _id, nextAt, updatedAt } = plan;
      // Matches only if nobody claimed or changed the plan in the meantime.
      const unchanged = { _id, nextAt, updatedAt };
      const next = nextOccurrence(plan.reminders, plan.timeZone, now);
      const claimed = next
        ? await this.plans.findOneAndUpdate(unchanged, {
            nextAt: next.at,
            nextTime: next.time,
          })
        : await this.plans.findOneAndDelete(unchanged);
      if (claimed) return plan;
    }
  }

  private async deliver(plan: ReminderPlan, now: Date): Promise<void> {
    if (now.getTime() - plan.nextAt.getTime() > TOO_LATE_MS) return;
    const { _id, subscription, language } = plan;
    const result = await this.push.send(subscription, {
      title: REMINDER_TITLE[language],
      lang: language,
      time: plan.nextTime,
    });
    if (result === 'gone') {
      // The device may have sent a new address while this one was tried.
      await this.plans.deleteOne({
        _id,
        'subscription.endpoint': subscription.endpoint,
      });
    }
  }
}
