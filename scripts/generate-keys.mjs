// Prints the secrets a new installation needs, ready to paste into .env.
import { randomBytes } from 'node:crypto';
import { generateVAPIDKeys } from 'web-push';

const { publicKey, privateKey } = generateVAPIDKeys();
console.log(`VAPID_PUBLIC_KEY=${publicKey}
VAPID_PRIVATE_KEY=${privateKey}
ADMIN_TOKEN=${randomBytes(32).toString('base64url')}`);
