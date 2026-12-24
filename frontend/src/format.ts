export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export const dateTime = (ms: number) =>
  new Date(ms).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export const date = (ms: number) =>
  new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** A time for today, otherwise a date. */
export const shortTime = (ms: number) => {
  const d = new Date(ms);
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};

/** The value a datetime-local input expects, in the visitor's own time zone. */
export const toInputTime = (ms: number) => {
  const d = new Date(ms);
  return new Date(ms - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

export const LENGTHS = [30, 60, 90, 120].map((minutes) => ({
  minutes,
  label: `${minutes < 60 ? `${minutes} minutes` : plural(minutes / 60, 'hour')} · ${plural(minutes / 30, 'credit')}`,
}));


export const hours = (minutes: number) => plural(Math.round(minutes / 6) / 10, 'hour');

/** The built-in call opens 15 minutes early and stays open an hour after the end, as on the server. */
export const callIsOpen = (s: { startsAt: number; minutes: number }, now: number) =>
  now >= s.startsAt - 15 * 60000 && now <= s.startsAt + (s.minutes + 60) * 60000;

export const isLink = (place: string) => /^https?:\/\/\S+$/i.test(place);
