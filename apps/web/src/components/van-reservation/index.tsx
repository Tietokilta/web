"use client";

import { Button, Card, Checkbox, Input } from "@tietokilta/ui";
import dynamic from "next/dynamic";
import Form from "next/form";
import { useParams } from "next/navigation";
import {
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
  startTransition,
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import type { Locale } from "@i18n/routing";
import { useIsAndroidFirefox } from "@lib/use-is-android-firefox";
import { formatDatetimeYear } from "@lib/utils";
import type { BusySlot } from "../../lib/api/external/pakuvaraus";
import {
  createReservationAction,
  getBusySlotsAction,
  type FieldError,
  type FieldName,
  type ReservationFormState,
} from "../../lib/api/external/pakuvaraus/actions";
import {
  type WallTime,
  wallTimeToDate,
} from "../../lib/api/external/pakuvaraus/time";
import { NextIntlClientProvider, useTranslations } from "../../locales/client";
import { locales, type Messages } from "../../locales/index";
import {
  slotBorderStyles,
  slotColors,
  slotLabels,
} from "./availability-calendar";

// The calendar depends on the current time and is only used with a pointer, so
// it is left out of the server-rendered page
const AvailabilityCalendar = dynamic(() => import("./availability-calendar"), {
  ssr: false,
});

type SuccessState = Extract<ReservationFormState, { ok: true }>;

/**
 * Whether a new reservation would overlap an existing one that blocks it. A
 * guild reservation may overlap members' own reservations.
 */
function overlapsBusySlot(
  busySlots: BusySlot[],
  start: WallTime,
  end: WallTime,
  internal: boolean,
): boolean {
  const from = wallTimeToDate(start);
  const to = wallTimeToDate(end);
  if (!from || !to || to <= from) return false;

  return busySlots.some(
    (slot) =>
      !(internal && !slot.internal) &&
      new Date(slot.start) < to &&
      from < new Date(slot.end),
  );
}

function Field({
  label,
  name,
  error,
  ...inputProps
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  name: FieldName;
  error?: FieldError;
}) {
  const t = useTranslations("vanreservation.fieldError");
  const id = useId();
  const errorId = useId();

  return (
    <div>
      <label className="block" htmlFor={id}>
        {label}
      </label>
      <Input
        id={id}
        name={name}
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        {...inputProps}
      />
      {error ? (
        <p id={errorId} className="text-sm text-danger-600">
          {t(error)}
        </p>
      ) : null}
    </div>
  );
}

function CheckboxRow({
  name,
  children,
  ...inputProps
}: InputHTMLAttributes<HTMLInputElement> & { children: ReactNode }) {
  const id = useId();
  return (
    <div className="flex items-start gap-2">
      <Checkbox id={id} name={name} className="mt-1" {...inputProps} />
      <label htmlFor={id}>{children}</label>
    </div>
  );
}

function Legend({ busySlots }: { busySlots: BusySlot[] }) {
  const t = useTranslations("vanreservation");
  const hasGuild = busySlots.some((slot) => slot.approved && slot.internal);
  const kinds = [
    "reserved",
    "pending",
    ...(hasGuild ? (["guild"] as const) : []),
    "selection",
  ] as const;

  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {kinds.map((kind) => (
        <li key={kind} className="flex items-center gap-2">
          <span
            aria-hidden
            className="size-4 rounded-sm border border-gray-900"
            style={{
              backgroundColor: slotColors[kind],
              borderStyle: slotBorderStyles[kind],
            }}
          />
          {/* The calendar's own label is short enough for a week column */}
          {kind === "pending" ? t("Pending approval") : t(slotLabels[kind])}
        </li>
      ))}
    </ul>
  );
}

function RequestSent({
  state,
  locale,
  onReset,
}: {
  state: SuccessState;
  locale: Locale;
  onReset: () => void;
}) {
  const t = useTranslations("vanreservation");
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <Card className="space-y-4" data-request-sent>
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="font-mono text-2xl focus-visible:outline-none"
      >
        {t("Request sent")}
      </h2>
      <p className="font-mono">
        {formatDatetimeYear(state.reservation.start_time, locale)} –{" "}
        {formatDatetimeYear(state.reservation.end_time, locale)}
      </p>
      <p>
        {t("requestSentDescription", {
          id: String(state.reservation.id),
          email: state.email,
        })}
      </p>
      <Button type="button" variant="secondary" onClick={onReset}>
        {t("Make another reservation")}
      </Button>
    </Card>
  );
}

function loadBusySlots(onLoaded: (busySlots: BusySlot[] | null) => void) {
  getBusySlotsAction().then(onLoaded, () => {
    onLoaded(null);
  });
}

