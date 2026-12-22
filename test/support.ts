import type { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { randomBytes } from 'node:crypto';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import type { Connection } from 'mongoose';
import { generateVAPIDKeys } from 'web-push';
import { AppModule } from '../src/app.module.js';
import { loadConfig } from '../src/config.js';
import { PushSender } from '../src/push/push-sender.js';
import type {
  PushMessage,
  PushResult,
  Subscription,
} from '../src/push/push-sender.js';
import { configureApp } from '../src/setup.js';

export const ADMIN_TOKEN = 'test-admin-token-with-32-characters';
export const vapid = generateVAPIDKeys();

/** Records messages instead of sending them to a real push service. */
export class FakePushSender {
  sent: { endpoint: string; message: PushMessage }[] = [];
  result: PushResult = 'sent';

  send(subscription: Subscription, message: PushMessage): Promise<PushResult> {
    this.sent.push({ endpoint: subscription.endpoint, message });
    return Promise.resolve(this.result);
  }
}

export interface TestApp {
  app: INestApplication;
  db: Connection;
  push: FakePushSender;
  stop: () => Promise<void>;
}

/**
 * Starts the app on an empty database. Uses TEST_MONGODB_URI when set,
 * otherwise downloads and runs a temporary MongoDB.
 */
export async function startApp(): Promise<TestApp> {
  const server = process.env.TEST_MONGODB_URI
    ? undefined
    : await MongoMemoryServer.create();
  const uri = new URL(server?.getUri() ?? process.env.TEST_MONGODB_URI!);
  uri.pathname = `/test-${randomBytes(6).toString('hex')}`;

  const config = loadConfig({
    MONGODB_URI: uri.toString(),
    PUBLIC_URL: 'https://api.uronext.app',
    VAPID_PUBLIC_KEY: vapid.publicKey,
    VAPID_PRIVATE_KEY: vapid.privateKey,
    VAPID_SUBJECT: 'https://uronext.app',
    ADMIN_TOKEN,
    CORS_ORIGINS: 'http://localhost:3000',
  });
  const push = new FakePushSender();
  const module = await Test.createTestingModule({
    imports: [AppModule.register(config)],
  })
    .overrideProvider(PushSender)
    .useValue(push)
    .compile();
  const app = configureApp(
    module.createNestApplication({ bodyParser: false }),
    config,
  );
  await app.init();
  const db = app.get<Connection>(getConnectionToken());

  return {
    app,
    db,
    push,
    stop: async () => {
      await db.dropDatabase();
      await app.close();
      await server?.stop();
    },
  };
}

export function subscription(name = 'device-1') {
  return {
    endpoint: `https://fcm.googleapis.com/fcm/send/${name}`,
    expirationTime: null,
    keys: {
      p256dh:
        'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
      auth: 'tBHItJI5svbpez7KI4CCXg',
    },
  };
}
