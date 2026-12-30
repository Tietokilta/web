"use client";

import { Button, Checkbox, FileIcon, Input, Textarea } from "@tietokilta/ui";
import Form from "next/form";
import { useParams } from "next/navigation";
import {
  type InputHTMLAttributes,
  type ReactNode,
  useActionState,
  useEffect,
  useState,
  startTransition,
  type FormEvent,
  useRef,
  useId,
} from "react";
import { requestFormReset } from "react-dom";
import { toast } from "sonner";
import type { Locale } from "@i18n/routing";
import { useIsAndroidFirefox } from "@lib/use-is-android-firefox";
import type { CostPool } from "@payload-types";
import { env } from "../../env";
import {
  priceSchema,
  SaveAction,
} from "../../lib/api/external/laskugeneraattori/actions";
import type { InvoiceReport } from "../../lib/api/external/laskugeneraattori/diagnostics";
import { type InvoiceGeneratorFormState } from "../../lib/api/external/laskugeneraattori/index";
import {
  NextIntlClientProvider,
  useLocale,
  useTranslations,
} from "../../locales/client";
import { locales, type Messages } from "../../locales/index";
import { compressReceipt } from "./compress-receipt";

const MAX_PAYLOAD_SIZE = 24 * 1024 * 1024; // 24MB in bytes

interface GenericFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  unit?: string;
  name: string;
}

function InputLabel({ name, htmlId }: { name: string; htmlId: string }) {
  return (
    <label className="block w-auto" htmlFor={htmlId}>
      {name}
    </label>
  );
}

function InputRow({
  id,
  type,
  unit,
  label,
  name,
  ...restProps
}: GenericFieldProps) {
  const htmlId = id ?? `inputfield.${name}`;
  return (
    <div>
      <InputLabel name={label} htmlId={htmlId} />
      <span className="flex">
        <Input id={htmlId} type={type ?? "text"} name={name} {...restProps} />
        {unit ? <span className="ml-1 translate-y-1">{unit}</span> : null}
      </span>
    </div>
  );
}

function TextAreaInputRow({
  placeholder,
  label,
  name,
  maxLength,
  required,
  id,
}: GenericFieldProps) {
  const htmlId = id ?? `inputfield.${name}`;
  const compact = name === "attachment_descriptions";

  return (
    <div>
      <InputLabel name={label} htmlId={htmlId} />
      <Textarea
        className={compact ? "mb-2 field-sizing-content min-h-11" : undefined}
        rows={compact ? 1 : undefined}
        id={htmlId}
        name={name}
        placeholder={placeholder}
        maxLength={maxLength}
        required={required}
      />
    </div>
  );
}

// The cost pools are maintained in the CMS and fetched server-side, so adding or renaming a
// toimikunta needs no deploy of either this app or laskugeneraattori
function CostPoolRow({ costPools }: { costPools: CostPool[] }) {
  const t = useTranslations("invoicegenerator");
  const htmlId = useId();
  const helpId = useId();

  // Without a list there is nothing to pick from. Leave the field out rather than blocking the
  // form: the invoice is filed without a cost pool and the backend books it against an account
  // that does not exist, which the treasurer picks up on.
  if (costPools.length === 0) return null;

  return (
    <div>
      <InputLabel name={t("Cost pool")} htmlId={htmlId} />
      <select
        aria-describedby={helpId}
        className="flex h-10 w-full rounded-md border-2 border-gray-900 bg-gray-100 px-3 py-2 text-sm ring-offset-gray-800 focus-visible:ring-2 focus-visible:ring-gray-600 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
        defaultValue=""
        id={htmlId}
        name="cost_pool"
        required
      >
        <option disabled value="">
          {t("Cost pool placeholder")}
        </option>
        {costPools.map((costPool) => (
          <option key={costPool.id} value={costPool.id}>
            {costPool.name}
          </option>
        ))}
      </select>
      <p className="text-sm text-gray-700" id={helpId}>
        {t("Cost pool help")}
      </p>
    </div>
  );
}

