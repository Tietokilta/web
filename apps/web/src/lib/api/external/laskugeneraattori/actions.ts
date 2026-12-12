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

// Rust takes positive i32 cents. Only discard extra decimals if they are zero.
export function priceInCents(value: FormDataEntryValue | undefined) {
  if (typeof value !== "string") return undefined;
  const match = /^(\d*)(?:[.,](\d{0,2})0*)?$/.exec(value.trim());
  if (!match) return undefined;
  const cents = Number(match[1] + (match[2] ?? "").padEnd(2, "0"));
  return cents >= 1 && cents <= 2_147_483_647 ? cents : undefined;
}

export async function SaveAction(
  baseUrl: string,
  invalidPrice: string,
  currentState: unknown,
  formData: FormData,
): Promise<InvoiceGeneratorFormState> {
  const products = formData.getAll("rows.product");
  const prices = formData.getAll("rows.unit_price");
  const rows = [];
  for (const [index, product] of products.entries()) {
    const cents = priceInCents(prices[index]);
    if (cents === undefined) {
      return {
        success: false,
        errors: { [`rows[${index.toString()}].unit_price`]: invalidPrice },
      };
    }
    rows.push({ product: product as string, unit_price: cents });
  }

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
