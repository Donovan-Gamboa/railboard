const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

/** Two digits: 9 → "09". */
export const pad2 = (n: number): string => String(n).padStart(2, '0');

export function toIso(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** Today's local calendar date. Never use toISOString() for this: it is UTC. */
export function todayIso(now: Date = new Date()): string {
  return toIso(now);
}

export function fromIso(iso: string): Date {
  const m = ISO.exec(iso);
  if (!m) throw new Error(`Not a YYYY-MM-DD date: ${iso}`);
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** Whole calendar days from a to b (b - a). */
export function daysBetween(a: string, b: string): number {
  const utc = (iso: string) => {
    const d = fromIso(iso);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  };
  return Math.round((utc(b) - utc(a)) / DAY_MS);
}

const US_DATE = /^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{2}|\d{4})$/;
const US_DIGITS = /^(\d{2})(\d{2})(\d{2}|\d{4})$/;

/** Reads a date the way people type it: 9/20/26, 09-20-2026, 9.20.26, 092026. Blank = null. Two-digit years are 20xx. */
export function parseUsDate(text: string): Date | null | 'invalid' {
  const t = text.trim();
  if (!t) return null;
  const m = US_DATE.exec(t) ?? US_DIGITS.exec(t);
  if (!m) return 'invalid';
  const month = Number(m[1]);
  const day = Number(m[2]);
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  // A four-digit year outside 1900 to 2100 is a slip (0202 for 2026), and below 1000 it could not be read back.
  if (year < 1900 || year > 2100) return 'invalid';
  const d = new Date(year, month - 1, day);
  // new Date() rolls 2/30 over to 3/2 and maps years below 100 to 19xx; both come back different.
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day ? d : 'invalid';
}
