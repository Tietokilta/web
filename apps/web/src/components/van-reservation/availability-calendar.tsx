"use client";

import "../../custom-pages/event-calendar.css";
import {
  format,
  getDay,
  isSameDay,
  startOfDay,
  startOfHour,
  startOfWeek,
} from "date-fns";
import { enUS } from "date-fns/locale/en-US";
import { fi } from "date-fns/locale/fi";
import { useState } from "react";
import {
  Calendar,
  type Formats,
  type SlotInfo,
  type View,
  Views,
  dateFnsLocalizer,
} from "react-big-calendar";
import type { BusySlot } from "../../lib/api/external/pakuvaraus";
import {
  dateToWallTime,
  gridDateToWallTime,
  type WallTime,
  wallTimeSpan,
  wallTimeToGridDate,
} from "../../lib/api/external/pakuvaraus/time";
import { useLocale, useTranslations } from "../../locales/client";

type SlotKind = "reserved" | "guild" | "pending" | "selection";

interface CalendarSlot {
  start: Date;
  end: Date;
  title: string;
  resource: SlotKind;
}

export interface Selection {
  start: WallTime;
  end: WallTime;
}

export const slotColors: Record<SlotKind, string> = {
  reserved: "var(--color-danger-300)",
  guild: "var(--color-warning-400)",
  pending: "var(--color-secondary-300)",
  selection: "var(--color-primary-500)",
};

/** Colour alone does not tell a pending slot from a confirmed one for everyone. */
export const slotBorderStyles: Record<SlotKind, "solid" | "dashed"> = {
  reserved: "solid",
  guild: "solid",
  pending: "dashed",
  selection: "solid",
};

export const slotLabels = {
  reserved: "Reserved",
  guild: "Guild use",
  pending: "Pending",
  selection: "Your selection",
} as const satisfies Record<SlotKind, string>;

/** A pending request shows as pending whoever it is for: nothing is confirmed yet. */
function slotKind(slot: BusySlot): SlotKind {
  if (!slot.approved) return "pending";
  return slot.internal ? "guild" : "reserved";
}

const STEP_MINUTES = 30;
const MINUTE = 60_000;

// The same localizer as the events calendar has, with weeks from Monday
const localizer = dateFnsLocalizer({
  format,
  startOfWeek: (date: Date) => startOfWeek(date, { weekStartsOn: 1 }),
  getDay,
  locales: { en: enUS, fi },
});

const scrollToTime = new Date(1970, 0, 1, 8);

// The calendar is given Finnish clock times as times of the browser's own zone
function toGridDate(wallTime: WallTime): Date {
  return wallTimeToGridDate(wallTime) ?? new Date(wallTime);
}

/** The next half hour, or the time itself when it is one. */
function roundUpToStep(date: Date): Date {
  const hour = startOfHour(date).getTime();
  const step = STEP_MINUTES * MINUTE;
  return new Date(hour + Math.ceil((date.getTime() - hour) / step) * step);
}

const isMidnight = (date: Date) =>
  date.getTime() === startOfDay(date).getTime();

/**
 * The end to give the calendar for an event. The calendar counts an event that
 * ends at midnight into the next day as well and draws a stub of it there, so
 * such an event is ended a millisecond earlier. Not one that also starts at
 * midnight: the calendar shows it above the days it covers, where it has no
 * stub, and only if both its ends are whole days.
 */
const eventEnd = (start: Date, end: Date): Date =>
  isMidnight(end) && !isMidnight(start) ? new Date(end.getTime() - 1) : end;

// Rounded up to the minute, which shows the midnight that `eventEnd` took away
const time = (date: Date) =>
  format(new Date(Math.ceil(date.getTime() / MINUTE) * MINUTE), "HH:mm");

const formats: Formats = {
  timeGutterFormat: "HH:mm",
  eventTimeRangeFormat: ({ start, end }) => `${time(start)} – ${time(end)}`,
  eventTimeRangeStartFormat: ({ start }) => `${time(start)} –`,
  eventTimeRangeEndFormat: ({ end }) => `– ${time(end)}`,
  selectRangeFormat: ({ start, end }) => `${time(start)} – ${time(end)}`,
};