function VanReservationContent({ locale }: { locale: Locale }) {
  const t = useTranslations("vanreservation");
  // Undefined while loading, null when loading failed
  const [busySlots, setBusySlots] = useState<BusySlot[] | null>();
  const [state, formAction, pending] = useActionState(
    async (previous: ReservationFormState, formData: FormData) => {
      const result = await createReservationAction(previous, formData);
      // An accepted request is a new reservation, and a rejected one may mean
      // that the calendar was out of date
      loadBusySlots(setBusySlots);
      return result;
    },
    null,
  );
  const [start, setStart] = useState<WallTime>("");
  const [end, setEnd] = useState<WallTime>("");
  const [internal, setInternal] = useState(false);
  const [dismissed, setDismissed] = useState<ReservationFormState>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const isAndroidFirefox = useIsAndroidFirefox();

  // The requested time is now a reservation in the calendar
  const [handled, setHandled] = useState(state);
  if (state !== handled) {
    setHandled(state);
    if (state?.ok) {
      setStart("");
      setEnd("");
      setInternal(false);
    }
  }

  useEffect(() => {
    loadBusySlots(setBusySlots);
  }, []);

  useEffect(() => {
    if (!state || state.ok) return;
    const invalidField =
      formRef.current?.querySelector<HTMLElement>("[aria-invalid]");
    if (invalidField) invalidField.focus();
    else document.querySelector("[data-form-status]")?.scrollIntoView();
  }, [state]);

  // Submitting through `action` would clear the fields when the request is rejected
  // https://github.com/facebook/react/issues/29034#issuecomment-2143595195
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => {
      formAction(formData);
    });
  };

  const errors = state && !state.ok ? state.fieldErrors : {};
  const sent = state?.ok && state !== dismissed ? state : null;
  const overlaps =
    busySlots != null && overlapsBusySlot(busySlots, start, end, internal);

  return (
    <div className="not-prose w-full max-w-prose space-y-6">
      <section className="space-y-2">
        <h2 className="font-mono text-2xl">{t("Availability")}</h2>
        {busySlots ? (
          <>
            <p className="text-sm">
              {t("selectHelp")} {t("timezoneNote")}
            </p>
            <div className="h-160">
              <AvailabilityCalendar
                busySlots={busySlots}
                selection={start && end ? { start, end } : null}
                onSelect={(selection) => {
                  setStart(selection.start);
                  setEnd(selection.end);
                }}
              />
            </div>
            <Legend busySlots={busySlots} />
          </>
        ) : (
          <p aria-live="polite">
            {busySlots === null ? t("availabilityFailed") : t("Loading")}{" "}
            {t("timezoneNote")}
          </p>
        )}
      </section>

      {sent ? (
        <RequestSent
          state={sent}
          locale={locale}
          onReset={() => {
            setDismissed(sent);
          }}
        />
      ) : (
        <Form
          className="space-y-4 overflow-x-clip rounded-md border-2 border-gray-900 p-4 py-6 shadow-solid md:px-6 md:py-8"
          ref={formRef}
          noValidate={isAndroidFirefox}
          onSubmit={handleSubmit}
          // `action` is a required prop anyway
          action={() => undefined}
        >
          <fieldset className="space-y-4">
            <legend className="mb-2 font-mono text-2xl">
              {t("Reservation time")}
            </legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label={t("Starts")}
                name="start"
                type="datetime-local"
                value={start}
                onChange={(event) => {
                  setStart(event.target.value);
                }}
                error={errors.start}
              />
              <Field
                label={t("Ends")}
                name="end"
                type="datetime-local"
                min={start || undefined}
                value={end}
                onChange={(event) => {
                  setEnd(event.target.value);
                }}
                error={errors.end}
              />
            </div>
            {overlaps ? (
              <p aria-live="polite" className="text-sm text-danger-600">
                {t("overlapWarning")}
              </p>
            ) : null}
            <CheckboxRow
              name="internal"
              checked={internal}
              onChange={(event) => {
                setInternal(event.target.checked);
              }}
            >
              {t("internal")}
              <span className="block text-sm text-gray-700">
                {t("internalHelp")}
              </span>
            </CheckboxRow>
            <CheckboxRow name="used_outside_finland">
              {t("usedOutsideFinland")}
            </CheckboxRow>
          </fieldset>

          <fieldset className="space-y-4">
            <legend className="mb-2 font-mono text-2xl">
              {t("Your details")}
            </legend>
            <Field
              label={t("Full name")}
              name="full_name"
              placeholder="Teemu Teekkari"
              autoComplete="name"
              maxLength={512}
              error={errors.full_name}
            />
            <Field
              label={t("Email")}
              name="email"
              type="email"
              placeholder="teemu.teekkari@aalto.fi"
              autoComplete="email"
              error={errors.email}
            />
            <Field
              label={t("Phone number")}
              name="phone_number"
              type="tel"
              placeholder="+358451234567"
              autoComplete="tel"
              error={errors.phone_number}
            />
            <Field
              label={t("Address")}
              name="address"
              placeholder="Konemiehentie 2, 02150 Espoo"
              autoComplete="street-address"
              maxLength={128}
              error={errors.address}
            />
          </fieldset>

          <div>
            <Button
              className="w-full max-w-sm"
              type="submit"
              disabled={pending}
            >
              {t("Submit")}
            </Button>
            {state && !state.ok ? (
              <p
                data-form-status
                aria-live="polite"
                className="mt-2 text-danger-600"
              >
                {t(`formError.${state.error}`)}
              </p>
            ) : null}
          </div>
        </Form>
      )}
    </div>
  );
}

export function VanReservationForm() {
  const params = useParams<{ locale: Locale }>();
  const locale = params.locale;
  const messages = locales[locale] as Messages;

  return (
    <NextIntlClientProvider
      locale={locale}
      messages={messages}
      timeZone="Europe/Helsinki"
    >
      <VanReservationContent locale={locale} />
    </NextIntlClientProvider>
  );
}
