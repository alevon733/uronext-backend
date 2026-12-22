import { Logger } from '@nestjs/common';
import { execFileSync } from 'node:child_process';
import { createECDH, randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { Agent, createServer, type Server } from 'node:https';
import type { IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ece from 'http_ece';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { generateVAPIDKeys } from 'web-push';
import { PushSender } from './push-sender.js';

const message = { title: 'Hello', lang: 'en', time: '07:30' } as const;

/** Runs a local push service, to check what really goes over the wire. */
describe('PushSender', () => {
  let server: Server;
  let endpoint: string;
  let statuses: number[];
  let received: { headers: IncomingHttpHeaders; body: Buffer }[];

  const device = createECDH('prime256v1');
  device.generateKeys();
  const auth = randomBytes(16);
  const subscription = () => ({
    endpoint,
    keys: {
      p256dh: device.getPublicKey('base64url'),
      auth: auth.toString('base64url'),
    },
  });
  const vapid = generateVAPIDKeys();
  const sender = new PushSender(
    { ...vapid, subject: 'https://uronext.app' },
    { agent: new Agent({ rejectUnauthorized: false }), retryDelaysMs: [1, 1] },
  );

  beforeAll(async () => {
    Logger.overrideLogger(false);
    const dir = mkdtempSync(join(tmpdir(), 'push-'));
    const [key, cert] = [join(dir, 'key.pem'), join(dir, 'cert.pem')];
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-days',
        '1',
        '-subj',
        '/CN=localhost',
        '-keyout',
        key,
        '-out',
        cert,
      ],
      { stdio: 'ignore' },
    );
    server = createServer(
      { key: readFileSync(key), cert: readFileSync(cert) },
      (req, res) => {
        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', () => {
          received.push({ headers: req.headers, body: Buffer.concat(chunks) });
          res.writeHead(statuses.shift() ?? 201).end();
        });
      },
    );
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
    endpoint = `https://127.0.0.1:${(server.address() as AddressInfo).port}/device`;
  });
  afterAll(() => void server?.close());
  beforeEach(() => {
    statuses = [];
    received = [];
  });

  it('sends a signed message that only the device can read', async () => {
    expect(await sender.send(subscription(), message)).toBe('sent');
    const [{ headers, body }] = received;
    expect(headers.authorization).toContain(`k=${vapid.publicKey}`);
    expect(body.toString()).not.toContain('Hello');
    const text = ece.decrypt(body, {
      version: 'aes128gcm',
      privateKey: device,
      authSecret: auth.toString('base64url'),
    });
    expect(JSON.parse(text.toString())).toEqual(message);
  });

  it('asks for prompt delivery, and for late reminders to be dropped', async () => {
    await sender.send(subscription(), message);
    expect(received[0].headers).toMatchObject({
      ttl: '1800',
      urgency: 'high',
      topic: 'reminder',
    });
  });

  it.each([404, 410])('reports a device as gone on %i', async (status) => {
    statuses = [status];
    expect(await sender.send(subscription(), message)).toBe('gone');
  });

  it.each([429, 500, 503])('tries again after %i', async (status) => {
    statuses = [status, status, 201];
    expect(await sender.send(subscription(), message)).toBe('sent');
    expect(received).toHaveLength(3);
  });

  it('gives up after the last retry', async () => {
    statuses = [500, 500, 500];
    expect(await sender.send(subscription(), message)).toBe('failed');
  });

  it('does not repeat a message that was refused', async () => {
    statuses = [403];
    expect(await sender.send(subscription(), message)).toBe('failed');
    expect(received).toHaveLength(1);
  });
});
