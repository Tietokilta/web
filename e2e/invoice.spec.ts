import { test, expect } from "@playwright/test";
import sharp from "sharp";
import {
  priceInCents,
  SaveAction,
} from "../apps/web/src/lib/api/external/laskugeneraattori/actions";
import { invoiceContainer } from "./containers";

test("invoice prices preserve exact cents and reject fractions of a cent", () => {
  for (let i = 1; i <= 1000; i++) {
    const cents = i * 7919;
    const price =
      Math.floor(cents / 100).toString() +
      (i % 2 ? "," : ".") +
      (cents % 100).toString().padStart(2, "0") +
      "0".repeat(i % 5);
    expect(priceInCents(price)).toBe(cents);
    expect(priceInCents(price + "1")).toBeUndefined();
  }
  expect(priceInCents(".01")).toBe(1);
  expect(priceInCents("21474836.47")).toBe(2147483647);
  for (const price of [
    undefined,
    "",
    "0",
    "-1",
    "1e2",
    "1.2.3",
    "1,2.3",
    "21474836.48",
    "9".repeat(400),
  ]) {
    expect(priceInCents(price)).toBeUndefined();
  }
});

test("the Rust invoice generator validates and accepts the form with a receipt", async () => {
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
      bank_account_number: "invalid",
      attachment_descriptions: "Kuitti",
    }))
      form.set(name, value);
    const png = await sharp({
      create: { width: 10, height: 10, channels: 3, background: "white" },
    })
      .png()
      .toBuffer();
    form.set("attachments", new File([new Uint8Array(png)], "kuitti.png"));
    for (const price of ["0,01", "1.230", "10"]) {
      form.append("rows.product", "Kahvi");
      form.append("rows.unit_price", price);
    }

    const submit = () => SaveAction(url, "Invalid price", null, form);
    expect((await submit()).errors?.bank_account_number).toBeTruthy();
    form.set("bank_account_number", "FI21 1234 5600 0007 85");
    expect(await submit()).toEqual({ success: true });
  } finally {
    await generator.stop();
  }
});
