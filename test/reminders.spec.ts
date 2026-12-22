import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ReminderDispatcher } from '../src/reminders/reminder-dispatcher.js';
import type { ReminderPlan } from '../src/reminders/reminder-plan.js';
import { startApp, subscription, vapid, type TestApp } from './support.js';

const MINUTE = 60_000;

describe('reminders', () => {
  let t: TestApp;
  let dispatcher: ReminderDispatcher;

  beforeAll(async () => {
    t = await startApp();
    dispatcher = t.app.get(ReminderDispatcher);
  });
  afterAll(() => t?.stop());
  beforeEach(async () => {
    t.push.sent = [];
    t.push.result = 'sent';
    await plans().deleteMany({});
  });

  const plans = () => t.db.collection<ReminderPlan>('reminderplans');
  const stored = (id: string) => plans().findOne({ _id: id });
  const body = (overrides: object = {}) => ({
    subscription: subscription(),
    language: 'de',
    timeZone: 'Europe/Vienna',
    reminders: [{ time: '07:30' }, { time: '19:30' }],
    ...overrides,
  });
  const put = (id: string, payload: object) =>
    request(t.app.getHttpServer()).put(`/v1/reminders/${id}`).send(payload);
  const save = async (overrides: object = {}) => {
    const id = randomUUID();
    await put(id, body(overrides)).expect(204);
    return id;
  };

  it('gives the app the public push key', async () => {
    await request(t.app.getHttpServer())
      .get('/v1/push/key')
      .expect(200, { publicKey: vapid.publicKey });
  });

  it('stores nothing beyond what a reminder needs', async () => {
    const id = await save();
    expect(Object.keys((await stored(id))!).sort()).toEqual([
      '_id',
      'language',
      'nextAt',
      'nextTime',
      'reminders',
      'subscription',
      'timeZone',
      'updatedAt',
    ]);
  });

  it('replaces the times when saved again', async () => {
    const id = await save();
    await put(id, body({ reminders: [{ time: '12:00' }] })).expect(204);
    expect(await plans().countDocuments()).toBe(1);
    expect((await stored(id))!.reminders).toEqual([{ time: '12:00' }]);
  });

  it('moves a device to its new id instead of reminding it twice', async () => {
    const old = await save();
    const current = await save();
    expect(await stored(old)).toBeNull();
    expect(await stored(current)).not.toBeNull();
  });

  it('survives the same device saving several times at once', async () => {
    const ids = Array.from({ length: 5 }, () => randomUUID());
    const responses = await Promise.all(ids.map((id) => put(id, body())));
    expect(responses.map((r) => r.status)).toEqual(ids.map(() => 204));
    expect(await plans().countDocuments()).toBe(1);
  });

  it('deletes everything about the device, and can be repeated', async () => {
    const id = await save();
    const remove = () =>
      request(t.app.getHttpServer()).delete(`/v1/reminders/${id}`);
    await remove().expect(204);
    await remove().expect(204);
    expect(await stored(id)).toBeNull();
  });

  it('keeps nothing when every reminder is already over', async () => {
    const id = await save();
    const reminders = [{ time: '07:30', until: '2020-01-01' }];
    await put(id, body({ reminders })).expect(204);
    expect(await stored(id)).toBeNull();
  });

  it.each([
    ['an unknown language', { language: 'it' }],
    ['an unknown time zone', { timeZone: 'Mars/Olympus' }],
    ['no reminders', { reminders: [] }],
    [
      'too many reminders',
      { reminders: Array.from({ length: 25 }, () => ({ time: '07:30' })) },
    ],
    ['an impossible time', { reminders: [{ time: '24:10' }] }],
    [
      'an impossible date',
      { reminders: [{ time: '07:30', from: '2026-02-30' }] },
    ],
    [
      'unexpected data, such as an amount',
      { reminders: [{ time: '07:30', ml: 190 }] },
    ],
    ['unexpected top-level data', { diary: [] }],
    [
      'an address outside the browsers’ push services',
      {
        subscription: { ...subscription(), endpoint: 'https://10.0.0.1/admin' },
      },
    ],
    [
      'an unencrypted push address',
      {
        subscription: {
          ...subscription(),
          endpoint: 'http://fcm.googleapis.com/fcm/send/x',
        },
      },
    ],
    [
      'broken keys',
      {
        subscription: {
          ...subscription(),
          keys: { p256dh: 'short', auth: 'x' },
        },
      },
    ],
  ])('refuses %s', async (_name, overrides) => {
    await put(randomUUID(), body(overrides)).expect(400);
    expect(await plans().countDocuments()).toBe(0);
  });

  it('refuses an id that can be guessed', async () => {
    await put('1', body()).expect(400);
  });

  it('sends a neutral message in the patient’s language when due', async () => {
    const id = await save();
    const plan = (await stored(id))!;
    await dispatcher.run(plan.nextAt);
    expect(t.push.sent).toEqual([
      {
        endpoint: subscription().endpoint,
        message: {
          title: 'Zeit für Ihre Erinnerung',
          lang: 'de',
          time: plan.nextTime,
        },
      },
    ]);
  });

  it('sends nothing before the time', async () => {
    const id = await save();
    const { nextAt } = (await stored(id))!;
    await dispatcher.run(new Date(nextAt.getTime() - 1));
    expect(t.push.sent).toEqual([]);
  });

  it('sends each reminder once, even with several servers running', async () => {
    const id = await save();
    const { nextAt } = (await stored(id))!;
    await Promise.all([
      dispatcher.run(nextAt),
      dispatcher.run(nextAt),
      dispatcher.run(nextAt),
    ]);
    expect(t.push.sent).toHaveLength(1);
  });

  it('moves on to the next reminder of the day', async () => {
    const id = await save();
    const first = (await stored(id))!;
    await dispatcher.run(first.nextAt);
    const second = (await stored(id))!;
    expect(second.nextAt > first.nextAt).toBe(true);
    expect(second.nextTime).not.toBe(first.nextTime);
  });

  it('skips a reminder that is long past, instead of sending it late', async () => {
    const id = await save();
    const { nextAt } = (await stored(id))!;
    const late = new Date(nextAt.getTime() + 20 * MINUTE);
    await dispatcher.run(late);
    expect(t.push.sent).toEqual([]);
    expect((await stored(id))!.nextAt > late).toBe(true);
  });

  it('deletes the device after its last reminder', async () => {
    const id = await save({
      reminders: [{ time: '07:30', from: '2099-01-01', until: '2099-01-01' }],
    });
    await dispatcher.run((await stored(id))!.nextAt);
    expect(t.push.sent).toHaveLength(1);
    expect(await stored(id)).toBeNull();
  });

  it('forgets a device that the push service no longer knows', async () => {
    const id = await save();
    t.push.result = 'gone';
    await dispatcher.run((await stored(id))!.nextAt);
    expect(await stored(id)).toBeNull();
  });

  it('keeps the device when a push fails for another reason', async () => {
    const id = await save();
    t.push.result = 'failed';
    await dispatcher.run((await stored(id))!.nextAt);
    expect(await stored(id)).not.toBeNull();
  });
});
