import { DateTime } from "luxon";
export const ET = "America/New_York";
export const IST = "Asia/Kolkata";
export type CalDay = { date: string; open: string; close: string }; // from Alpaca /v2/calendar, ET wall times "HH:MM"
export const et = (d: Date | string | number = Date.now()) =>
  (typeof d === "string" ? DateTime.fromISO(d, { zone: ET }) : DateTime.fromMillis(+d, { zone: ET }));
export const etDate = (d: Date | string | number = Date.now()) => et(d).toISODate()!;
export const fmtBoth = (d: Date | string) => {
  const t = DateTime.fromJSDate(typeof d === "string" ? new Date(d) : d);
  return `${t.setZone(ET).toFormat("LLL d HH:mm")} ET / ${t.setZone(IST).toFormat("HH:mm")} IST`;
};
export function sessionBounds(day: CalDay) {
  const o = DateTime.fromISO(`${day.date}T${day.open}`, { zone: ET });
  const c = DateTime.fromISO(`${day.date}T${day.close}`, { zone: ET });
  return { open: o, close: c };
}
export const dayOf = (cal: CalDay[], date: string) => cal.find((d) => d.date === date);
/** Is the regular session open at `now` per the calendar (early closes included)? */
export function isOpenNow(cal: CalDay[], now: DateTime) {
  const d = dayOf(cal, now.toISODate()!);
  if (!d) return false;
  const { open, close } = sessionBounds(d);
  return now >= open && now < close;
}
export function minutesSinceOpen(cal: CalDay[], now: DateTime) {
  const d = dayOf(cal, now.toISODate()!); if (!d) return -1;
  return now.diff(sessionBounds(d).open, "minutes").minutes;
}
export function minutesToClose(cal: CalDay[], now: DateTime) {
  const d = dayOf(cal, now.toISODate()!); if (!d) return -1;
  return sessionBounds(d).close.diff(now, "minutes").minutes;
}
/** R3: hold_day = number of trading days from entry date to today, inclusive (entry day = 1). */
export function holdDay(cal: CalDay[], entryDate: string, today: string) {
  return cal.filter((d) => d.date >= entryDate && d.date <= today).length;
}
/** Trading minutes in [windowStart, windowEnd] dates and how many have elapsed at `now`. */
export function windowMinutes(cal: CalDay[], start: string, end: string, now: DateTime) {
  let total = 0, elapsed = 0;
  for (const d of cal) {
    if (d.date < start || d.date > end) continue;
    const { open, close } = sessionBounds(d);
    const len = close.diff(open, "minutes").minutes;
    total += len;
    if (now >= close) elapsed += len; else if (now > open) elapsed += now.diff(open, "minutes").minutes;
  }
  return { total, elapsed };
}
