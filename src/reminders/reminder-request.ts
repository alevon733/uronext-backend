import { IANAZone } from 'luxon';
import { z } from 'zod';
import { languageSchema } from '../languages.js';

/**
 * The browsers' push services. The server sends requests to the address a
 * device gives it, so any other host is refused.
 */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/, // Chrome, Edge on Android, Samsung Internet, Opera
  /\.push\.apple\.com$/, // Safari, and every browser on iPhone and iPad
  /\.push\.services\.mozilla\.com$/, // Firefox
  /\.notify\.windows\.com$/, // Edge on Windows
];

function isPushAddress(address: string): boolean {
  const url = URL.parse(address);
  return (
    url !== null &&
    url.protocol === 'https:' &&
    url.port === '' &&
    url.username === '' &&
    PUSH_HOSTS.some((host) => host.test(url.hostname))
  );
}

const reminderSchema = z.strictObject({
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM'),
  from: z.iso.date().optional(),
  until: z.iso.date().optional(),
});

export const reminderRequestSchema = z.strictObject({
  // Browsers may add fields to a subscription; these are dropped, not refused.
  subscription: z.object({
    endpoint: z
      .string()
      .max(2048)
      .refine(isPushAddress, 'Not a known push service'),
    keys: z.object({
      p256dh: z.string().regex(/^B[\w-]{86}$/, 'Not a valid key'),
      auth: z.string().regex(/^[\w-]{22}$/, 'Not a valid key'),
    }),
  }),
  language: languageSchema,
  timeZone: z
    .string()
    .max(64)
    .refine((zone) => IANAZone.isValidZone(zone), 'Unknown time zone'),
  reminders: z.array(reminderSchema).min(1).max(24),
});

export type ReminderRequest = z.infer<typeof reminderRequestSchema>;

export const reminderIdSchema = z.uuidv4();