function ErrorDetails({ report }: { report: InvoiceReport }) {
  const t = useTranslations("invoicegenerator");
  const [copy, setCopy] = useState<"copied" | "manual">();
  const manual = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (copy === "manual") manual.current?.focus();
    if (copy !== "copied") return undefined;
    const timer = setTimeout(() => setCopy(undefined), 3000);
    return () => clearTimeout(timer);
  }, [copy]);

  const status = report.status ? ` (HTTP ${report.status})` : "";
  const connection = t(report.online ? "Report online" : "Report offline");
  const engine = report.chromiumMajor
    ? ` (Chromium ${report.chromiumMajor})`
    : "";
  const os = [report.os, report.osMajor].filter(Boolean).join(" ");
  const text = [
    `${t("Error ID")}: ${report.id}`,
    `${t("Report time")}: ${report.time}`,
    `${t("Report error")}: ${report.category}${status}, ${report.durationMs} ms, ${connection}`,
    `${t("Report version")}: ${report.build} (${report.locale})`,
    `${t("Report device")}: ${report.browser}${engine}, ${os}`,
    `${t("Report rows")}: ${report.rows}`,
    `${t("Report files")}: ${report.attachmentCount} (${report.totalKiB} KiB)`,
    ...report.attachments.map(({ format, sizeKiB, firstByte }) => {
      const file = `${format.toUpperCase()} ${sizeKiB} KiB`;
      if (firstByte === "unchecked") return file;
      return `${file}, ${t(firstByte === "read" ? "Read succeeded" : "Read failed")}`;
    }),
  ].join("\n");

  async function copyDetails() {
    try {
      await navigator.clipboard.writeText(text);
      setCopy("copied");
    } catch {
      setCopy("manual");
    }
  }
  return (
    <div className="not-prose mt-3 space-y-2 text-sm">
      <div>
        {t("Error ID")}{" "}
        <code className="select-all">{report.id.slice(0, 8)}</code>
      </div>
      <p>{t("Error help")}</p>
      <button
        type="button"
        className="cursor-pointer underline underline-offset-2"
        onClick={() => void copyDetails()}
      >
        {t("Copy error details")}
      </button>
      <output className="ml-2">{copy === "copied" ? t("Copied") : null}</output>
      {copy === "manual" ? (
        <label className="block">
          {t("Copy manually")}
          <textarea
            ref={manual}
            readOnly
            value={text}
            rows={6}
            onFocus={(event) => event.currentTarget.select()}
            className="block w-full rounded-md border p-2 font-mono text-xs"
          />
        </label>
      ) : null}
    </div>
  );
}

