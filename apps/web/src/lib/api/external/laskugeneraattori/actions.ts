"use client";

import { z } from "zod";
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
      .refine(
        ([, fraction]) => !fraction || fraction.length <= 2,
        t("Price precision"),
      )
      // Build exact cents as digits. Rust accepts positive i32 values.
      .transform(([euros, fraction = ""]) =>
        Number(euros + fraction.padEnd(2, "0")),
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
  currentState: unknown,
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

  try {
    const res = await fetch(`${baseUrl}/invoices`, {
      method: "POST",
      body: data,
      signal: AbortSignal.timeout(180_000),
    });
    // Only a created invoice confirms delivery. A redirect can end on a 200 HTML page.
    if (res.status === 201) return { success: true };

    if (res.status === 413) return { success: false, tooLarge: true };

    const body: unknown = await res.json();
    const validation = validationResponse.safeParse(body);
    if (!validation.success) {
      const error = z.object({ error: z.string() }).safeParse(body);
      return {
        success: false,
        errorText: res.status === 400 ? error.data?.error : undefined,
      };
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
    return { success: false, errors, errorText: generalErrors.join(" ") };
  } catch {
    // Network failures and non-JSON proxy responses must leave the form intact.
    return { success: false };
  }
}
