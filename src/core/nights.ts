// Evenings a playgroup has planned: how they're said, and how they go into a calendar.
const pad = (n: number) => String(n).padStart(2, '0');
const two = (d: Date) => ({ date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` });
/** A date and a time as they're typed, where this person is. */
export const partsOf = (iso: string) => two(new Date(iso));
/** Friday at seven, the next one that's still to come. */
export function usualNight(now = new Date()): { date: string; time: string } {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ((5 - now.getDay() + 7) % 7), 19);
  if (d <= now) d.setDate(d.getDate() + 7);
  return two(d);
}
/** @returns undefined if it isn't a real time */
export function startsAt(date: string, time: string): string | undefined { const d = new Date(`${date}T${time}`); return Number.isNaN(d.getTime()) ? undefined : d.toISOString(); }

const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
export const timeOf = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
/** Today, tomorrow, or the day and date. */
export function dayOf(iso: string, now = new Date()): string {
  const d = new Date(iso), days = Math.round((midnight(d) - midnight(now)) / 864e5);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
}
export const whenOf = (iso: string, now = new Date()) => `${dayOf(iso, now)} at ${timeOf(iso)}`;

/** The people who gave each answer, and those who haven't. */
export function whoSaid(members: string[], answers: Record<string, string>): { yes: string[]; maybe: string[]; no: string[]; quiet: string[] } {
  const said = (a: string | undefined) => members.filter((n) => answers[n] === a);
  return { yes: said('yes'), maybe: said('maybe'), no: said('no'), quiet: said(undefined) };
}

const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
/** Calendar files allow 75 bytes on a line. A longer one carries on after a space. */
function fold(line: string): string {
  const out: string[] = []; let cur = '', n = 0;
  for (const c of line) { const k = new TextEncoder().encode(c).length; if (n + k > 74) { out.push(cur); cur = ' '; n = 1; } cur += c; n += k; }
  return [...out, cur].join('\r\n');
}
/** The evening as a calendar file, four hours long. Adding it again after a change replaces it. */
export function calendarFile(n: { id: string; starts: string; place?: string; note?: string }, group: string, now = new Date()): string {
  const at = new Date(n.starts);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MTG Archive//EN', 'BEGIN:VEVENT', `UID:${n.id}@mtg-archive`, `DTSTAMP:${stamp(now)}`, `SEQUENCE:${Math.floor(now.getTime() / 1000)}`, `DTSTART:${stamp(at)}`, `DTEND:${stamp(new Date(at.getTime() + 4 * 36e5))}`,
    `SUMMARY:${esc(`Magic with ${group}`)}`, ...(n.place ? [`LOCATION:${esc(n.place)}`] : []), ...(n.note ? [`DESCRIPTION:${esc(n.note)}`] : []), 'END:VEVENT', 'END:VCALENDAR', ''].map(fold).join('\r\n');
}