function SubmitButton({
  pending,
  formState,
}: {
  pending: boolean;
  formState: InvoiceGeneratorFormState | null;
}) {
  const t = useTranslations("invoicegenerator");

  const errors = formState?.errors;
  const hasFieldErrors = errors && Object.keys(errors).length > 0;

  useEffect(() => {
    if (formState?.success === true) toast.success(t("Sent invoice"));
  }, [formState, t]);

  return (
    <div>
      <Button
        className="w-full max-w-sm"
        type="submit"
        disabled={pending}
        aria-live="polite"
      >
        {pending ? t("Sending invoice") : t("Submit")}
      </Button>
      {!pending &&
      formState?.success === false &&
      (!hasFieldErrors || formState.errorText) ? (
        <>
          <p data-form-status aria-live="polite" className="block text-red-600">
            {formState.tooLarge
              ? t("Too large")
              : formState.report?.category === "rate_limited"
                ? t("Rate limited")
                : formState.errorText || t("Submission failed")}
          </p>
          {formState.report && !formState.tooLarge ? (
            <ErrorDetails key={formState.report.id} report={formState.report} />
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function DeleteButton({
  onClick,
  disabled,
}: {
  onClick: () => void;
  disabled: boolean;
}) {
  const t = useTranslations("invoicegenerator");
  return (
    <Button
      className="my-8"
      onClick={onClick}
      type="button"
      disabled={disabled}
    >
      {t("Remove")}
    </Button>
  );
}

function InputRowArray({
  Row,
  label,
  itemLabel,
  name,
  state,
  minimumRows,
}: {
  Row: ({
    state,
    index,
  }: {
    state: InvoiceGeneratorFormState | null;
    index: number;
  }) => ReactNode;
  label: string;
  itemLabel: string;
  name: string;
  state: InvoiceGeneratorFormState | null;
  minimumRows?: 1 | 0;
}) {
  const [rows, setRows] = useState<number[]>(minimumRows === 1 ? [0] : []);
  const [counter, setCounter] = useState<number>(1);
  const htmlId = `inputRowArray.${name}`;
  const t = useTranslations("invoicegenerator");

  function addRow() {
    setRows([...rows, counter]);
    setCounter(counter + 1);
  }

  return (
    <div>
      <label htmlFor={htmlId}>
        <h2>{label}</h2>
      </label>
      <fieldset id={htmlId} name={name} className="min-w-0">
        <div>
          {rows.map((row, index) => {
            const attachment = name === "attachments";
            const remove = () => setRows(rows.filter((other) => other !== row));
            const heading = itemLabel + " " + (index + 1).toString();
            return (
              <div
                key={row}
                id={`${htmlId}.${index.toString()}`}
                className={attachment ? "mb-5" : undefined}
              >
                {attachment ? (
                  <div className="flex items-center justify-between">
                    <h3 className="my-0!">{heading}</h3>
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-11 px-2 text-danger-700"
                      aria-label={t("Remove") + " " + heading}
                      onClick={remove}
                    >
                      {t("Remove")}
                    </Button>
                  </div>
                ) : (
                  <h3>{heading}</h3>
                )}
                <Row state={state} index={index} />
                {!attachment ? (
                  <DeleteButton
                    disabled={rows.length === minimumRows}
                    onClick={remove}
                  />
                ) : null}
              </div>
            );
          })}
        </div>
        <Button type="button" className="mt-2" onClick={addRow}>
          {t("Add")}
        </Button>
      </fieldset>
    </div>
  );
}

function ErrorMessageBlock({
  children,
  elementName,
  formState,
  message: override,
}: {
  children: ReactNode;
  elementName: string;
  formState: InvoiceGeneratorFormState | null;
  message?: string;
}) {
  const message = override ?? formState?.errors?.[elementName];
  return (
    <div>
      {children}
      {message ? (
        <span
          id={`${elementName}-error`}
          aria-live="polite"
          className="block text-red-600"
        >
          {message}
        </span>
      ) : null}
    </div>
  );
}

function InvoiceItem({
  state,
  index,
}: {
  state: InvoiceGeneratorFormState | null;
  index: number;
}) {
  const t = useTranslations("invoicegenerator");

  const priceId = `rows[${index.toString()}].unit_price`;
  const locale = useLocale();
  // Edits supersede the last submit error until a new submission completes.
  const [feedback, setFeedback] = useState<{
    state: typeof state;
    message: string;
  }>();
  const message =
    feedback?.state === state ? feedback.message : state?.errors?.[priceId];
  return (
    <fieldset className="flex">
      <span className="mr-1 w-3/5 grow">
        <ErrorMessageBlock
          elementName={`rows[${index.toString()}].product`}
          formState={state}
        >
          <InputRow
            label={t("Product")}
            name="rows.product"
            placeholder="Alepa-kuitti"
            id={`rows[${index.toString()}].product`}
            maxLength={128}
            required
          />
        </ErrorMessageBlock>
      </span>
      <span className="mr-1 w-2/5 grow">
        <ErrorMessageBlock
          elementName={priceId}
          formState={state}
          message={message}
        >
          <InputRow
            label={t("Unit price")}
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            name="rows.unit_price"
            id={priceId}
            aria-required="true"
            aria-invalid={Boolean(message)}
            aria-describedby={message ? `${priceId}-error` : undefined}
            onChange={() => setFeedback({ state, message: "" })}
            onBlur={({ currentTarget }) => {
              const price = priceSchema(t).safeParse(currentTarget.value);
              if (!price.success) {
                setFeedback({ state, message: price.error.issues[0].message });
                return;
              }
              currentTarget.value = (price.data / 100).toLocaleString(locale, {
                useGrouping: false,
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              });
            }}
            unit="€"
          />
        </ErrorMessageBlock>
      </span>
    </fieldset>
  );
}

function ReceiptPreview({ file, fileId }: { file: File; fileId: string }) {
  const locale = useLocale();
  const t = useTranslations("invoicegenerator");
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (!image.current) return undefined;
    const url = URL.createObjectURL(file);
    image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const size =
    file.size >= 1_000_000
      ? `${number.format(file.size / 1_000_000)} MB`
      : file.size >= 1000
        ? `${number.format(file.size / 1000)} kB`
        : `${file.size} B`;

  return (
    <div className="not-prose flex items-center gap-3 rounded-md border-2 border-gray-900 bg-gray-100 px-3 py-2 text-sm peer-focus-visible:ring-2 peer-focus-visible:ring-gray-600 peer-focus-visible:ring-offset-2">
      {/\.(jpe?g|png|gif)$/i.test(file.name) ? (
        // oxlint-disable-next-line next/no-img-element -- local blob, never uploaded for optimization
        <img
          ref={image}
          alt=""
          className="size-10 shrink-0 rounded-sm object-contain"
        />
      ) : (
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center text-gray-700"
        >
          <FileIcon className="size-6" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium" aria-hidden="true">
          {file.name}
        </div>
        <span className="text-xs text-gray-700">{size}</span>
      </div>
      <Button
        asChild
        variant="outline"
        className="relative z-20 h-11 cursor-pointer px-3"
      >
        <label htmlFor={fileId}>{t("Change file")}</label>
      </Button>
    </div>
  );
}

function AttachmentRow({
  state,
  index,
}: {
  state: InvoiceGeneratorFormState | null;
  index: number;
}) {
  const t = useTranslations("invoicegenerator");
  const fileId = useId();
  const fileKey = `attachments[${index.toString()}]`;
  const row = useRef<HTMLFieldSetElement>(null);
  const [selection, setSelection] = useState<File | "checking">();
  const checking = selection === "checking";
  const receipt = checking ? undefined : selection;
  useEffect(() => {
    const form = row.current?.form;
    const clear = () => setSelection(undefined);
    form?.addEventListener("reset", clear);
    return () => form?.removeEventListener("reset", clear);
  }, []);
  const [feedback, setFeedback] = useState<{
    state: typeof state;
    message: string;
  }>();
  const message =
    feedback?.state === state ? feedback.message : state?.errors?.[fileKey];

  async function checkReceipt(input: HTMLInputElement) {
    const file = input.files?.[0];
    function report(error: string, result?: "checking" | File) {
      // A replacement may finish decoding before the previous selection.
      if (input.files?.[0] !== file) return;
      if (result instanceof File && result !== file) {
        // The preview, size check, diagnostics and upload all use the same file.
        const files = new DataTransfer();
        files.items.add(result);
        input.files = files.files;
      }
      input.setCustomValidity(
        result === "checking" ? t("Checking attachment") : error,
      );
      setSelection(error ? undefined : (result ?? file));
      setFeedback({ state, message: error });
    }

    if (!file) return report("");
    if (!file.size) return report(t("Empty attachment"));
    if (!/\.(jpe?g|png|gif|svg|pdf)$/i.test(file.name))
      return report(t("Unsupported attachment"));
    if (
      /\.(pdf|svg)$/i.test(file.name) ||
      typeof createImageBitmap !== "function"
    )
      return report("");

    report("", "checking");
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(file);
    } catch {
      return report(t("Unreadable image"));
    }
    try {
      return report("", await compressReceipt(file, bitmap));
    } catch {
      // If encoding or replacing the selection fails, keep the validated original.
      return report("");
    } finally {
      bitmap.close();
    }
  }

  return (
    <fieldset ref={row} className="min-w-0">
      <ErrorMessageBlock
        elementName={`attachment_descriptions[${index.toString()}]`}
        formState={state}
      >
        <TextAreaInputRow
          label={t("Description")}
          id={`attachment_descriptions[${index.toString()}]`}
          name="attachment_descriptions"
          maxLength={512}
          required
        />
      </ErrorMessageBlock>
      <ErrorMessageBlock
        elementName={fileId}
        formState={state}
        message={message}
      >
        <InputLabel name={t("Attachment")} htmlId={fileId} />
        <div className="relative">
          <Input
            className={
              receipt
                ? "peer absolute inset-0 z-10 h-full cursor-pointer opacity-0"
                : undefined
            }
            id={fileId}
            data-field={fileKey}
            name="attachments"
            type="file"
            accept=".jpg,.jpeg,.png,.gif,.svg,.pdf"
            aria-invalid={message ? true : undefined}
            aria-describedby={
              checking
                ? `${fileId}-status`
                : message
                  ? `${fileId}-error`
                  : undefined
            }
            onInvalid={(event) => {
              if (event.currentTarget.validity.valueMissing)
                setFeedback({ state, message: t("Missing attachment") });
            }}
            onChange={(event) => void checkReceipt(event.currentTarget)}
            required
          />
          {receipt ? <ReceiptPreview file={receipt} fileId={fileId} /> : null}
        </div>
        {checking ? (
          <output id={`${fileId}-status`} className="text-sm text-gray-700">
            {t("Checking attachment")}
          </output>
        ) : null}
      </ErrorMessageBlock>
    </fieldset>
  );
}

type InvoiceProps = { costPools: CostPool[]; build: string };
function InvoiceGeneratorContent({ costPools, build }: InvoiceProps) {
  const t = useTranslations("invoicegenerator");
  const locale = useLocale();
  const [state, formAction, pending] = useActionState(
    (_previous: InvoiceGeneratorFormState | null, form: FormData) =>
      SaveAction(
        env.NEXT_PUBLIC_LASKUGENERAATTORI_URL,
        t,
        { build, locale },
        form,
      ),
    null,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const isAndroidFirefox = useIsAndroidFirefox();

  // Form submission handler that doesn't reset the form
  // https://github.com/facebook/react/issues/29034#issuecomment-2143595195
  const handleSubmit = (event: FormEvent) => {
    if (!(event.target instanceof HTMLFormElement))
      throw new Error("Form submission event target is not a form element");

    event.preventDefault();
    // Android Firefox skips native form validation.
    const invalidReceipt = Array.from(
      event.target.querySelectorAll<HTMLInputElement>(
        'input[name="attachments"]',
      ),
    ).find((input) => !input.checkValidity());
    if (invalidReceipt) {
      invalidReceipt.focus();
      return;
    }
    const formData = new FormData(event.target);

    const payloadSize = calculateFormDataSize(formData);

    if (payloadSize > MAX_PAYLOAD_SIZE) {
      toast.error(t("Too large"));
      return;
    }

    startTransition(() => {
      formAction(formData);
    });
  };

  const calculateFormDataSize = (formData: FormData): number => {
    let totalSize = 0;

    formData.forEach((value, key) => {
      // Add size of the key
      totalSize += new Blob([key]).size;

      if (value instanceof File) {
        // Add file size
        totalSize += value.size;
      } else {
        // Add string value size
        totalSize += new Blob([value]).size;
      }
    });
    return totalSize;
  };

  useEffect(() => {
    const errorFields = state?.errors ? Object.keys(state.errors) : [];
    if (errorFields.length !== 0) {
      const key = CSS.escape(errorFields[0]);
      const inputWithError = formRef.current?.querySelector<HTMLElement>(
        `[name="${key}"], [id="${key}"], [data-field="${key}"]`,
      );
      inputWithError?.scrollIntoView({ block: "center" });
      inputWithError?.focus({ preventScroll: true });
      if (inputWithError && document.activeElement === inputWithError) return;
    }
    formRef.current
      ?.querySelector("[data-form-status]")
      ?.scrollIntoView({ block: "center" });

    // Reset form on success (because it is not done automatically with handleSubmit)
    if (state?.success && formRef.current) {
      requestFormReset(formRef.current);
    }
  }, [state]);

  return (
    <Form
      className="w-full max-w-prose space-y-4 overflow-x-clip rounded-md border-2 border-gray-900 p-4 py-6 shadow-solid md:px-6 md:py-8"
      ref={formRef}
      noValidate={isAndroidFirefox}
      // Use `onSubmit` instead of `action` to prevent form reset
      onSubmit={handleSubmit}
      // `action` is a required prop anyway
      action={() => undefined}
    >
      <label htmlFor="recipient-info">
        <h2>{t("Invoicer information")}</h2>
      </label>

      <fieldset id="recipient-info">
        <ErrorMessageBlock elementName="recipient_name" formState={state}>
          <InputRow
            label={t("Invoicer name")}
            name="recipient_name"
            placeholder="Teemu Teekkari"
            autoComplete="name"
            maxLength={128}
            required
          />
        </ErrorMessageBlock>
        <ErrorMessageBlock elementName="recipient_email" formState={state}>
          <InputRow
            label={t("Invoicer email")}
            maxLength={128}
            placeholder="teemu.teekkari@aalto.fi"
            name="recipient_email"
            type="email"
            required
          />
        </ErrorMessageBlock>
        <ErrorMessageBlock elementName="phone_number" formState={state}>
          <InputRow
            label={t("Phone number")}
            name="phone_number"
            placeholder="+358451234567"
            type="tel"
            maxLength={32}
            autoComplete="tel"
            required
          />
        </ErrorMessageBlock>
      </fieldset>
      <label htmlFor="address-set">
        <h2>{t("Address")}</h2>
      </label>
      <fieldset id="address-set">
        <ErrorMessageBlock elementName="street_name" formState={state}>
          <InputRow
            label={t("Street name")}
            name="street_name"
            placeholder="Konemiehentie 2"
            maxLength={128}
            required
          />
        </ErrorMessageBlock>
        <ErrorMessageBlock elementName="city" formState={state}>
          <InputRow
            label={t("City")}
            name="city"
            placeholder="Espoo"
            maxLength={128}
            required
          />
        </ErrorMessageBlock>
        <ErrorMessageBlock elementName="zip" formState={state}>
          <InputRow
            label={t("Postal code")}
            name="zip"
            placeholder="02150"
            maxLength={128}
            required
          />
        </ErrorMessageBlock>
      </fieldset>
      <ErrorMessageBlock elementName="subject" formState={state}>
        <InputRow
          label={t("Subject")}
          name="subject"
          maxLength={128}
          required
        />
      </ErrorMessageBlock>
      <ErrorMessageBlock elementName="description" formState={state}>
        <TextAreaInputRow
          label={t("Description")}
          name="description"
          maxLength={4096}
          required
        />
      </ErrorMessageBlock>
      <ErrorMessageBlock elementName="cost_pool" formState={state}>
        <CostPoolRow costPools={costPools} />
      </ErrorMessageBlock>
      <ErrorMessageBlock elementName="bank_account_number" formState={state}>
        {/* MDN: cc-number: A credit card number or other number identifying a payment method, such as an account number. */}
        <InputRow
          label={t("Bank account number")}
          name="bank_account_number"
          placeholder="FI2112345600000785"
          maxLength={128}
          required
        />
      </ErrorMessageBlock>
      <ErrorMessageBlock elementName="rows" formState={state}>
        <InputRowArray
          label={t("Items")}
          itemLabel={t("Receipt/Product")}
          name="rows"
          state={state}
          Row={InvoiceItem}
          minimumRows={1}
        />
      </ErrorMessageBlock>
      <InputRowArray
        label={t("Attachments")}
        itemLabel={t("Attachment")}
        name="attachments"
        state={state}
        Row={AttachmentRow}
      />
      <div className="flex">
        <InputLabel name={t("Confirmation")} htmlId="confirmation-checkbox" />
        <Checkbox id="confirmation-checkbox" className="my-auto" required />
      </div>
      <fieldset>
        <SubmitButton formState={state} pending={pending} />
      </fieldset>
    </Form>
  );
}

export function InvoiceGeneratorForm(props: InvoiceProps) {
  const params = useParams<{ locale: Locale }>();
  const locale = params.locale;
  const messages = locales[locale] as Messages;

  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <InvoiceGeneratorContent {...props} />
    </NextIntlClientProvider>
  );
}
