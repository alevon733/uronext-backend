import { describe, expect, it } from 'vitest';
import { generateVAPIDKeys } from 'web-push';
import { loadConfig } from './config.js';

const vapid = generateVAPIDKeys();
const env = {
  MONGODB_URI: 'mongodb://localhost/uronext',
  PUBLIC_URL: 'https://api.uronext.app/',
  VAPID_PUBLIC_KEY: vapid.publicKey,
  VAPID_PRIVATE_KEY: vapid.privateKey,
  VAPID_SUBJECT: 'https://uronext.app',
  ADMIN_TOKEN: 'x'.repeat(32),
};

describe('loadConfig', () => {
  it('fills in the defaults', () => {
    expect(loadConfig(env)).toMatchObject({
      PORT: 3001,
      TRUST_PROXY: 0,
      CORS_ORIGINS: [],
      PUBLIC_URL: 'https://api.uronext.app',
    });
  });

  it('names a missing setting', () => {
    expect(() => loadConfig({ ...env, MONGODB_URI: undefined })).toThrow(
      /MONGODB_URI/,
    );
  });

  it('refuses a short admin token without printing it', () => {
    const load = () => loadConfig({ ...env, ADMIN_TOKEN: 'hunter2' });
    expect(load).toThrow(/ADMIN_TOKEN/);
    expect(load).not.toThrow(/hunter2/);
  });
});
