import { z } from 'zod';

export const CONFIG = Symbol('CONFIG');

const configSchema = z.object({
  MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:\/\//),
  /** Where this server is reachable from outside, for the photo address. */
  PUBLIC_URL: z.url().transform((url) => url.replace(/\/+$/, '')),
  VAPID_PUBLIC_KEY: z.string().regex(/^[\w-]{87}$/),
  VAPID_PRIVATE_KEY: z.string().regex(/^[\w-]{43}$/),
  /** A website or mailto: address where push services can reach the operator. */
  VAPID_SUBJECT: z.string().regex(/^(https:\/\/|mailto:)/),
  ADMIN_TOKEN: z.string().min(32),
  PORT: z.coerce.number().int().default(3001),
  /** Extra origins allowed to call the API, separated by commas. */
  CORS_ORIGINS: z
    .string()
    .default('')
    .transform((list) =>
      list
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),
  /** How many proxies sit in front of the server. */
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
});

export type Config = z.infer<typeof configSchema>;

export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const result = configSchema.safeParse(env);
  if (result.success) return result.data;
  // Zod messages never contain the value, so secrets stay out of the logs.
  const problems = result.error.issues.map(
    (issue) => `  ${issue.path.join('.')}: ${issue.message}`,
  );
  throw new Error(`Invalid configuration:\n${problems.join('\n')}`);
}
