import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ADMIN_TOKEN, startApp, type TestApp } from './support.js';

const profile = {
  name: 'Dr. Example',
  speciality: { en: 'Urologist', de: 'Facharzt für Urologie' },
  phone: '+43 1 0000000',
  email: 'practice@example.com',
  website: 'https://uronext.app',
  practices: [{ name: 'Vienna', address: 'Example Street 1\n1010 Vienna' }],
};

describe('doctor’s profile', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await startApp();
  });
  afterAll(() => t?.stop());
  beforeEach(() => t.db.dropDatabase());

  const http = () => request(t.app.getHttpServer());
  const get = (query = '') => http().get(`/v1/doctor${query}`);
  const put = (body: object, token = ADMIN_TOKEN) =>
    http().put('/v1/doctor').auth(token, { type: 'bearer' }).send(body);
  const putPhoto = (image: Buffer, token = ADMIN_TOKEN) =>
    http()
      .put('/v1/doctor/photo')
      .auth(token, { type: 'bearer' })
      .type('image/jpeg')
      .send(image);
  const jpeg = () =>
    sharp({
      create: { width: 1600, height: 1200, channels: 3, background: '#1e3663' },
    })
      .jpeg()
      .withExif({ IFD0: { Copyright: 'camera owner' } })
      .toBuffer();

  it('is not found until it is filled in', async () => {
    await get().expect(404);
  });

  it('is served in the requested language', async () => {
    await put(profile).expect(204);
    await get('?lang=de').expect(200, {
      name: 'Dr. Example',
      speciality: 'Facharzt für Urologie',
      phone: '+43 1 0000000',
      email: 'practice@example.com',
      website: 'https://uronext.app',
      practices: [
        {
          name: 'Vienna',
          address: 'Example Street 1\n1010 Vienna',
          phone: null,
        },
      ],
      photoUrl: null,
    });
  });

  it.each(['?lang=ru', '?lang=it', ''])(
    'falls back to English for "%s"',
    async (query) => {
      await put(profile).expect(204);
      const { body } = await get(query).expect(200);
      expect(body.speciality).toBe('Urologist');
    },
  );

  it('needs only a name', async () => {
    await put({ name: 'Dr. Example' }).expect(204);
    await get().expect(200, {
      name: 'Dr. Example',
      speciality: null,
      phone: null,
      email: null,
      website: null,
      practices: [],
      photoUrl: null,
    });
  });

  it('can only be changed with the admin token', async () => {
    await http().put('/v1/doctor').send(profile).expect(401);
    await put(profile, 'wrong').expect(401);
    await putPhoto(await jpeg(), 'wrong').expect(401);
    await get().expect(404);
  });

  it('refuses a website address that could run a script', async () => {
    await put({ ...profile, website: 'javascript:alert(1)' }).expect(400);
  });

  it('serves the photo resized and without hidden camera data', async () => {
    await put(profile).expect(204);
    await putPhoto(await jpeg()).expect(204);

    const { photoUrl } = (await get()).body;
    expect(photoUrl).toMatch(
      /^https:\/\/api\.uronext\.app\/v1\/doctor\/photo\?v=[0-9a-f]+$/,
    );
    const photo = await http()
      .get(photoUrl.replace('https://api.uronext.app', ''))
      .expect(200)
      .expect('content-type', 'image/webp')
      .expect('cross-origin-resource-policy', 'cross-origin');
    const metadata = await sharp(photo.body).metadata();
    expect(metadata).toMatchObject({ format: 'webp', width: 800, height: 600 });
    expect(metadata.exif).toBeUndefined();
  });

  it('keeps the photo when the profile is edited, and changes its address with a new photo', async () => {
    await put(profile).expect(204);
    await putPhoto(await jpeg()).expect(204);
    const before = (await get()).body.photoUrl;
    await put({ ...profile, name: 'Dr. Other' }).expect(204);
    expect((await get()).body.photoUrl).toBe(before);

    const other = await sharp({
      create: { width: 10, height: 10, channels: 3, background: 'white' },
    })
      .png()
      .toBuffer();
    await putPhoto(other).expect(204);
    expect((await get()).body.photoUrl).not.toBe(before);
  });

  it('refuses a file that is not an image', async () => {
    await putPhoto(Buffer.from('<svg onload="alert(1)"/>')).expect(400);
    await http().get('/v1/doctor/photo').expect(404);
  });
});
