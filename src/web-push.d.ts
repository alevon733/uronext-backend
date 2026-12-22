/** The parts of web-push 4 used here; it ships no types of its own. */
declare module 'web-push' {
  import type { Agent } from 'node:https';

  export interface RequestOptions {
    vapidDetails: { subject: string; publicKey: string; privateKey: string };
    TTL?: number;
    topic?: string;
    urgency?: 'very-low' | 'low' | 'normal' | 'high';
    timeout?: number;
    agent?: Agent;
  }

  export class WebPushError extends Error {
    readonly statusCode: number;
  }

  export function generateVAPIDKeys(): {
    publicKey: string;
    privateKey: string;
  };

  export function sendNotification(
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
    payload: string,
    options: RequestOptions,
  ): Promise<unknown>;
}

declare module 'http_ece' {
  import type { ECDH } from 'node:crypto';

  const ece: {
    decrypt(
      body: Buffer,
      options: { version: string; privateKey: ECDH; authSecret: string },
    ): Buffer;
  };
  export default ece;
}
