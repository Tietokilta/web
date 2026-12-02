import {
  createPakuvarausClient,
  type OwnReservation,
} from "@tietokilta/pakuvaraus-client";
import { env } from "../../../../env";
import { type ApiResponse, err, ok } from "../helpers";
import { dateToWallTime, wallTimeToDate } from "./time";

// The API allows no cross-origin requests, so it is only called from the server.
// Null when PAKUVARAUS_URL is not set: then every request here fails
export const api = env.PAKUVARAUS_URL
  ? createPakuvarausClient({ baseUrl: env.PAKUVARAUS_URL })
  : null;

/** A time when the van is taken. */
export interface BusySlot {
  start: string;
  end: string;
  /** Reserved for guild use, which members' own reservations may not overlap. */
  internal: boolean;
  /** False while the request waits for an admin; it blocks the time already. */
  approved: boolean;
}

/** When today started in Finland. */
function startOfToday(): Date {
  const now = new Date();
  const midnight = `${dateToWallTime(now).slice(0, "yyyy-MM-dd".length)}T00:00`;
  return wallTimeToDate(midnight) ?? now;
}

/**
 * The calendar's only source of availability: the reservations that end today
 * or later. Earlier ones are left out, since nobody can reserve the past and
 * the list would otherwise grow for ever. To read availability from somewhere
 * else, such as an iCal feed, return the same slots from here.
 *
 * Not cached: a cached list is served once more after it expires, so the first
 * visitor after a quiet day would see that day's old reservations.
 */
export const fetchBusySlots = async (): Promise<ApiResponse<BusySlot[]>> => {
  if (!api) return err("pakuvaraus-fetch-fail");
  try {
    const { data } = await api.GET("/reservations", {
      params: { query: { from: startOfToday().toISOString() } },
      cache: "no-store",
    });
    if (!data) return err("pakuvaraus-fetch-fail");

    return ok(
      data.map((item) => ({
        start: item.start_time,
        end: item.end_time,
        internal: item.internal,
        approved: item.approved,
      })),
    );
  } catch (_) {
    return err("pakuvaraus-fetch-fail");
  }
};

/**
 * Whether the key could be one from a confirmation email. Anything else, such
 * as `..`, would make a request to another address than the reservation's.
 */
export const isEditKey = (editKey: string): boolean => /^[\w-]+$/.test(editKey);

export const getReservation = async (
  editKey: string,
): Promise<ApiResponse<OwnReservation>> => {
  if (!isEditKey(editKey)) return err("pakuvaraus-reservation-not-found");
  if (!api) return err("pakuvaraus-fetch-fail");
  try {
    const { data, response } = await api.GET("/reservations/{edit_key}", {
      params: { path: { edit_key: editKey } },
      cache: "no-store",
    });
    if (response.status === 404) return err("pakuvaraus-reservation-not-found");
    if (!data) return err("pakuvaraus-fetch-fail");

    return ok(data);
  } catch (_) {
    return err("pakuvaraus-fetch-fail");
  }
};
