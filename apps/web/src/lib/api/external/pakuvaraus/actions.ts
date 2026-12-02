"use server";

import type {
  CreateReservation,
  OwnReservation,
} from "@tietokilta/pakuvaraus-client";
import { refresh } from "next/cache";
import { api, type BusySlot, fetchBusySlots, isEditKey } from ".";
import { wallTimeToDate } from "./time";

const fieldNames = [
  "full_name",
  "email",
  "phone_number",
  "address",
  "start",
  "end",
] as const;
export type FieldName = (typeof fieldNames)[number];

/** Keys of the `vanreservation.fieldError` and `.formError` messages. */
export type FieldError =
  | "required"
  | "tooLong"
  | "invalidEmail"
  | "invalidPhone"
  | "invalidTime"
  | "startInPast"
  | "endBeforeStart";
export type FormError = "overlap" | "validation" | "unknown";

export type ReservationFormState =
  | { ok: true; reservation: OwnReservation; email: string }
  | {
      ok: false;
      error: FormError;
      fieldErrors: Partial<Record<FieldName, FieldError>>;
    }
  | null;

type FieldErrors = Partial<Record<FieldName, FieldError>>;

const invalid = (
  fieldErrors: FieldErrors,
  error: FormError = "validation",
): ReservationFormState => ({ ok: false, error, fieldErrors });

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function parse(
  formData: FormData,
): { body: CreateReservation } | { fieldErrors: FieldErrors } {
  const fieldErrors: FieldErrors = {};
  const values = Object.fromEntries(
    fieldNames.map((name) => [name, text(formData, name)]),
  ) as Record<FieldName, string>;

  for (const name of fieldNames) {
    if (!values[name]) fieldErrors[name] = "required";
  }
  // The same limits as the API, so its English messages are not needed
  if (values.full_name.length > 512) fieldErrors.full_name = "tooLong";
  if (values.address.length > 128) fieldErrors.address = "tooLong";

  const start = wallTimeToDate(values.start);
  const end = wallTimeToDate(values.end);
  if (values.start && !start) fieldErrors.start = "invalidTime";
  if (values.end && !end) fieldErrors.end = "invalidTime";
  if (start && start.getTime() < Date.now()) fieldErrors.start = "startInPast";
  if (start && end && end <= start) fieldErrors.end = "endBeforeStart";

  if (!start || !end || Object.keys(fieldErrors).length > 0) {
    return { fieldErrors };
  }

  return {
    body: {
      full_name: values.full_name,
      email: values.email,
      phone_number: values.phone_number,
      address: values.address,
      start_time: start.toISOString(),
      end_time: end.toISOString(),
      internal: formData.get("internal") === "on",
      used_outside_finland: formData.get("used_outside_finland") === "on",
    },
  };
}

// The API rejects a field with a plain-text message that names it, such as
// "… into the target type: phone_number: invalid phone number at line 1 …"
const rejectedFields: Partial<Record<string, [FieldName, FieldError]>> = {
  full_name: ["full_name", "tooLong"],
  address: ["address", "tooLong"],
  email: ["email", "invalidEmail"],
  phone_number: ["phone_number", "invalidPhone"],
  start_time: ["start", "invalidTime"],
  end_time: ["end", "endBeforeStart"],
};

function rejection(message: string): ReservationFormState {
  const field = /target type: (\w+)/.exec(message)?.[1];
  const rejected = field ? rejectedFields[field] : undefined;
  return rejected
    ? invalid({ [rejected[0]]: rejected[1] })
    : invalid({}, "unknown");
}

/**
 * When the van is taken, for the calendar in the browser, which cannot call
 * the API itself. Null when the API cannot be reached.
 */
export async function getBusySlotsAction(): Promise<BusySlot[] | null> {
  const busySlots = await fetchBusySlots();
  return busySlots.ok ? busySlots.data : null;
}

export async function createReservationAction(
  _previous: ReservationFormState,
  formData: FormData,
): Promise<ReservationFormState> {
  const parsed = parse(formData);
  if ("fieldErrors" in parsed) return invalid(parsed.fieldErrors);
  if (!api) return invalid({}, "unknown");

  try {
    const { data, error, response } = await api.POST("/reservations", {
      body: parsed.body,
    });
    if (response.status === 409) return invalid({}, "overlap");
    if (response.status === 422 && typeof error === "string") {
      return rejection(error);
    }
    if (!data) return invalid({}, "unknown");

    return { ok: true, reservation: data, email: parsed.body.email };
  } catch (_) {
    return invalid({}, "unknown");
  }
}

export type CancelState = { ok: false } | null;

export async function cancelReservationAction(
  _previous: CancelState,
  formData: FormData,
): Promise<CancelState> {
  const editKey = text(formData, "editKey");
  if (!isEditKey(editKey) || !api) return { ok: false };

  try {
    const { data } = await api.POST("/reservations/{edit_key}/cancel", {
      params: { path: { edit_key: editKey } },
    });
    if (!data) return { ok: false };

    // The page shows the reservation again, now cancelled
    refresh();
    return null;
  } catch (_) {
    return { ok: false };
  }
}