export default function AvailabilityCalendar({
  busySlots,
  selection,
  onSelect,
}: {
  busySlots: BusySlot[];
  selection: Selection | null;
  onSelect: (selection: Selection) => void;
}) {
  const t = useTranslations("vanreservation");
  const tCalendar = useTranslations("calendar");
  const locale = useLocale();

  const [now] = useState(() => toGridDate(dateToWallTime(new Date())));
  const [view, setView] = useState<View>(() =>
    window.matchMedia("(min-width: 40rem)").matches ? Views.WEEK : Views.DAY,
  );
  const [date, setDate] = useState(now);
  // The start that a click picked. The next click picks the end, on any day
  const [anchor, setAnchor] = useState<WallTime | null>(null);

  // Show the selection when it changes, such as when it is typed into the fields
  const selectionStart = selection ? wallTimeToGridDate(selection.start) : null;
  const selectionEnd = selection ? wallTimeToGridDate(selection.end) : null;
  const [shownStart, setShownStart] = useState(selection?.start);
  if (selection?.start !== shownStart) {
    setShownStart(selection?.start);
    if (selectionStart) setDate(selectionStart);
  }

  const events: CalendarSlot[] = busySlots.map((slot) => {
    const kind = slotKind(slot);
    const span = wallTimeSpan(slot.start, slot.end);
    const start = toGridDate(span.start);
    const end = toGridDate(span.end);
    return {
      start,
      end: eventEnd(start, end),
      title: t(slotLabels[kind]),
      resource: kind,
    };
  });
  if (selectionStart && selectionEnd && selectionStart < selectionEnd) {
    events.push({
      start: selectionStart,
      end: eventEnd(selectionStart, selectionEnd),
      title: t(slotLabels.selection),
      resource: "selection",
    });
  }

  const handleSelectSlot = ({ start, end, action }: SlotInfo) => {
    // A time picked at the end of a day ends a millisecond before midnight
    const to = roundUpToStep(end);
    // A day may start at a midnight that has passed
    const from = start < now ? roundUpToStep(now) : start;
    if (from >= to) return;
    const picked = {
      start: gridDateToWallTime(from),
      end: gridDateToWallTime(to),
    };
    // Dragging stays within a day, so a reservation of several days is two
    // clicks: one for the start and one for the end
    const clicked = action !== "select";
    const endsSelection =
      clicked &&
      anchor !== null &&
      anchor === selection?.start &&
      picked.end > anchor;
    setAnchor(clicked && !endsSelection ? picked.start : null);
    onSelect(endsSelection ? { start: anchor, end: picked.end } : picked);
  };

  const unavailable = {
    style: { backgroundColor: "var(--greyed-date-color)" },
  };

  return (
    <Calendar<CalendarSlot>
      localizer={localizer}
      culture={locale}
      formats={formats}
      messages={{
        week: tCalendar("Week"),
        day: tCalendar("Day"),
        month: tCalendar("Month"),
        previous: tCalendar("Previous"),
        next: tCalendar("Next"),
        today: tCalendar("Today"),
      }}
      views={[Views.MONTH, Views.WEEK, Views.DAY]}
      view={view}
      onView={setView}
      date={date}
      onNavigate={setDate}
      getNow={() => now}
      step={STEP_MINUTES}
      timeslots={2}
      scrollToTime={scrollToTime}
      showMultiDayTimes
      popup
      events={events}
      eventPropGetter={(event) => ({
        style: {
          backgroundColor: slotColors[event.resource],
          borderColor: "var(--color-gray-900)",
          borderStyle: slotBorderStyles[event.resource],
          cursor: "default",
          // A week column is narrow, and the label should fit on one line
          fontSize: "0.75rem",
        },
      })}
      slotPropGetter={(slot) => (slot < now ? unavailable : {})}
      dayPropGetter={(day) =>
        view === Views.MONTH && day < now && !isSameDay(day, now)
          ? unavailable
          : {}
      }
      selectable
      onSelecting={({ end }) => end > now}
      onSelectSlot={handleSelectSlot}
    />
  );
}
