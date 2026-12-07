"use client";

import "../../custom-pages/event-calendar.css";
import {
  addDays,
  format,
  isSameDay,
  isSameMonth,
  startOfDay,
  startOfHour,
} from "date-fns";
import { useEffect, useRef, useState } from "react";
import {
  Calendar,
  type Formats,
  type SlotInfo,
  type View,
  Views,
} from "react-big-calendar";
import type { BusySlot } from "../../lib/api/external/pakuvaraus";
import {
  dateToWallTime,
  gridDateToWallTime,
  type WallTime,
  wallTimeSpan,
  wallTimeToGridDate,
} from "../../lib/api/external/pakuvaraus/time";
import { cn } from "../../lib/utils";
import { useLocale, useTranslations } from "../../locales/client";
import {
  WeekHeader,
  calendarFormats,
  calendarLocalizer,
} from "../calendar-config";

type SlotKind = "reserved" | "guild" | "pending" | "selection";

interface CalendarSlot {
  start: Date;
  end: Date;
  title: string;
  resource: SlotKind;
  /** A drag across days, drawn like the calendar's own drag within a day. */
  dragging?: boolean;
}

const dragStyle = {
  backgroundColor: "rgba(0, 0, 0, 0.5)",
  color: "white",
  border: "none",
  borderRadius: 0,
  cursor: "default",
  fontSize: "0.75rem",
};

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

interface Range {
  start: Date;
  end: Date;
}

interface Pointer {
  clientX: number;
  pageY: number;
}

/** The index of the week view's day column at x, the nearest one past the ends. */
const columnAt = (columns: Element[], x: number) =>
  Math.max(
    0,
    columns.filter((column) => column.getBoundingClientRect().left <= x)
      .length - 1,
  );

/**
 * The calendar keeps a drag within the day it starts on, and gives the half
 * hours from where it started to the pointer's height there. When the pointer
 * is over another day, the range goes from the start to that day instead,
 * like a click on the start and another on the end. Null while it is not.
 */
function acrossDays(
  { start, end }: Range,
  columns: Element[],
  origin: Pointer,
  pointer: Pointer,
): Range | null {
  const days =
    columnAt(columns, pointer.clientX) - columnAt(columns, origin.clientX);
  if (days === 0) return null;
  const step = STEP_MINUTES * MINUTE;
  const lastSlot = new Date(end.getTime() - step);
  const down = pointer.pageY >= origin.pageY;
  const first = down ? start : lastSlot;
  const reached = addDays(down ? lastSlot : start, days);
  return days > 0
    ? { start: first, end: new Date(reached.getTime() + step) }
    : { start: reached, end: new Date(first.getTime() + step) };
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
  ...calendarFormats,
  timeGutterFormat: "HH:mm",
  eventTimeRangeFormat: ({ start, end }) => `${time(start)} – ${time(end)}`,
  eventTimeRangeStartFormat: ({ start }) => `${time(start)} –`,
  eventTimeRangeEndFormat: ({ end }) => `– ${time(end)}`,
  selectRangeFormat: ({ start, end }) => `${time(start)} – ${time(end)}`,
};

