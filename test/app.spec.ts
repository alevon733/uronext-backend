import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './support.js';

describe('app', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await startApp();
  });
  afterAll(() => t?.stop());

  const preflight = (origin: string) =>
    request(t.app.getHttpServer())
      .options('/v1/reminders/x')
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'PUT');

  it('reports that it and its database are up', async () => {
    await request(t.app.getHttpServer())
      .get('/health')
      .expect(200, { status: 'ok' });
  });

  it.each([
    'https://diary.uronext.app',
    'https://uronext.app',
    'https://www.uronext.app',
    'http://localhost:3000',
  ])('accepts calls from %s', async (origin) => {
    const response = await preflight(origin);
    expect(response.headers['access-control-allow-origin']).toBe(origin);
    expect(response.headers['access-control-allow-methods']).toContain('PUT');
  });

  it.each([
    'https://example.com',
    'https://uronext.app.example.com',
    'https://fakeuronext.app',
    'http://diary.uronext.app',
  ])('does not accept calls from %s', async (origin) => {
    const response = await preflight(origin);
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('refuses very large requests', async () => {
    await request(t.app.getHttpServer())
      .put('/v1/reminders/x')
      .send({ text: 'x'.repeat(100_000) })
      .expect(413);
  });

  it('limits how often one address can call', async () => {
    const statuses = [];
    for (let i = 0; i < 70; i++) {
      const { status } = await request(t.app.getHttpServer()).get(
        '/v1/push/key',
      );
      statuses.push(status);
    }
    expect(statuses[0]).toBe(200);
    expect(statuses.at(-1)).toBe(429);
  });
});
