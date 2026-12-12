import { randomUUID } from "node:crypto";
import type { APIRequestContext, Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import { event } from "./ilmomasiina";

const snacks = ["Apple", "Pear"];
const drinks = ["Coffee", "Tea"];

test("the signup form shows the queue position after saving", async ({
  page,
  request,
}) => {
  const slug = await createEvent(request);
  // Reserve the only place before the visitor opens the form.
  const quota = await getQuota(request, slug);
  const reservation = await request.post(
    process.env.E2E_ILMO_URL + "/api/signups",
    {
      data: { quotaId: quota.id },
    },
  );
  expect(reservation.ok()).toBe(true);

  await beginSignup(page, slug);
  await page.getByLabel("Nickname").fill("Käpy");
  await page.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(page.getByText("Sign up saved!")).toBeVisible();
  await page.reload();
  await expect(page.getByText("You are in queue at position 1.")).toBeVisible();
  await expect(page.getByLabel("Nickname")).toHaveValue("Käpy");
});

for (const [initial, edited] of [
  [[], snacks],
  [["Apple"], ["Pear"]],
  [snacks, ["Pear"]],
  [snacks, []],
]) {
  test(`signup snacks: ${initial.join("+") || "none"} → ${edited.join("+") || "none"}`, async ({
    page,
    request,
  }) => {
    await checkSignup(page, request, initial, edited);
  });
}

async function getQuota(request: APIRequestContext, slug: string) {
  const response = await request.get(
    process.env.E2E_ILMO_URL + "/api/events/" + slug,
  );
  expect(response.ok()).toBe(true);
  return (await response.json()).quotas[0];
}

async function createEvent(request: APIRequestContext) {
  const api = process.env.E2E_ILMO_URL!;
  const slug = "signup-" + randomUUID();
  const created = await request.post(api + "/api/admin/events", {
    headers: { authorization: process.env.E2E_ILMO_ADMIN! },
    data: {
      ...event,
      slug,
      registrationStartDate: new Date(Date.now() - 60_000).toISOString(),
      draft: false,
      listed: true,
      preferredFrontend: "default",
      verificationEmail: null,
      quotas: [{ title: "Attendees", size: 1, price: 0 }],
      questions: [
        { question: "Guests", type: "number" },
        { question: "Message", type: "textarea" },
        { question: "Drink", type: "select", options: drinks },
        { question: "Note", type: "text" },
        { question: "Nickname", type: "text", required: true },
        { question: "Snacks", type: "checkbox", options: snacks },
      ].map((question) => ({
        required: false,
        public: false,
        prices: null,
        options: null,
        ...question,
      })),
    },
  });
  expect(created.status(), await created.text()).toBe(201);

  return slug;
}

async function beginSignup(page: Page, slug: string) {
  const api = process.env.E2E_ILMO_URL!;
  // The production client bundle can contain the default public URL. Never
  // let a browser in this test send a signup outside the isolated container.
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith("/api/signups")) {
      const result = await route.fetch({
        url: api + url.pathname + url.search,
        maxRedirects: 0,
      });
      return route.fulfill({ response: result });
    }
    return url.hostname === "127.0.0.1" ? route.continue() : route.abort();
  });

  await page.goto("/en/events/" + slug);
  await page
    .getByRole("button", { name: "Sign up", exact: true })
    .first()
    .click();
  await page.locator("#firstName").fill("Test");
  await page.locator("#lastName").fill("User");
  await page.locator("#email").fill("test@example.com");
}

async function cancelSignup(page: Page, slug: string) {
  await page
    .getByRole("button", { name: "Delete sign up", exact: true })
    .click();
  await page.locator("#confirm-delete button[type=submit]").click();
  await expect(page).toHaveURL("/en/events/" + slug);
}

async function checkSignup(
  page: Page,
  request: APIRequestContext,
  initial: string[],
  edited: string[],
) {
  const slug = await createEvent(request);
  await beginSignup(page, slug);
  const nickname = page.getByLabel("Nickname");
  const note = page.getByLabel("Note");
  await note.fill("$ACTION_ID_test");
  for (const [button, answer, selection, guests, message, drink] of [
    ["Submit", "Käpy", initial, "2", "Kiitos!\n🦊", "Coffee"],
    ["Update", "Kettu 🦊", edited, "0", "", "Tea"],
  ] as const) {
    await page.getByLabel("Guests").fill(guests);
    await page.getByLabel("Message").fill(message);
    await page.getByRole("radio", { name: drink }).check();
    await nickname.fill(answer);
    for (const snack of snacks) {
      await page.getByLabel(snack).setChecked(selection.includes(snack));
    }
    await page.getByRole("button", { name: button, exact: true }).click();
    await expect(page.getByText("Sign up saved!")).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Guests")).toHaveValue(guests);
    await expect(page.getByLabel("Message")).toHaveValue(message);
    await expect(page.getByRole("radio", { name: drink })).toBeChecked();
    await expect(nickname).toHaveValue(answer);
    await expect(note).toHaveValue("$ACTION_ID_test");
    for (const snack of snacks) {
      await expect(page.getByLabel(snack)).toBeChecked({
        checked: selection.includes(snack),
      });
    }
  }
  expect((await getQuota(request, slug)).signupCount).toBe(1);

  await cancelSignup(page, slug);
  expect((await getQuota(request, slug)).signupCount).toBe(0);
  expect(await page.pageErrors()).toEqual([]);
}