// The calendar is as narrow as the page's text, and the toolbar's usual Finnish
// labels are too long to fit on one line with its buttons
const finnishFormats: Formats = {
  ...formats,
  monthHeaderFormat: "LLLL yyyy",
  dayHeaderFormat: "cccccc d.M.",
  dayRangeHeaderFormat: ({ start, end }) =>
    `${format(start, isSameMonth(start, end) ? "d." : "d.M.")}–${format(end, "d.M.")}`,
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
  // Null with no drag going on. A drag replaces the selection, and one that has
  // left its day is drawn in place of the calendar's own
  const [dragging, setDragging] = useState<{ across: Range | null } | null>(
    null,
  );
  const container = useRef<HTMLDivElement>(null);
  const drag = useRef<{ origin: Pointer; pointer: Pointer; range?: Range }>(
    null,
  );

  // A drag ends wherever the button is let go. The calendar then selects, unless
  // Escape cancelled the drag
  const isDragging = dragging !== null;
  useEffect(() => {
    const end = (event: PointerEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        if (drag.current) drag.current.range = undefined;
      }
      setDragging(null);
    };
    if (isDragging) {
      window.addEventListener("pointerup", end);
      window.addEventListener("keydown", end);
    }
    return () => {
      window.removeEventListener("pointerup", end);
      window.removeEventListener("keydown", end);
    };
  }, [isDragging]);

  const draggedAcrossDays = () => {
    const { origin, pointer, range } = drag.current ?? {};
    if (!origin || !pointer || !range) return null;
    const columns = container.current?.querySelectorAll(
      ".rbc-time-content .rbc-day-slot",
    );
    return acrossDays(range, [...(columns ?? [])], origin, pointer);
  };
  const trackPointer = (event: React.PointerEvent) => {
    const pointer = { clientX: event.clientX, pageY: event.pageY };
    if (event.type === "pointerdown") {
      drag.current = { origin: pointer, pointer };
    } else if (drag.current) {
      drag.current.pointer = pointer;
    }
    // A move with no button down follows a drag that ended or was cancelled
    setDragging(
      event.buttons && drag.current?.range
        ? { across: draggedAcrossDays() }
        : null,
    );
  };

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
  const shown = dragging
    ? { start: dragging.across?.start, end: dragging.across?.end }
    : { start: selectionStart, end: selectionEnd };
  if (shown.start && shown.end && shown.start < shown.end) {
    events.push({
      start: shown.start,
      end: eventEnd(shown.start, shown.end),
      title: dragging ? "" : t(slotLabels.selection),
      resource: "selection",
      dragging: Boolean(dragging),
    });
  }

  const handleSelectSlot = (slotInfo: SlotInfo) => {
    const { start, end } =
      (slotInfo.action === "select" && draggedAcrossDays()) || slotInfo;
    const { action } = slotInfo;
    drag.current = null;
    setDragging(null);
    // A time picked at the end of a day ends a millisecond before midnight
    const to = roundUpToStep(end);
    // A day may start at a midnight that has passed
    const from = start < now ? roundUpToStep(now) : start;
    if (from >= to) return;
    const picked = {
      start: gridDateToWallTime(from),
      end: gridDateToWallTime(to),
    };
    // A click picks the start, and the next one the end on any day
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
    <div
      ref={container}
      onPointerDownCapture={trackPointer}
      onPointerMoveCapture={trackPointer}
      className={cn(
        "h-full",
        // A smaller toolbar with narrower buttons, so it fits on one line with
        // room to spare for the longest labels, such as "marraskuu 2026".
        // Important, as the calendar's stylesheet is outside Tailwind's layers
        "[&_.rbc-toolbar]:text-sm! [&_.rbc-toolbar_button]:px-2!",
        // The drag is drawn as the selection, over the days it covers
        dragging?.across && "[&_.rbc-slot-selection]:hidden",
      )}
    >
      <Calendar<CalendarSlot>
        localizer={calendarLocalizer}
        culture={locale}
        formats={locale === "fi" ? finnishFormats : formats}
        components={{ week: { header: WeekHeader } }}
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
          className: event.dragging
            ? cn(
                // As large as the calendar's own drag label. Important, as the
                // calendar's stylesheet is outside Tailwind's layers
                "[&_.rbc-event-label]:[font-size:inherit]!",
                // The end of a drag across days is at the bottom of its last
                // day, which may be scrolled far below the day's top
                "[&.rbc-event-continues-earlier:not(.rbc-event-continues-later)_.rbc-event-label]:order-1",
              )
            : undefined,
          style: event.dragging
            ? dragStyle
            : {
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
        onSelecting={(range) => {
          if (range.end <= now) return false;
          if (drag.current) drag.current.range = range;
          setDragging({ across: draggedAcrossDays() });
          return true;
        }}
        onSelectSlot={handleSelectSlot}
      />
    </div>
  );
}
