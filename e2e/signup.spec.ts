import { randomUUID } from "node:crypto";
import type { APIRequestContext, Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import { event } from "./ilmomasiina";

const snacks = ["Apple", "Pear"];
const selections = [[], ["Apple"], ["Pear"], snacks];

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

async function checkSignup(
  page: Page,
  request: APIRequestContext,
  initial: string[],
  edited: string[],
) {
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

  const eventPath = "/en/events/" + slug;
  await page.goto(eventPath);
  await page
    .getByRole("button", { name: "Sign up", exact: true })
    .first()
    .click();
  await page.locator("#firstName").fill("Test");
  await page.locator("#lastName").fill("User");
  await page.locator("#email").fill("signup@example.com");
  const nickname = page.getByLabel("Nickname");
  const note = page.getByLabel("Note");
  await note.fill("$ACTION_ID_test");
  for (const [button, answer, selection] of [
    ["Submit", "Käpy", initial],
    ["Update", "Kettu 🦊", edited],
  ] as const) {
    await nickname.fill(answer);
    for (const snack of snacks) {
      await page.getByLabel(snack).setChecked(selection.includes(snack));
    }
    await page.getByRole("button", { name: button, exact: true }).click();
    await expect(page.getByText("Sign up saved!")).toBeVisible();
    await page.reload();
    await expect(nickname).toHaveValue(answer);
    await expect(note).toHaveValue("$ACTION_ID_test");
    for (const snack of snacks) {
      await expect(page.getByLabel(snack)).toBeChecked({
        checked: selection.includes(snack),
      });
    }
  }
  const signupCount = async () => {
    const response = await request.get(api + "/api/events/" + slug);
    expect(response.ok()).toBe(true);
    return (await response.json()).quotas[0].signupCount;
  };
  expect(await signupCount()).toBe(1);

  await page
    .getByRole("button", { name: "Delete sign up", exact: true })
    .click();
  await page.locator("#confirm-delete button[type=submit]").click();
  await expect(page).toHaveURL(eventPath);
  expect(await signupCount()).toBe(0);
  expect(await page.pageErrors()).toEqual([]);
}
