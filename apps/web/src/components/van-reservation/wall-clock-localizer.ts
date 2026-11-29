import { TZDate } from "@date-fns/tz";
import { format, getDay, startOfWeek } from "date-fns";
import { enUS } from "date-fns/locale/en-US";
import { fi } from "date-fns/locale/fi";
import {
  type DateLocalizer,
  type Formats,
  dateFnsLocalizer,
} from "react-big-calendar";

/**
 * A localizer for a grid of clock times that are not the browser's own.
 *
 * react-big-calendar counts days and hours in the browser's time zone, where
 * one night a year has no 02:30 and another has two. A clock time of another
 * zone that falls in such an hour would have no row or two. Here a clock time
 * is a Date whose UTC fields hold it (see `wallTimeToGridDate`), and all the
 * counting is in UTC, where every day has the same 24 hours.
 */

type Unit = NonNullable<Parameters<DateLocalizer["diff"]>[2]>;

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const lengths: Partial<Record<Unit, number>> = {
  milliseconds: 1,
  seconds: 1000,
  minutes: MINUTE,
  hours: 60 * MINUTE,
  day: DAY,
  week: 7 * DAY,
};
const years = { year: 1, decade: 10, century: 100 } as const;

const isMidnight = (date: Date) => date.getTime() % DAY === 0;

const locales = { en: enUS, fi };

function formatGridDate(date: Date, pattern: string, culture?: string): string {
  const locale = locales[culture as keyof typeof locales];
  return format(new TZDate(date, "UTC"), pattern, { locale });
}

function startOf(date: Date, unit?: Unit, firstOfWeek = 0): Date {
  // The library also asks for the start of a missing date, and expects no error
  const time = new Date(date).getTime();
  switch (unit) {
    case undefined:
      return new Date(time);
    case "week": {
      const day = startOf(date, "day");
      const daysIn = (day.getUTCDay() - firstOfWeek + 7) % 7;
      return new Date(day.getTime() - daysIn * DAY);
    }
    case "month":
      return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth()));
    case "year":
    case "decade":
    case "century": {
      const year = date.getUTCFullYear();
      return new Date(Date.UTC(year - (year % years[unit]), 0));
    }
    default: {
      const length = lengths[unit] ?? 1;
      return new Date(Math.floor(time / length) * length);
    }
  }
}

function add(date: Date, amount: number, unit: Unit): Date {
  const length = lengths[unit];
  if (length) return new Date(date.getTime() + amount * length);

  const months = amount * (unit === "month" ? 1 : 12 * years[unit as "year"]);
  const first = new Date(date);
  first.setUTCDate(1);
  first.setUTCMonth(first.getUTCMonth() + months);
  // 31 January plus a month is the last day of February
  const lastDay = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
  ).getUTCDate();
  first.setUTCDate(Math.min(date.getUTCDate(), lastDay));
  return first;
}

const endOf = (date: Date, unit: Unit, firstOfWeek?: number): Date =>
  new Date(add(startOf(date, unit, firstOfWeek), 1, unit).getTime() - 1);

const compare =
  (holds: (a: number, b: number) => boolean) =>
  (a: Date, b: Date, unit?: Unit): boolean =>
    holds(startOf(a, unit).getTime(), startOf(b, unit).getTime());
const eq = compare((a, b) => a === b);
const neq = compare((a, b) => a !== b);
const lt = compare((a, b) => a < b);
const lte = compare((a, b) => a <= b);
const gt = compare((a, b) => a > b);
const gte = compare((a, b) => a >= b);

function diff(a: Date, b: Date, unit: Unit = "milliseconds"): number {
  const length = lengths[unit];
  if (!length) throw new TypeError(`No fixed length: ${unit}`);
  const between = startOf(a, unit).getTime() - startOf(b, unit).getTime();
  return Math.round(Math.abs(between) / length);
}

function range(start: Date, end: Date, unit: Unit = "day"): Date[] {
  const dates = [];
  for (let date = start; lte(date, end, unit); date = add(date, 1, unit)) {
    dates.push(date);
  }
  return dates;
}

interface WeekStart {
  startOfWeek: () => number;
}
const firstVisibleDay = (date: Date, { startOfWeek: weekStart }: WeekStart) =>
  startOf(startOf(date, "month"), "week", weekStart());
const lastVisibleDay = (date: Date, { startOfWeek: weekStart }: WeekStart) =>
  endOf(endOf(date, "month"), "week", weekStart());

interface Span {
  start: Date;
  end: Date;
  allDay?: boolean;
}

