"use client";

import { format, getDay, startOfWeek } from "date-fns";
import { enUS } from "date-fns/locale/en-US";
import { fi } from "date-fns/locale/fi";
import {
  type Formats,
  type HeaderProps,
  dateFnsLocalizer,
} from "react-big-calendar";

// Shared localizer for both calendars, with weeks starting on Monday
export const calendarLocalizer = dateFnsLocalizer({
  format,
  startOfWeek: (date: Date) => startOfWeek(date, { weekStartsOn: 1 }),
  getDay,
  locales: { en: enUS, fi },
});

// date-fns's Finnish `abbreviated` weekdays mix lengths and dots
// ("maan.", "torst.", "la"), whereas `short` is the standard "ma".."su".
export const calendarFormats: Formats = {
  weekdayFormat: (date, culture, localizer) =>
    localizer?.format(
      date,
      culture?.startsWith("fi") ? "cccccc" : "ccc",
      culture,
    ) ?? "",
};

/** Stacks the day of month over the weekday so narrow week columns do not clip. */
export function WeekHeader({ date, localizer }: HeaderProps) {
  return (
    <span className="flex flex-col items-center py-0.5 leading-tight">
      <span>{localizer.format(date, "dateFormat")}</span>{" "}
      <span>{localizer.format(date, "weekdayFormat")}</span>
    </span>
  );
}
