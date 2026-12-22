import { Logger } from '@nestjs/common';
import type { Agent } from 'node:https';
import { setTimeout as delay } from 'node:timers/promises';
import { sendNotification, WebPushError } from 'web-push';
import type { Language } from '../languages.js';

export interface Subscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** Shown on a locked screen, so it must not reveal what the app is about. */
export interface PushMessage {
  title: string;
  lang: Language;
  /** Lets the app work out, on the device, which reminder this is. */
  time: string;
}

/** `gone` means that the device can never be reached at this address again. */
export type PushResult = 'sent' | 'gone' | 'failed';

export interface VapidDetails {
  publicKey: string;
  privateKey: string;
  subject: string;
}

interface Options {
  agent?: Agent;
  retryDelaysMs?: number[];
}

export class PushSender {
  private readonly logger = new Logger(PushSender.name);

  constructor(
    private readonly vapidDetails: VapidDetails,
    private readonly options: Options = {},
  ) {}

  async send(
    subscription: Subscription,
    message: PushMessage,
  ): Promise<PushResult> {
    const { agent, retryDelaysMs = [2_000, 10_000] } = this.options;
    for (let attempt = 0; ; attempt++) {
      try {
        await sendNotification(subscription, JSON.stringify(message), {
          vapidDetails: this.vapidDetails,
          // An offline phone gets the reminder up to 30 minutes late, or not at
          // all. Only the newest one waits.
          TTL: 30 * 60,
          topic: 'reminder',
          urgency: 'high',
          timeout: 10_000,
          ...(agent && { agent }),
        });
        return 'sent';
      } catch (error) {
        const status =
          error instanceof WebPushError ? error.statusCode : undefined;
        if (status === 404 || status === 410) return 'gone';
        const temporary =
          status === undefined || status === 429 || status >= 500;
        if (!temporary || attempt >= retryDelaysMs.length) {
          // The address identifies a device, so only its host is logged.
          const { host } = new URL(subscription.endpoint);
          this.logger.warn(
            `Push to ${host} failed: ${status ?? (error as Error).name}`,
          );
          return 'failed';
        }
        await delay(retryDelaysMs[attempt]);
      }
    }
  }
}
