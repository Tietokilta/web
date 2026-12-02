import { TZDate, tzOffset } from "@date-fns/tz";
import { format } from "date-fns";

const TIMEZONE = "Europe/Helsinki";
const WALL_TIME_FORMAT = "yyyy-MM-dd'T'HH:mm";
const WALL_TIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/**
 * A clock time in Finland as `YYYY-MM-DDTHH:mm`, which is also the value of a
 * datetime-local input. The van is in Finland, so the form and the calendar
 * show Finnish time whatever the visitor's own time zone is.
 */
export type WallTime = string;

function parts(wallTime: WallTime): number[] | null {
  const match = WALL_TIME_PATTERN.exec(wallTime);
  return match ? match.slice(1).map(Number) : null;
}

/**
 * The instant of a Finnish clock time, or null if there is no such time. Of the
 * hour that repeats when summer time ends, this is the later one. It does not
 * depend on the time zone of the machine it runs on, so the browser and the
 * server agree.
 */
export function wallTimeToDate(wallTime: WallTime): Date | null {
  const fields = parts(wallTime);
  if (!fields) return null;
  const [year, month, day, hour, minute] = fields;
  const asUtc = Date.UTC(year, month - 1, day, hour, minute);
  const at = (offsetMinutes: number) =>
    new Date(asUtc - offsetMinutes * 60_000);

  let date = at(tzOffset(TIMEZONE, new Date(asUtc)));
  // The offset was read up to three hours off, which matters next to a change
  date = at(tzOffset(TIMEZONE, date));
  // Dates like 31 February and the hour skipped when summer time starts come
  // out as another time
  return dateToWallTime(date) === wallTime ? date : null;
}

export function dateToWallTime(date: Date | string): WallTime {
  return format(new TZDate(new Date(date), TIMEZONE), WALL_TIME_FORMAT);
}

/**
 * The Finnish clock times a period covers, from the first to the last, for a
 * grid with one row per clock time. On the night summer time ends an hour
 * repeats, so a period can end at an earlier clock time than it starts at. A
 * period the clocks go back in covers that hour from its start to its end.
 */
export function wallTimeSpan(
  start: Date | string,
  end: Date | string,
): { start: WallTime; end: WallTime } {
  const from = new Date(start);
  const to = new Date(end);
  const span = { start: dateToWallTime(from), end: dateToWallTime(to) };
  const before = tzOffset(TIMEZONE, from);
  const turnedBack = before - tzOffset(TIMEZONE, to);
  if (!(turnedBack > 0)) return span;

  // The minute the clocks go back at
  let earlier = Math.floor(from.getTime() / 60_000);
  let later = Math.ceil(to.getTime() / 60_000);
  while (later - earlier > 1) {
    const middle = Math.floor((earlier + later) / 2);
    if (tzOffset(TIMEZONE, new Date(middle * 60_000)) === before) {
      earlier = middle;
    } else {
      later = middle;
    }
  }
  const change = later * 60_000;
  const repeatedStart = dateToWallTime(new Date(change));
  const repeatedEnd = dateToWallTime(new Date(change + turnedBack * 60_000));
  // A period that ends as the clocks go back has none of the hour's second run
  const repeats = change < to.getTime();

  return {
    start: repeats && repeatedStart < span.start ? repeatedStart : span.start,
    end: span.end > repeatedEnd ? span.end : repeatedEnd,
  };
}

/**
 * The same clock time in the browser's own time zone, for the calendar, which
 * draws in that zone like the events calendar does. In Finland that is the
 * time itself. Elsewhere the calendar still shows Finnish clock times, and one
 * can land an hour off only on a night when the visitor's own clocks change.
 */
export function wallTimeToGridDate(wallTime: WallTime): Date | null {
  const fields = parts(wallTime);
  if (!fields) return null;
  const [year, month, day, hour, minute] = fields;
  return new Date(year, month - 1, day, hour, minute);
}

export function gridDateToWallTime(date: Date): WallTime {
  return format(date, WALL_TIME_FORMAT);
}
