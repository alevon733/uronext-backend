import { z } from 'zod';

/** English comes first: it is the fallback everywhere. */
export const LANGUAGES = ['en', 'de', 'es', 'fr', 'ca', 'ru'] as const;
export type Language = (typeof LANGUAGES)[number];
export const languageSchema = z.enum(LANGUAGES);
