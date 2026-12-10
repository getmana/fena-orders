const DATE_TIME_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

/** "10 Dec 2026, 14:05" in the browser's time zone. */
export const formatDateTime = (iso: string): string =>
  DATE_TIME_FORMATTER.format(new Date(iso));

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const SECONDS_DIGITS = 2;

/** "9:41"; rounds up, so it shows "0:00" only once the time is up. */
export const formatTimeLeft = (ms: number): string => {
  const totalSeconds = Math.max(Math.ceil(ms / MS_PER_SECOND), 0);
  const minutes = Math.floor(totalSeconds / SECONDS_PER_MINUTE);
  const seconds = totalSeconds % SECONDS_PER_MINUTE;
  return `${minutes}:${String(seconds).padStart(SECONDS_DIGITS, '0')}`;
};
