"use client";

import { z } from "zod";
import { reportFailure, type InvoiceReport } from "./diagnostics";
import {
  type InvoiceGeneratorFormState,
  type LaskugeneraattoriRequest,
} from "./index";

const validationResponse = z.object({
  errors: z.array(
    z.tuple([
      z
        .array(
          z.union([
            z.tuple([z.literal("key"), z.string()]),
            z.tuple([z.literal("index"), z.string().regex(/^\d+$/)]),
          ]),
        )
        .catch([]),
      z.object({ message: z.string().min(1) }),
    ]),
  ),
});

type PriceMessage =
  | "Price required"
  | "Price format"
  | "Price ambiguous"
  | "Price precision"
  | "Price positive"
  | "Price too high";

export function priceSchema(t: (key: PriceMessage) => string) {
  return (
    z
      .string({ error: t("Price required") })
      .trim()
      .min(1, t("Price required"))
      .refine((value) => !value.startsWith("-"), t("Price positive"))
      .transform((value) => value.replace(",", "."))
      .pipe(z.string().regex(/^\d*(?:\.\d+)?$/, t("Price format")))
      .transform((value) => value.split("."))
      .refine(([, fraction = ""]) => /^0*$/.test(fraction.slice(2)), {
        message: t("Price precision"),
        abort: true,
      })
      // A single group such as 1,500 could also mean 1500 euros.
      .refine(
        ([euros, fraction]) =>
          fraction?.length !== 3 || !/^[1-9]\d{0,2}$/.test(euros),
        t("Price ambiguous"),
      )
      // Build exact cents as digits. Rust accepts positive i32 values.
      .transform(([euros, fraction = ""]) =>
        Number(euros + fraction.slice(0, 2).padEnd(2, "0")),
      )
      .pipe(
        z
          .number({ error: t("Price too high") })
          .positive(t("Price positive"))
          .max(2_147_483_647, t("Price too high")),
      )
  );
}

export async function SaveAction(
  baseUrl: string,
  t: (key: PriceMessage) => string,
  context: Pick<InvoiceReport, "locale" | "build"> | null,
  formData: FormData,
): Promise<InvoiceGeneratorFormState> {
  const products = formData.getAll("rows.product");
  const prices = formData.getAll("rows.unit_price");
  const parsed = priceSchema(t)
    .array()
    .safeParse(products.map((_, index) => prices[index]));
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      errors[`rows[${String(issue.path[0])}].unit_price`] = issue.message;
    }
    return { success: false, errors };
  }
  const rows = products.map((product, index) => ({
    product: product as string,
    unit_price: parsed.data[index],
  }));

  const attachments = formData.getAll("attachments") as File[];

  const json: LaskugeneraattoriRequest = {
    recipient_name: formData.get("recipient_name") as string,
    recipient_email: formData.get("recipient_email") as string,
    address: {
      street: formData.get("street_name") as string,
      city: formData.get("city") as string,
      zip: formData.get("zip") as string,
    },
    phone_number: formData.get("phone_number") as string,
    subject: formData.get("subject") as string,
    description: formData.get("description") as string,
    bank_account_number: formData.get("bank_account_number") as string,
    // An empty value means the CMS had no cost pools to offer: leave the field out entirely
    // rather than sending "", which the backend would reject as a malformed id
    cost_pool: (formData.get("cost_pool") as string | null) || undefined,
    rows,
    attachment_descriptions: formData.getAll(
      "attachment_descriptions",
    ) as string[],
  };
  const data = new FormData();
  data.append("data", JSON.stringify(json));
  attachments.forEach((attachment) => {
    data.append("attachments", attachment);
  });

  const start = performance.now();
  let status: number | null = null;
  let signal: AbortSignal | undefined;
  async function failed(
    category: InvoiceReport["category"],
    details: InvoiceGeneratorFormState = {},
  ) {
    const report = context
      ? await reportFailure(
          context,
          category,
          status,
          performance.now() - start,
          rows.length,
          attachments,
        )
      : undefined;
    return { ...details, success: false, report };
  }
  try {
    signal = AbortSignal.timeout(180_000);
    const res = await fetch(`${baseUrl}/invoices`, {
      method: "POST",
      body: data,
      signal,
    });
    // Only a created invoice confirms delivery. A redirect can end on a 200 HTML page.
    if (res.status === 201) return { success: true };

    status = res.status || null;
    if (status === 413) return failed("payload_too_large", { tooLarge: true });
    if (status === 429) return failed("rate_limited");
    if (status !== null && status >= 500) return failed("generator_error");

    const body: unknown = await res.json();
    const validation = validationResponse.safeParse(body);
    if (!validation.success) {
      const error = z.object({ error: z.string() }).safeParse(body);
      return status === 400 && error.success
        ? failed("validation_failed", { errorText: error.data.error })
        : failed("unexpected_response");
    }

    const errors: Record<string, string> = {};
    const generalErrors = [];
    for (const [path, detail] of validation.data.errors) {
      let key = "";
      for (const [type, value] of path) {
        if (type === "index") key += `[${value}]`;
        else if (value !== "data" || key) key += key ? `.${value}` : value;
      }
      if (key === "address.street") key = "street_name";
      key = key.replace(/^address\./, "");
      if (key === "rows" || formData.has(key.replace(/\[\d+\]/, ""))) {
        errors[key] = detail.message;
      } else {
        generalErrors.push(detail.message);
      }
    }
    return failed("validation_failed", {
      errors,
      errorText: generalErrors.join(" "),
    });
  } catch {
    // Network failures and non-JSON proxy responses must leave the form intact.
    return failed(
      signal?.aborted
        ? "request_timeout"
        : status === null
          ? "fetch_failed"
          : "unexpected_response",
    );
  }
}
