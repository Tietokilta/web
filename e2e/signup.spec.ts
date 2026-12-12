import { randomUUID } from "node:crypto";
import type { APIRequestContext, Page } from "@playwright/test";
import * as fc from "fast-check";
import { test, expect } from "./fixtures";
import { event } from "./ilmomasiina";

const snacks = ["Apple", "Pear"];
const selections = [[], ["Apple"], ["Pear"], snacks];

const textAnswer = fc.string({
  unit: fc.constantFrom("ä", "あ", "🦊", "&", "'", "+", "a"),
  minLength: 1,
  maxLength: 20,
});
const drinks = ["Coffee", "Tea"];
const answers = fc.record({
  number: fc.integer({ min: 0, max: 9999 }).map(String),
  textarea: fc.tuple(textAnswer, textAnswer).map((lines) => lines.join("\n")),
  select: fc.constantFrom(...drinks),
});
const form = fc
  .record({
    required: fc.boolean(),
    initial: answers,
    edited: answers,
  })
  .map(({ required, initial, edited }) => ({
    required,
    initial,
    edited: required ? edited : { ...edited, textarea: "" },
  }));
type SignupSample = typeof form extends fc.Arbitrary<infer T> ? T : never;

// Start the longer tests first so other workers can cover the matrix alongside them.
test("generated answers survive signup and editing", async ({
  context,
  request,
}) => {
  test.setTimeout(120_000);
  await fc.assert(
    fc.asyncProperty(form, async (sample) => {
      const page = await context.newPage();
      try {
        await checkSignup(page, request, [], snacks, sample);
      } finally {
        await page.close();
      }
    }),
    { seed: 1066, numRuns: 8 },
  );
});

test("cancelling the only place promotes the first person in the queue", async ({
  page,
  context,
  request,
}) => {
  const slug = await createEvent(request);
  const waiting = await context.newPage();
  const admitted = "You are in the quota Attendees at position 1/1.";

  await confirmSignup(page, slug, "First");
  await expect(page.getByText(admitted)).toBeVisible();

  await confirmSignup(waiting, slug, "Second");
  await expect(
    waiting.getByText("You are in queue at position 1."),
  ).toBeVisible();

  await cancelSignup(page, slug);
  await waiting.reload();
  await expect(waiting.getByText(admitted)).toBeVisible();
  await expect(waiting.getByLabel("Nickname")).toHaveValue("Second");
});

for (const initial of selections) {
  for (const edited of selections) {
    test(`signup snacks: ${initial.join("+") || "none"} → ${edited.join("+") || "none"}`, async ({
      page,
      request,
    }) => {
      await checkSignup(page, request, initial, edited);
    });
  }
}

async function confirmSignup(page: Page, slug: string, nickname: string) {
  await beginSignup(page, slug, nickname);
  await page.getByLabel("Nickname").fill(nickname);
  await page.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(page.getByText("Sign up saved!")).toBeVisible();
  await page.reload();
}

async function createEvent(request: APIRequestContext, sample?: SignupSample) {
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
        ...(sample
          ? [
              { question: "Guests", type: "number", options: null },
              { question: "Message", type: "textarea", options: null },
              { question: "Drink", type: "select", options: drinks },
            ].map((question) => ({
              ...question,
              required: sample.required,
              public: false,
              prices: null,
            }))
          : []),
        {
          question: "Note",
          type: "text",
          required: false,
          public: false,
          options: null,
          prices: null,
        },
        {
          question: "Nickname",
          type: "text",
          required: true,
          public: false,
          options: null,
          prices: null,
        },
        {
          question: "Snacks",
          type: "checkbox",
          required: false,
          public: false,
          options: snacks,
          prices: null,
        },
      ],
    },
  });
  expect(created.status(), await created.text()).toBe(201);

  return slug;
}

async function beginSignup(page: Page, slug: string, name: string) {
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
  await page.locator("#firstName").fill(name);
  await page.locator("#lastName").fill("User");
  await page.locator("#email").fill(`${name}@example.com`);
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
  sample?: SignupSample,
) {
  const slug = await createEvent(request, sample);
  await beginSignup(page, slug, "Test");
  const nickname = page.getByLabel("Nickname");
  const note = page.getByLabel("Note");
  await note.fill("$ACTION_ID_test");
  for (const [button, answer, selection, extra] of [
    ["Submit", "Käpy", initial, sample?.initial],
    ["Update", "Kettu 🦊", edited, sample?.edited],
  ] as const) {
    if (extra) {
      await page.getByLabel("Guests").fill(extra.number);
      await page.getByLabel("Message").fill(extra.textarea);
      await page.getByRole("radio", { name: extra.select }).check();
    }
    await nickname.fill(answer);
    for (const snack of snacks) {
      await page.getByLabel(snack).setChecked(selection.includes(snack));
    }
    await page.getByRole("button", { name: button, exact: true }).click();
    await expect(page.getByText("Sign up saved!")).toBeVisible();
    await page.reload();
    if (extra) {
      await expect(page.getByLabel("Guests")).toHaveValue(extra.number);
      await expect(page.getByLabel("Message")).toHaveValue(extra.textarea);
      await expect(
        page.getByRole("radio", { name: extra.select }),
      ).toBeChecked();
    }
    await expect(nickname).toHaveValue(answer);
    await expect(note).toHaveValue("$ACTION_ID_test");
    for (const snack of snacks) {
      await expect(page.getByLabel(snack)).toBeChecked({
        checked: selection.includes(snack),
      });
    }
  }
  const signupCount = async () => {
    const response = await request.get(
      process.env.E2E_ILMO_URL + "/api/events/" + slug,
    );
    expect(response.ok()).toBe(true);
    return (await response.json()).quotas[0].signupCount;
  };
  expect(await signupCount()).toBe(1);

  await cancelSignup(page, slug);
  expect(await signupCount()).toBe(0);
  expect(await page.pageErrors()).toEqual([]);
}

test("concurrent reservations for one place admit one person and queue the other", async ({
  request,
}) => {
  const api = process.env.E2E_ILMO_URL!;
  const slug = await createEvent(request);
  const eventResponse = await request.get(api + "/api/events/" + slug);
  expect(eventResponse.ok()).toBe(true);
  const quotaId = (await eventResponse.json()).quotas[0].id;

  async function reserve() {
    const response = await request.post(api + "/api/signups", {
      data: { quotaId },
    });
    expect(response.ok()).toBe(true);
    return response.json();
  }

  // Read both positions only after both reservations have completed.
  const reservations = await Promise.all([reserve(), reserve()]);
  const positions = await Promise.all(
    reservations.map(async ({ id, editToken }) => {
      const response = await request.get(api + "/api/signups/" + id, {
        headers: { "x-edit-token": editToken },
      });
      expect(response.ok()).toBe(true);
      const { signup } = await response.json();
      return { status: signup.status, position: signup.position };
    }),
  );
  expect(positions).toEqual(
    expect.arrayContaining([
      { status: "in-quota", position: 1 },
      { status: "in-queue", position: 1 },
    ]),
  );
});
