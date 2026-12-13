import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import sharp from "sharp";
import {
  priceSchema,
  SaveAction,
} from "../apps/web/src/lib/api/external/laskugeneraattori/actions";
import { invoiceContainer } from "./containers";

test("invoice prices preserve exact cents and reject fractions of a cent", () => {
  const schema = priceSchema((key) => key);
  for (let i = 1; i <= 1000; i++) {
    const cents = i * 7919;
    const price =
      Math.floor(cents / 100).toString() +
      (i % 2 ? "," : ".") +
      (cents % 100).toString().padStart(2, "0");
    expect(schema.parse(price)).toBe(cents);
    expect(schema.parse(price + "00")).toBe(cents);
    expect(schema.safeParse(price + "001").success).toBe(false);
  }
  expect(schema.parse(".01")).toBe(1);
  expect(schema.parse(" 1,2 ")).toBe(120);
  expect(schema.parse("0,500")).toBe(50);
  expect(schema.parse("1234.560")).toBe(123456);
  expect(schema.parse("21474836.47")).toBe(2147483647);
  for (const [message, inputs] of Object.entries({
    "Price required": [undefined, "", "  "],
    "Price positive": ["0", "-1", "0,00"],
    "Price format": [
      "1e2",
      "1.2.3",
      "1,2.3",
      "1 000",
      "1 250,50",
      "12,50 €",
      "€2",
      ".",
      "1,",
    ],
    "Price ambiguous": ["1,000", "1,500", "1.500", "1.230"],
    "Price precision": ["1.001", "12,345", "12.0001"],
    "Price too high": ["21474836.48", "9".repeat(400)],
  })) {
    for (const input of inputs) {
      expect(
        schema.safeParse(input).error?.issues.map((issue) => issue.message),
      ).toEqual([message]);
    }
  }
});

const invoiceTest = test.extend<{ invoice: { url: string; form: FormData } }>({
  // oxlint-disable-next-line no-empty-pattern
  invoice: async ({}, use) => {
    const generator = await invoiceContainer().start();
    try {
      const url = `http://${generator.getHost()}:${generator.getMappedPort(3000)}`;
      const form = new FormData();
      for (const [name, value] of Object.entries({
        recipient_name: "Test User",
        recipient_email: "test@example.com",
        phone_number: "+358401234567",
        street_name: "Test Street 1",
        city: "Espoo",
        zip: "02150",
        subject: "Kahvi ☕",
        description: "Test receipt",
        bank_account_number: "FI21 1234 5600 0007 85",
        attachment_descriptions: "Kuitti",
      }))
        form.set(name, value);
      for (const price of ["0,01", "1.23", "10"]) {
        form.append("rows.product", "Kahvi");
        form.append("rows.unit_price", price);
      }

      await use({ url, form });
    } finally {
      await generator.stop();
    }
  },
});

invoiceTest(
  "the invoice form handles Rust receipt responses",
  async ({ invoice: { url, form } }) => {
    const submit = (receipt: File) => {
      form.set("attachments", receipt);
      return SaveAction(url, (key) => key, null, form);
    };
    const image = sharp({
      create: { width: 10, height: 10, channels: 3, background: "white" },
    });
    const png = new File(
      [new Uint8Array(await image.png().toBuffer())],
      "kuitti.png",
    );
    const iban = form.get("bank_account_number") as string;
    form.set("bank_account_number", "invalid");
    expect((await submit(png)).errors?.bank_account_number).toBeTruthy();
    form.set("bank_account_number", iban);

    expect(await submit(png)).toEqual({ success: true });
    const webp = new File(
      [new Uint8Array(await image.webp().toBuffer())],
      "kuitti.webp",
    );
    expect(await submit(webp)).toMatchObject({
      success: false,
      errorText: expect.stringContaining("kuitti.webp"),
    });
    for (const receipt of [
      new File(["broken"], "broken.JPG"),
      new File([], "empty.png"),
    ]) {
      expect((await submit(receipt)).success, receipt.name).toBe(false);
    }

    const pdf = await readFile(new URL("./receipt.pdf", import.meta.url));
    for (const receipt of [
      new File([new Uint8Array(await image.jpeg().toBuffer())], "kuitti.JPG"),
      new File([new Uint8Array(pdf)], "kuitti.pdf"),
    ]) {
      expect(await submit(receipt), receipt.name).toEqual({ success: true });
    }
  },
);

invoiceTest(
  "an unreadable PDF must not count as a successful invoice",
  async ({ invoice: { url, form } }) => {
    form.set("attachments", new File(["not a pdf"], "broken.pdf"));
    const result = await SaveAction(url, (key) => key, null, form);
    test.fail(
      true,
      "The pinned generator returns 201 and silently omits this receipt.",
    );
    expect(result.success).toBe(false);
  },
);
