// Hong Kong time, whatever clock zone the visitor's computer has. Hong Kong has had no summer time since 1979, so it is always UTC+8.

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
const ZONE = 8 * HOUR;

/** "2026-12-25T14:34" or "2026-12-25 14:32:18" (Hong Kong time) → milliseconds, or null. */
export function parseHk(text) {
  if (typeof text !== 'string' || !/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d(?::\d\d)?$/.test(text)) return null;
  const ms = Date.parse(`${text.replace(' ', 'T')}${text.length === 16 ? ':00' : ''}Z`) - ZONE;
  return Number.isFinite(ms) ? ms : null;
}

const shifted = (ms) => new Date(ms + ZONE);

/** "2026-12-25T14:34" */
export const isoHk = (ms) => shifted(ms).toISOString().slice(0, 16);
/** "14:34" */
export const clockText = (ms) => shifted(ms).toISOString().slice(11, 16);
/** The minute of the day in Hong Kong. */
export const minuteOfDay = (ms) => shifted(ms).getUTCHours() * 60 + shifted(ms).getUTCMinutes();
/** "15:05" → 905, or null. */
export function toMinute(text) {
  const found = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(text ?? '').trim());
  return found ? Number(found[1]) * 60 + Number(found[2]) : null;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "11月10日" / "10 November". The year is added when it is not the year of `now`. */
export function dateText(ms, lang = 'zh', now = ms) {
  const day = shifted(ms);
  const [year, month, date] = [day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate()];
  const other = year !== shifted(now).getUTCFullYear();
  return lang === 'zh' ? `${other ? `${year}年` : ''}${month + 1}月${date}日` : `${date} ${MONTHS[month]}${other ? ` ${year}` : ''}`;
}

/** The six-hour steps of our readings (00:00, 06:00, 12:00, 18:00) from `from` up to `to`, both included. */
export function sixHourSteps(from, to) {
  const step = 6 * HOUR;
  const out = [];
  for (let at = Math.ceil((from + ZONE) / step) * step - ZONE; at <= to; at += step) out.push(at);
  return out;
}