/** Every method of the localizer that counts with dates, counted in UTC. */
const arithmetic = {
  startOf,
  endOf,
  add,
  eq,
  neq,
  lt,
  lte,
  gt,
  gte,
  diff,
  range,
  min: (...dates: Date[]) => new Date(Math.min(...dates.map(Number))),
  max: (...dates: Date[]) => new Date(Math.max(...dates.map(Number))),
  inRange: (date: Date, from: Date, to: Date, unit: Unit = "day") =>
    gte(date, from, unit) && lte(date, to, unit),
  ceil: (date: Date, unit?: Unit) => {
    const floor = startOf(date, unit);
    return !unit || floor.getTime() === date.getTime()
      ? floor
      : add(floor, 1, unit);
  },
  /** The day of `date` at the time of day of `time`. */
  merge: (date: Date, time: Date) =>
    new Date(
      startOf(date, "day").getTime() +
        (time.getTime() - startOf(time, "day").getTime()),
    ),
  firstVisibleDay,
  lastVisibleDay,
  visibleDays: (date: Date, weekStart: WeekStart) =>
    range(firstVisibleDay(date, weekStart), lastVisibleDay(date, weekStart)),
  getSlotDate: (date: Date, minutesFromMidnight: number, offset: number) =>
    add(startOf(date, "day"), minutesFromMidnight + offset, "minutes"),
  getTimezoneOffset: () => 0,
  getDstOffset: () => 0,
  getTotalMin: (start: Date, end: Date) => diff(start, end, "minutes"),
  getMinutesFromMidnight: (date: Date) =>
    diff(startOf(date, "day"), date, "minutes"),
  continuesPrior: (start: Date, first: Date) => lt(start, first, "day"),
  continuesAfter: (start: Date, end: Date, last: Date) =>
    eq(start, end, "minutes")
      ? gte(end, last, "minutes")
      : gt(end, last, "minutes"),
  isSameDate: (a: Date, b: Date) => eq(a, b, "day"),
  startAndEndAreDateOnly: (start: Date, end: Date) =>
    isMidnight(start) && isMidnight(end),
} satisfies Partial<DateLocalizer>;

const daySpan = ({ start, end }: Span) => diff(start, end, "day");

// The library calls these three with other arguments than its types say, or
// has no type for them at all
const untyped = {
  daySpan: (start: Date, end: Date) => daySpan({ start, end }),
  // Earlier days first, then longer events, then all-day ones, then by time
  sortEvents: ({ evtA, evtB }: { evtA: Span; evtB: Span }) =>
    startOf(evtA.start, "day").getTime() -
      startOf(evtB.start, "day").getTime() ||
    daySpan(evtB) - daySpan(evtA) ||
    Number(!!evtB.allDay) - Number(!!evtA.allDay) ||
    evtA.start.getTime() - evtB.start.getTime() ||
    evtA.end.getTime() - evtB.end.getTime(),
  inEventRange: ({ event, range: shown }: { event: Span; range: Span }) => {
    const day = startOf(event.start, "day");
    // An event without a length that ends as the range starts is still in it
    const endsAfterStart = neq(day, event.end, "minutes")
      ? gt(event.end, shown.start, "minutes")
      : gte(event.end, shown.start, "minutes");
    return lte(day, shown.end, "day") && endsAfterStart;
  },
};

export const wallClockLocalizer: DateLocalizer = Object.assign(
  dateFnsLocalizer({
    format: (date: Date, pattern: string, options?: { locale?: typeof fi }) =>
      format(new TZDate(date, "UTC"), pattern, options),
    startOfWeek: (date: Date) => startOfWeek(date, { weekStartsOn: 1 }),
    getDay,
    locales,
  }),
  arithmetic,
  untyped,
);

/**
 * The end to give the calendar for an event. The calendar counts an event that
 * ends at midnight into the next day as well and draws a stub of it there, so
 * such an event is ended a millisecond earlier. Not one that also starts at
 * midnight: the calendar shows it above the days it covers, where it has no
 * stub, and only if both its ends are whole days.
 */
export const eventEnd = ({ start, end }: Span): Date =>
  isMidnight(end) && !isMidnight(start) ? new Date(end.getTime() - 1) : end;

// Rounded up to the minute, which shows the midnight that `eventEnd` took away
const time = (date: Date) =>
  formatGridDate(
    new Date(Math.ceil(date.getTime() / MINUTE) * MINUTE),
    "HH:mm",
  );

export const wallClockFormats: Formats = {
  timeGutterFormat: "HH:mm",
  eventTimeRangeFormat: ({ start, end }) => `${time(start)} – ${time(end)}`,
  eventTimeRangeStartFormat: ({ start }) => `${time(start)} –`,
  eventTimeRangeEndFormat: ({ end }) => `– ${time(end)}`,
  selectRangeFormat: ({ start, end }) => `${time(start)} – ${time(end)}`,
  // The library's own compares the months in the browser's zone
  dayRangeHeaderFormat: ({ start, end }, culture) =>
    `${formatGridDate(start, "MMMM dd", culture)} – ${formatGridDate(
      end,
      eq(start, end, "month") ? "dd" : "MMMM dd",
      culture,
    )}`,
};
