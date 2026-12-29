import { getEventEnd, getEventStart } from './eventTime';
import type { Event } from './types';

/**
 * Which activities the once-a-day job has something to say about.
 *
 * The job runs "around" eight in the morning: the scheduler promises the hour,
 * not the minute. Each window therefore overlaps the next run by an hour, and
 * whoever sends remembers what has already been said.
 */
const HOUR = 3_600_000;
export const WINDOW = 25 * HOUR;

/** Which day it is in Paris, as `YYYY-MM-DD`. The server's own clock is on UTC. */
export const parisDay = (date: Date): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date);

const weekday = (date: Date): string =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', weekday: 'long' }).format(date);

export const isWeeklyDay = (now: Date): boolean => weekday(now) === 'Thursday';

/** Starting before the next run, which includes tomorrow's early risers. */
export const startingSoon = (events: Event[], now: Date): Event[] =>
  events.filter((event) => {
    const ahead = (getEventStart(event)?.getTime() ?? 0) - now.getTime();
    return ahead > 0 && ahead <= WINDOW;
  });

/** Over since the last run. */
export const justEnded = (events: Event[], now: Date): Event[] =>
  events.filter((event) => {
    const ago = now.getTime() - (getEventEnd(event)?.getTime() ?? 0);
    return ago >= 0 && ago <= WINDOW;
  });

/** Friday to Sunday, looking from the Thursday before. */
export const thisWeekend = (events: Event[], now: Date): Event[] =>
  events.filter((event) => {
    const start = getEventStart(event);
    if (!start) return false;
    const ahead = start.getTime() - now.getTime();
    return ahead > 0 && ahead < 5 * 24 * HOUR && ['Friday', 'Saturday', 'Sunday'].includes(weekday(start));
  });
