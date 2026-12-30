const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** "30 dic", with the year added when it is not the current one. */
export function formatDay(iso: string): string {
  const date = new Date(iso);
  const day = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return date.getFullYear() === new Date().getFullYear() ? day : `${day} ${date.getFullYear()}`;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar day as "2026-12-30", the format the date field is edited in. */
export function toDayInput(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Reads "2026-12-30" back into an ISO date-time at local midday, or null when it is not a real date. */
export function fromDayInput(text: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text.trim());
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(year, month - 1, day, 12);
  const real = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  return real ? date.toISOString() : null;
}

/** 7000 -> "70", 3333 -> "33.33" */
export const bpsToPercent = (bps: number) => String(bps / 100);

/** "70" -> 7000, "33,33" -> 3333; null when it is not a percentage between 0 and 100. */
export function percentToBps(text: string): number | null {
  const normalized = text.trim().replace(',', '.');
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(normalized)) return null;
  const bps = Math.round(Number(normalized) * 100);
  return bps <= 10_000 ? bps : null;
}
