import type { Language } from '../languages.js';

/** Neutral on purpose: it can appear on a locked screen. */
export const REMINDER_TITLE: Record<Language, string> = {
  en: 'Time for your reminder',
  de: 'Zeit für Ihre Erinnerung',
  es: 'Es la hora de su recordatorio',
  fr: 'C’est l’heure de votre rappel',
  ca: 'És l’hora del seu recordatori',
  ru: 'У вас напоминание',
};
