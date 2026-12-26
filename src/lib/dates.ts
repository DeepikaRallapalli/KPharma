export interface DayMeta {
  dateKey: string; // YYYY-MM-DD
  dayLabel: string; // Mon
  dayNum: string; // 11
  fullDateLabel: string; // Mon 11 Jan 2027
}

const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const MONTH_INDEX: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

const WEEKDAY_INDEX: Record<string, number> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** Parse YYYY-MM-DD at local noon to prevent timezone rollbacks. */
export function parseDateKey(dateKey: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
  }
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0, 0);
}

export function getTodayDateKey(): string {
  const now = new Date();
  return toDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0));
}

export function getDayMeta(dateKey: string): DayMeta {
  const d = parseDateKey(dateKey);
  const dayLabel = WEEKDAYS_SHORT[d.getDay()];
  const dayNum = String(d.getDate());
  const monthLabel = MONTHS_SHORT[d.getMonth()];
  const year = d.getFullYear();
  return {
    dateKey: toDateKey(d),
    dayLabel,
    dayNum,
    fullDateLabel: `${dayLabel} ${dayNum} ${monthLabel} ${year}`,
  };
}

export function formatShortDate(dateKey: string): string {
  const d = parseDateKey(dateKey);
  return `${WEEKDAYS_SHORT[d.getDay()]} ${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}

/** Returns Mon–Sat for the week containing the given dateKey. */
export function getWeekDaysForDate(dateKey: string): DayMeta[] {
  const d = parseDateKey(dateKey);
  const dayOfWeek = d.getDay(); // 0=Sun..6=Sat
  const offsetToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() + offsetToMonday, 12, 0, 0, 0);

  const days: DayMeta[] = [];
  for (let i = 0; i < 6; i++) {
    const cur = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i, 12, 0, 0, 0);
    days.push(getDayMeta(toDateKey(cur)));
  }
  return days;
}

export function shiftWeek(dateKey: string, deltaWeeks: number): string {
  const d = parseDateKey(dateKey);
  const shifted = new Date(d.getFullYear(), d.getMonth(), d.getDate() + deltaWeeks * 7, 12, 0, 0, 0);
  return toDateKey(shifted);
}

export function getWeekRangeLabel(dateKey: string): string {
  const days = getWeekDaysForDate(dateKey);
  const first = parseDateKey(days[0].dateKey);
  const last = parseDateKey(days[days.length - 1].dateKey);
  if (first.getFullYear() !== last.getFullYear()) {
    return `${first.getDate()} ${MONTHS_SHORT[first.getMonth()]} ${first.getFullYear()} – ${last.getDate()} ${MONTHS_SHORT[last.getMonth()]} ${last.getFullYear()}`;
  }
  if (first.getMonth() !== last.getMonth()) {
    return `${first.getDate()} ${MONTHS_SHORT[first.getMonth()]} – ${last.getDate()} ${MONTHS_SHORT[last.getMonth()]} ${last.getFullYear()}`;
  }
  return `${first.getDate()}–${last.getDate()} ${MONTHS_SHORT[first.getMonth()]} ${first.getFullYear()}`;
}

export function daysBetween(fromDateKey: string, toDateKey: string): number {
  const a = parseDateKey(fromDateKey);
  const b = parseDateKey(toDateKey);
  return Math.round((b.getTime() - a.getTime()) / (24 * 60 * 60 * 1000));
}

/**
 * Parses common due date strings used in KODE (e.g. "2027-01-15", "Fri 15 Jan",
 * "15 Jan 2027", "Tomorrow", "Today", "Yesterday", or weekday names) relative
 * to a reference entry dateKey.
 */
export function parseFlexibleDueDate(
  rawDue: string | undefined,
  referenceDateKey: string
): string | null {
  if (!rawDue) return null;
  const cleaned = rawDue.trim().toLowerCase();
  if (!cleaned) return null;

  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) {
    return cleaned;
  }

  const ref = parseDateKey(referenceDateKey);
  if (cleaned === 'today') return referenceDateKey;
  if (cleaned === 'tomorrow') {
    const next = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() + 1, 12, 0, 0, 0);
    return toDateKey(next);
  }
  if (cleaned === 'yesterday') {
    const prev = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - 1, 12, 0, 0, 0);
    return toDateKey(prev);
  }

  // Match "15 Jan", "Fri 15 Jan", "15 Jan 2027", "Jan 15"
  const dayMonthMatch = /\b(\d{1,2})\s+([a-z]{3,9})(?:\s+(\d{4}))?\b/.exec(cleaned);
  if (dayMonthMatch) {
    const day = Number(dayMonthMatch[1]);
    const month = MONTH_INDEX[dayMonthMatch[2]];
    const year = dayMonthMatch[3] ? Number(dayMonthMatch[3]) : ref.getFullYear();
    if (month !== undefined && day >= 1 && day <= 31) {
      return toDateKey(new Date(year, month, day, 12, 0, 0, 0));
    }
  }

  const monthDayMatch = /\b([a-z]{3,9})\s+(\d{1,2})(?:\s+(\d{4}))?\b/.exec(cleaned);
  if (monthDayMatch) {
    const month = MONTH_INDEX[monthDayMatch[1]];
    const day = Number(monthDayMatch[2]);
    const year = monthDayMatch[3] ? Number(monthDayMatch[3]) : ref.getFullYear();
    if (month !== undefined && day >= 1 && day <= 31) {
      return toDateKey(new Date(year, month, day, 12, 0, 0, 0));
    }
  }

  // Bare weekday name (e.g. "Friday"): match inside the reference week
  const weekday = WEEKDAY_INDEX[cleaned];
  if (weekday !== undefined) {
    const weekDays = getWeekDaysForDate(referenceDateKey);
    const match = weekDays.find((wd) => parseDateKey(wd.dateKey).getDay() === weekday);
    if (match) return match.dateKey;
  }

  return null;
}
