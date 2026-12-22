import { DateTime } from 'luxon';

export interface Reminder {
  /** Local time of day, HH:MM. */
  time: string;
  /** First local date it applies to, YYYY-MM-DD. */
  from?: string;
  /** Last local date it applies to, YYYY-MM-DD. */
  until?: string;
}

export interface Occurrence {
  at: Date;
  /** The reminder's local time, as the patient set it. */
  time: string;
}

/**
 * The first occurrence strictly after `after`, or null when none is left.
 */
export function nextOccurrence(
  reminders: Reminder[],
  timeZone: string,
  after: Date,
): Occurrence | null {
  const today = DateTime.fromJSDate(after, { zone: timeZone }).toISODate()!;
  return reminders
    .map((reminder) => nextForReminder(reminder, timeZone, today, after))
    .filter((occurrence) => occurrence !== null)
    .reduce<Occurrence | null>(
      (first, other) => (first && first.at <= other.at ? first : other),
      null,
    );
}

function nextForReminder(
  { time, from, until }: Reminder,
  timeZone: string,
  today: string,
  after: Date,
): Occurrence | null {
  // ISO dates compare correctly as strings.
  let date = from && from > today ? from : today;
  for (;;) {
    if (until && date > until) return null;
    // Luxon moves a time skipped by a clock change forward. When a time happens
    // twice, its pick depends on the season of the system clock, so always take
    // the first of the two: otherwise one reminder could be sent twice.
    const [moment] = DateTime.fromISO(`${date}T${time}`, {
      zone: timeZone,
    }).getPossibleOffsets();
    const at = moment.toJSDate();
    if (at > after) return { at, time };
    date = DateTime.fromISO(date).plus({ days: 1 }).toISODate()!;
  }
}
