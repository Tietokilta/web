import type { APIRequestContext, Page } from "@playwright/test";
import sharp from "sharp";
import { invoiceContainer } from "./containers";
import { test, expect } from "./fixtures";

test.afterEach(async ({ page }) => {
  expect(
    await page.pageErrors({ filter: "all" }),
    "Uncaught browser errors",
  ).toEqual([]);
});

test("the root redirects to the Finnish landing page", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveURL(/\/fi$/);
  await expect(page).toHaveTitle(/Tietokilta/);
  await expect(
    page.getByRole("heading", { name: "Tietokilta", exact: true }),
  ).toBeVisible();
});

test("page titles stay inside the header at 320px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const url of [
    "/fi/kilta/hallituksenpoytakirjat",
    "/fi/yhdenvertaisuus/tapahtumaharyt",
  ]) {
    await page.goto(url);
    const header = page.locator("main > header");
    await expect(header.locator("h1")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(
      await header.evaluate(
        (el) =>
          el.scrollHeight <= el.clientHeight &&
          el.scrollWidth <= el.clientWidth,
      ),
    ).toBe(true);
  }
});

// One test per page, so the pages load in parallel
for (const [url, heading] of [
  ["/fi/kilta/saannot", "Säännöt"],
  ["/en/guild/rules", "Rules"],
  ["/fi/kilta/opinnot", "Opinnot"],
  ["/fi/viikkotiedotteet", "Viikkotiedotteet"],
  ["/en/weekly-newsletters/csg-weekly-mail-192024", "CSG Weekly mail 19/2024"],
]) {
  test(`the seeded page ${url} renders`, async ({ page }) => {
    const response = await page.goto(url);
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { name: heading, exact: true }).first(),
    ).toBeVisible();
    await expect(page.getByRole("main")).toBeVisible();
  });
}

for (const url of [
  "/fi/tapahtumat/e2e-testitapahtuma",
  "/en/events/e2e-testitapahtuma",
]) {
  test(`the event page ${url} renders from Ilmomasiina`, async ({ page }) => {
    const response = await page.goto(url);
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { name: "E2E-testitapahtuma", exact: true }),
    ).toBeVisible();
  });
}

test("keyboard users can skip the contents on pages and newsletters", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  for (const [url, label] of [
    ["/fi/kilta/saannot", "Ohita sisällysluettelo"],
    ["/en/weekly-newsletters/csg-weekly-mail-192024", "Skip table of contents"],
  ]) {
    await page.goto(url);
    const skip = page.getByRole("link", { name: label });
    await skip.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#page_content")).toBeFocused();
    await expect(page.locator("#page_content")).toBeInViewport();
  }
});

test("the sidebar follows the article without moving a focused link", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto("/fi/kilta/eettinenohjesaanto");
  const sidebar = page.getByRole("navigation", { name: "Tällä sivulla" });
  const late = sidebar.getByRole("link", { name: /16 §/ });
  await page.evaluate(() => document.fonts.ready);
  await page
    .getByRole("heading", { name: /16 §/ })
    .evaluate((el) => el.scrollIntoView());
  await expect(late).toBeInViewport();
  await late.focus();
  await page
    .locator("main article h2")
    .first()
    .evaluate((el) => el.scrollIntoView());
  await expect(late).toBeInViewport();
  await late.blur();
  await expect(sidebar.getByRole("link", { name: /1 Luku/ })).toBeInViewport();
});

test("short articles keep their width across the 1280px breakpoint", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1279, height: 720 });
  await page.goto("/fi/kilta/hallituksenpoytakirjat");
  await expect(
    page.getByRole("navigation", { name: "Tällä sivulla" }),
  ).toBeVisible();
  const article = page.locator("main article");
  await page.evaluate(() => document.fonts.ready);
  const width = await article.evaluate((el) => getComputedStyle(el).width);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(article).toHaveCSS("width", width);
});

test("the contents sidebar fits beside the article at 1024px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1023, height: 720 });
  await page.goto("/en/guild/rules");
  await expect(page.locator("main aside nav")).toBeHidden();
  await page.setViewportSize({ width: 1024, height: 720 });
  await expect(page.locator("main summary")).toBeHidden();
  const sidebar = page.getByRole("navigation", { name: "On this page" });
  await expect(sidebar).toBeVisible();
  const menu = await sidebar.boundingBox();
  const article = await page.locator("main article").boundingBox();
  if (!menu || !article) throw new Error("Missing sidebar or article");
  expect(menu.x).toBeGreaterThanOrEqual(0);
  expect(menu.x + menu.width).toBeLessThan(article.x);
  expect(article.x + article.width).toBeLessThanOrEqual(1024);
});

test("desktop navigation opens a seeded page and browser back works", async ({
  page,
}) => {
  await page.goto("/fi");
  const menu = page.getByRole("button", { name: "Kilta", exact: true });
  // A hover before hydration is lost, so repeat it until the menu opens
  await expect(async () => {
    await page.mouse.move(0, 0);
    await menu.hover();
    await expect(menu).toHaveAttribute("aria-expanded", "true", {
      timeout: 1000,
    });
  }).toPass();
  await page.getByRole("link", { name: "Säännöt", exact: true }).click();
  await expect(page).toHaveURL(/\/fi\/kilta\/saannot$/);
  await expect(
    page.getByRole("heading", { name: "Säännöt", exact: true }),
  ).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/fi$/);
  await expect(
    page.getByRole("heading", { name: "Tietokilta", exact: true }),
  ).toBeVisible();
});

test("the contents sidebar selects a short final section at the end of the page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1080 });
  await page.goto("/fi/kilta/eettinenohjesaanto");
  const contents = page.locator("main nav");
  const previous = contents.getByRole("link", { name: /18 §/ });
  await previous.click();
  await expect(previous).toHaveAttribute("aria-current", "location");
  const last = contents.getByRole("link", { name: /19 §/ });
  await last.click();
  await expect(last).toHaveAttribute("aria-current", "location");
  await expect(page.getByRole("heading", { name: /19 §/ })).toBeInViewport();
});

test("the contents picker follows section boundaries in both directions", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/fi/kilta/saannot");
  const picker = page.locator("main summary");
  await expect(picker).toBeHidden();
  await page.evaluate(() => document.fonts.ready);
  const second = page.locator("h2").filter({ hasText: "2 Jäsenet ja maksut" });
  // Stop just before the second section, then cross the boundary both ways.
  await second.evaluate((el) => {
    el.scrollIntoView();
    window.scrollBy(0, -40);
  });
  await expect(picker).toContainText("1 Nimi");
  await page.evaluate(() => window.scrollBy(0, 80));
  await expect(picker).toContainText("2 Jäsenet");
  await page.evaluate(() => window.scrollBy(0, -80));
  await expect(picker).toContainText("1 Nimi");
  await picker.click();
  await page
    .locator("main details nav")
    .getByRole("link", { name: /2 Jäsenet/ })
    .click();
  await expect(page).toHaveURL(/#2-jasenet-ja-maksut$/);
  await expect(picker).toContainText("2 Jäsenet");
  await expect(second).toBeInViewport();
  const bar = await picker.boundingBox();
  const target = await second.boundingBox();
  if (!bar || !target) throw new Error("Missing picker or heading");
  expect(target.y).toBeGreaterThanOrEqual(bar.y + bar.height);
});

const firstEventPage = [
  "E2E-testitapahtuma",
  "E2E-tapahtuma 2",
  "E2E-tapahtuma 3",
  "E2E-tapahtuma 4",
  "E2E-tapahtuma 5",
];
const secondEventPage = ["E2E-tapahtuma 6", "E2E-tapahtuma 7"];

function shownEvents(page: Page) {
  return page.getByText(/^E2E-(testi)?tapahtuma/).filter({ visible: true });
}

function eventPagination(page: Page) {
  return page
    .getByRole("navigation", { name: "pagination" })
    .filter({ visible: true });
}

// A click before hydration is lost, so repeat it until the second page opens
async function openSecondEventPage(page: Page) {
  await expect(async () => {
    await eventPagination(page).getByRole("link", { name: /2$/ }).click();
    await expect(page).toHaveURL(/\/fi\/?\?page=2$/, { timeout: 1000 });
  }).toPass();
}

test("the landing page pages through upcoming events", async ({ page }) => {
  await page.goto("/fi");
  await expect(shownEvents(page)).toHaveText(firstEventPage);

  await openSecondEventPage(page);
  await expect(shownEvents(page)).toHaveText(secondEventPage);

  await eventPagination(page)
    .getByRole("link", { name: "Siirry edelliselle sivulle" })
    .click();
  await expect(page).toHaveURL(/\/fi\/?\?page=1$/);
  await expect(shownEvents(page)).toHaveText(firstEventPage);

  await eventPagination(page)
    .getByRole("link", { name: "Siirry seuraavalle sivulle" })
    .click();
  await expect(shownEvents(page)).toHaveText(secondEventPage);

  await page.goBack();
  await expect(page).toHaveURL(/\/fi\/?\?page=1$/);
  await expect(shownEvents(page)).toHaveText(firstEventPage);
});

test("the landing page opens a linked page of upcoming events", async ({
  page,
}) => {
  await page.goto("/en?page=2");
  await expect(shownEvents(page)).toHaveText(secondEventPage);
  await expect(
    eventPagination(page).locator('[aria-current="page"]'),
  ).toHaveText(/2$/);
});

for (const invalid of ["0", "3", "abc", "1.5"]) {
  test(`the landing page shows the first events for page=${invalid}`, async ({
    page,
  }) => {
    const response = await page.goto(`/fi?page=${invalid}`);
    expect(response?.status()).toBe(200);
    await expect(shownEvents(page)).toHaveText(firstEventPage);
  });
}

test("the landing page pages through upcoming events on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/fi");
  await expect(shownEvents(page)).toHaveText(firstEventPage);

  await openSecondEventPage(page);
  await expect(shownEvents(page)).toHaveText(secondEventPage);
});

test("the landing page links to its canonical page and translations", async ({
  page,
}) => {
  const linkedPath = async (selector: string) => {
    const { pathname, search } = new URL(
      (await page.locator(selector).getAttribute("href")) ?? "",
      "http://localhost",
    );
    return pathname + search;
  };

  for (const url of ["/en", "/en?page=2"]) {
    await test.step(url, async () => {
      await page.goto(url);
      expect(await linkedPath('link[rel="canonical"]')).toBe("/en");
      expect(await linkedPath('link[rel="alternate"][hreflang="fi"]')).toBe(
        "/fi",
      );
      expect(await linkedPath('link[rel="alternate"][hreflang="en"]')).toBe(
        "/en",
      );
      expect(
        await linkedPath('link[rel="alternate"][hreflang="x-default"]'),
      ).toBe("/fi");
    });
  }
});

test("the landing page switches languages and remembers the choice", async ({
  page,
}) => {
  await page.goto("/fi");
  await page.getByRole("link", { name: "In English", exact: true }).click();
  await expect(page).toHaveURL(/\/en$/);
  await expect(
    page.getByRole("heading", { name: "Tietokilta", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Guild", exact: true }),
  ).toBeVisible();
  await test.step("the root redirects to the language chosen earlier", async () => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/en$/);
  });
  await page.getByRole("link", { name: "Suomeksi", exact: true }).click();
  await expect(page).toHaveURL(/\/fi$/);
});

test("the events page shows the event calendar and downloads the feed only when asked", async ({
  page,
}) => {
  const feedRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/next_api/ilmo-calendar") {
      feedRequests.push(request.url());
    }
  });
  await page.goto("/fi/tapahtumat", { waitUntil: "networkidle" });
  await expect(page.locator(".rbc-calendar")).toBeVisible();
  await page.getByRole("link", { name: "Tilaa kalenteri" }).hover();
  await page.waitForLoadState("networkidle");

  expect(feedRequests).toEqual([]);
});

test("committee grids fit beside the sidebar and wrap long titles", async ({
  page,
}) => {
  await page.goto("/fi/toimarit/2025");
  const members = page.locator(
    "section:has(#committee-2025-digitoimikunta) li",
  );
  await expect(members.nth(3)).toBeVisible();
  await page.setViewportSize({ width: 320, height: 720 });
  const [first, second] = await members.evaluateAll((items) =>
    items.slice(0, 2).map((item) => item.getBoundingClientRect().top),
  );
  expect(second).toBe(first);

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.evaluate(() => document.fonts.ready);
  for (const [width, columns] of [
    [1024, 4],
    [1280, 4],
    [1536, 5],
  ]) {
    await page.setViewportSize({ width, height: 720 });
    const sidebar = await page.locator("main aside nav").boundingBox();
    const card = await page
      .locator("section:has(#committee-2025-digitoimikunta)")
      .boundingBox();
    if (!sidebar || !card) throw new Error("Missing sidebar or committee card");
    expect(sidebar.x + sidebar.width).toBeLessThan(card.x);
    expect(card.x + card.width).toBeLessThanOrEqual(width);
    const firstRow = await members.evaluateAll((items) => {
      const top = items[0].getBoundingClientRect().top;
      return items.filter((item) => item.getBoundingClientRect().top === top)
        .length;
    });
    expect(firstRow).toBe(columns);
    const overflow = await page
      .locator("main article section li")
      .evaluateAll(
        (items) =>
          items.filter((item) => item.scrollWidth > item.clientWidth).length,
      );
    expect(overflow).toBe(0);
  }
});

test("committee cards have direct links when contents are enabled", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/fi/toimarit/2025");
  const contents = page.locator("main nav:visible");
  const link = contents.getByRole("link", { name: /Digi.*toimikunta/ });
  await link.click();
  await expect(page).toHaveURL(/#committee-2025-digitoimikunta$/);
  const heading = page.getByRole("heading", { name: "Digitoimikunta" });
  await expect(heading).toBeInViewport();
  await page.reload();
  await expect(heading).toBeInViewport();

  const committee = page.locator("section").filter({ has: heading });
  const first = committee.getByRole("listitem").first();
  await committee.locator("summary").focus();
  for (const name of [/Email/, /Telegram/]) {
    await page.keyboard.press("Tab");
    await expect(first.getByRole("link", { name })).toBeFocused();
  }

  await page.goto("/fi/toimarit/2024");
  await expect(
    page.getByRole("heading", { name: "Toimarit 2024" }),
  ).toBeVisible();
  await expect(contents).toHaveCount(0);
  await expect(
    page.locator('article h2[id^="committee-2024-"]').first(),
  ).toBeVisible();

  await page.goto("/fi/yhdenvertaisuus/haryt");
  const direct = contents.getByRole("link", { name: /Tietokillan häirintä/ });
  await direct.click();
  const target = page.getByRole("heading", { name: /Tietokillan häirintä/ });
  await expect(target).toBeInViewport();
  const id = await target.getAttribute("id");
  expect(id).toMatch(/^committee-card-2025-/);
  await expect(page).toHaveURL(`/fi/yhdenvertaisuus/haryt#${id}`);
});

test("the same committee in two columns gets two link targets", async ({
  request,
  page,
}) => {
  const committee = {
    type: "relationship",
    version: 1,
    relationTo: "committees",
    value: { id: "67a7e27cbc1fd6ed3e47b6ef" },
  };
  const column = {
    content: { root: { type: "root", version: 1, children: [committee] } },
  };
  const columns = {
    type: "block",
    version: 2,
    fields: { blockType: "columns", columns: [column, column] },
  };
  const response = await request.post("/api/pages?locale=fi", {
    headers: { Authorization: `JWT ${process.env.E2E_ADMIN_TOKEN}` },
    data: {
      title: "Repeated committee",
      description: "Two columns",
      slug: "repeated-committee",
      type: "standard",
      _status: "published",
      content: { root: { type: "root", version: 1, children: [columns] } },
    },
  });
  expect(response.ok(), await response.text()).toBe(true);
  await page.goto("/fi/repeated-committee");
  const links = page.locator('main nav:visible a[href^="#committee-card-"]');
  await expect(links).toHaveCount(2);
  const headings = page.locator("article h2");
  await expect(headings).toHaveCount(2);
  const ids = await headings.evaluateAll((items) =>
    items.map((item) => item.id),
  );
  expect(ids[0]).not.toBe(ids[1]);
  await expect(links.nth(0)).toHaveAttribute("href", `#${ids[0]}`);
  await expect(links.nth(1)).toHaveAttribute("href", `#${ids[1]}`);
});

test("the invoice generator form renders", async ({ page }) => {
  await page.goto("/fi/laskugeneraattori");
  await expect(
    page.getByRole("textbox", { name: "Laskuttajan nimi", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Lähetä", exact: true }),
  ).toBeVisible();
});

async function fillInvoice(page: Page) {
  const field = (name: string) => page.locator(`form [name="${name}"]`);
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
    "rows.product": "Kahvi",
  }))
    await field(name).fill(value);
  if (await field("cost_pool").count())
    await field("cost_pool").selectOption({ index: 1 });
  await page.locator("#confirmation-checkbox").click();
  return field;
}

test("invoice prices show the error for each row and focus the first", async ({
  page,
}) => {
  await page.route("**/invoices", (route) => route.abort());
  await page.goto("/en/invoice-generator");
  const field = await fillInvoice(page);
  await page.locator('fieldset[name="rows"]').getByText("Add").click();
  await field("rows.product").last().fill("Milk");
  const prices = field("rows.unit_price");
  await prices.first().fill("12,5000");
  await prices.first().blur();
  await expect(prices.first()).toHaveValue("12.50");
  await prices.first().fill("1,234.56");
  await prices.last().fill("1.500");
  await prices.last().blur();
  await expect(prices.last()).toHaveValue("1.500");
  await page.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(prices.first()).toHaveAccessibleDescription(
    "Enter a number such as 12.34.",
  );
  await expect(prices.last()).toHaveAccessibleDescription(
    "Use two decimal places and no thousands separators.",
  );
  await expect(prices.first()).toBeFocused();
});

test("invalid receipts block invoice submission", async ({ page }) => {
  let attempts = 0;
  await page.route("**/invoices", (route) => {
    attempts++;
    return route.fulfill({ status: 201, json: {} });
  });
  await page.goto("/en/invoice-generator");
  const field = await fillInvoice(page);
  await field("rows.unit_price").fill("1");
  await page.locator('fieldset[name="attachments"]').getByText("Add").click();
  await field("attachment_descriptions").fill("Receipt");
  const receipt = page.locator('input[name="attachments"]');
  const submit = page.getByRole("button", { name: "Submit", exact: true });
  // Android Firefox uses the form's noValidate path.
  await receipt.evaluate((input: HTMLInputElement) => {
    input.form!.noValidate = true;
  });
  await submit.click();
  await expect(receipt).toHaveAccessibleDescription(
    "Choose a file or remove this attachment.",
  );
  expect(attempts).toBe(0);
  for (const [name, contents, error] of [
    ["empty.pdf", "", /file is empty/],
    ["empty.png", "", /file is empty/],
    ["receipt.heic", "photo", /Choose a JPG/],
    ["receipt.webp", "photo", /Choose a JPG/],
    ["broken.JPG", "broken", /could not be opened/],
  ] as const) {
    await receipt.setInputFiles({
      name,
      mimeType: "application/octet-stream",
      buffer: Buffer.from(contents),
    });
    await expect(receipt).toHaveAccessibleDescription(error);
    await submit.click();
    await expect(receipt).toBeFocused();
    expect(attempts).toBe(0);
  }

  // Neither file exceeds the limit alone. Build them in the browser to avoid
  // transferring 24 MiB through Playwright.
  await page.locator('fieldset[name="attachments"]').getByText("Add").click();
  await field("attachment_descriptions").nth(1).fill("Second receipt");
  for (const input of await receipt.all()) {
    await input.evaluate((element: HTMLInputElement) => {
      const files = new DataTransfer();
      files.items.add(
        new File([new Uint8Array(12 * 1024 * 1024)], "large.pdf"),
      );
      element.files = files.files;
      element.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }
  await submit.click();
  await expect(page.getByText(/The invoice is too large/)).toBeVisible();
  expect(attempts).toBe(0);
});

test("large JPEG receipts stay upright and reach the invoice generator at the preview size", async ({
  page,
}) => {
  // A phone photo stored sideways with EXIF orientation 6.
  const buffer = await sharp({
    create: {
      width: 4000,
      height: 3000,
      channels: 3,
      background: "white",
      noise: { type: "gaussian", mean: 210, sigma: 20 },
    },
  })
    // The top-left marker must move to the top right after rotation.
    .composite([
      {
        input: {
          create: { width: 200, height: 200, channels: 3, background: "black" },
        },
        left: 0,
        top: 0,
      },
    ])
    .withMetadata({ orientation: 6 })
    .jpeg({ quality: 95 })
    .toBuffer();
  const photo = { name: "receipt.jpeg", mimeType: "image/jpeg", buffer };
  await page.goto("/en/invoice-generator");
  const field = await fillInvoice(page);
  await field("rows.unit_price").fill("12.34");
  const attachments = page.locator('fieldset[name="attachments"]');
  await attachments.getByText("Add").click();
  await field("attachment_descriptions").fill("Receipt");
  const picker = attachments.locator('input[type="file"]');
  await picker.setInputFiles(photo);
  const preview = attachments.locator("img");
  await expect(preview).toHaveJSProperty("naturalWidth", 2250);
  await expect(preview).toHaveJSProperty("naturalHeight", 3000);
  const size = await picker.evaluate(
    (input: HTMLInputElement) => input.files![0]!.size,
  );
  expect(size).toBeLessThan(buffer.length / 2);
  await expect(attachments.getByText("receipt.jpeg")).toBeVisible();

  const generator = await invoiceContainer().start();
  try {
    const url = `http://${generator.getHost()}:${generator.getMappedPort(3000)}/invoices`;
    await page.route("**/invoices", async (route) => {
      const request = route.request();
      const form = await new Response(
        new Uint8Array(request.postDataBuffer()!),
        {
          headers: { "content-type": request.headers()["content-type"]! },
        },
      ).formData();
      const uploaded = form.get("attachments") as File;
      expect(uploaded).toMatchObject({
        name: photo.name,
        type: photo.mimeType,
        size,
      });
      const marker = await sharp(Buffer.from(await uploaded.arrayBuffer()))
        .extract({ left: 2150, top: 50, width: 1, height: 1 })
        .raw()
        .toBuffer();
      expect(marker[0]).toBeLessThan(20);
      const response = await route.fetch({ url });
      expect(response.status()).toBe(201);
      await route.fulfill({ response });
    });
    await page.getByRole("button", { name: "Submit", exact: true }).click();
    await expect(page.getByText("Sent invoice")).toBeVisible();
  } finally {
    await generator.stop();
  }
});

async function addFirstReceipt(page: Page) {
  const attachments = page.locator('fieldset[name="attachments"]');
  const picker = attachments.locator('input[type="file"]');
  // A click before hydration is lost, so repeat it until the row appears
  await expect(async () => {
    if (!(await picker.count())) await attachments.getByText("Add").click();
    await expect(picker).toBeAttached({ timeout: 1000 });
  }).toPass();
  return { attachments, picker };
}

test("a PNG named like a JPEG is not re-encoded", async ({ page }) => {
  await page.goto("/en/invoice-generator");
  const { attachments, picker } = await addFirstReceipt(page);
  const png = await sharp({
    create: { width: 600, height: 600, channels: 4, background: "transparent" },
  })
    .png({ compressionLevel: 0 })
    .toBuffer();
  expect(png.length).toBeGreaterThan(1024 * 1024);
  await picker.setInputFiles({
    name: "receipt.jpg",
    mimeType: "image/jpeg",
    buffer: png,
  });
  await expect(attachments.locator("img")).toHaveJSProperty(
    "naturalWidth",
    600,
  );
  expect(
    await picker.evaluate((input: HTMLInputElement) => input.files![0]!.size),
  ).toBe(png.length);
});

test("a failed JPEG encode keeps the original receipt", async ({ page }) => {
  await page.goto("/en/invoice-generator");
  await page.evaluate(() => {
    HTMLCanvasElement.prototype.toBlob = (callback) => callback(null);
  });
  const { attachments, picker } = await addFirstReceipt(page);
  const jpeg = await sharp({
    create: { width: 40, height: 80, channels: 3, background: "white" },
  })
    .jpeg()
    .toBuffer();
  const buffer = Buffer.concat([jpeg, Buffer.alloc(1024 * 1024)]);
  await picker.setInputFiles({
    name: "receipt.jpg",
    mimeType: "image/jpeg",
    buffer,
  });
  await expect(attachments.locator("img")).toHaveJSProperty("naturalWidth", 40);
  expect(
    await picker.evaluate((input: HTMLInputElement) => input.files![0]!.size),
  ).toBe(buffer.length);
});

test("receipt previews follow the selected file and row", async ({ page }) => {
  await page.goto("/en/invoice-generator");
  const { attachments, picker } = await addFirstReceipt(page);
  const preview = attachments.locator("img");
  const fileIcon = attachments.locator("svg");
  for (const width of [40, 80]) {
    const buffer = await sharp({
      create: { width, height: 100, channels: 3, background: "white" },
    })
      .jpeg()
      .toBuffer();
    await picker.setInputFiles({
      name: "receipt.jpg",
      mimeType: "image/jpeg",
      buffer,
    });
    await expect(preview).toHaveJSProperty("naturalWidth", width);
    await expect(fileIcon).toHaveCount(0);
    await expect(attachments.getByText("receipt.jpg")).toBeVisible();
    await expect(
      attachments.getByText(`${buffer.length} B`, { exact: true }),
    ).toBeVisible();
  }
  await page.setViewportSize({ width: 375, height: 800 });
  const pdfName = "receipt-for-the-committee-meeting-2026-12-13.pdf";
  await picker.setInputFiles({
    name: pdfName,
    mimeType: "application/pdf",
    buffer: Buffer.alloc(1_500_000),
  });
  await expect(preview).toHaveCount(0);
  await expect(attachments.getByText(pdfName)).toBeVisible();
  await expect(fileIcon).toBeVisible();
  await picker.scrollIntoViewIfNeeded();
  const change = attachments.getByText("Change", { exact: true });
  await expect(change).toBeInViewport({ ratio: 1 });
  await expect(attachments.getByText("receipt.jpg")).toHaveCount(0);
  await expect(attachments.getByText("1.5 MB")).toBeVisible();
  const chooser = page.waitForEvent("filechooser");
  await change.click();
  const fileChooser = await chooser;
  await fileChooser.setFiles({
    name: "receipt.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
  });
  await expect(attachments.getByText("receipt.svg")).toBeVisible();
  await expect(fileIcon).toBeVisible();
  await expect(preview).toHaveCount(0);
  await attachments.getByText("Add", { exact: true }).click();
  const description = attachments.locator("textarea").nth(1);
  const height = await description.evaluate((el) => el.clientHeight);
  const lines = "First line\nSecond line\nThird line";
  await description.fill(lines);
  if (await page.evaluate(() => CSS.supports("field-sizing", "content"))) {
    expect(await description.evaluate((el) => el.clientHeight)).toBeGreaterThan(
      height,
    );
  }
  await attachments
    .getByRole("button", { name: "Remove Attachment 1" })
    .click();
  await expect(attachments.locator("textarea")).toHaveValue(lines);
  await expect(fileIcon).toHaveCount(0);
});

test("invoice diagnostics exclude private data and survive logging and clipboard failures", async ({
  page,
  browserName,
}) => {
  await page.goto("/en/invoice-generator");
  const field = await fillInvoice(page);
  await field("rows.unit_price").fill("12.34");
  await page.locator('fieldset[name="attachments"]').getByText("Add").click();
  await field("attachment_descriptions").fill("Private description");
  await page.locator('input[name="attachments"]').setInputFiles({
    name: "private-receipt.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("Confidential contents"),
  });
  const submit = page.getByRole("button", { name: "Submit", exact: true });
  const copy = page.getByRole("button", { name: "Copy error details" });
  const path = "/next_api/invoice-diagnostics";
  let attempts = 0;
  await page.route("**/invoices", (route) => {
    attempts++;
    return route.fulfill({
      status: attempts === 1 ? 500 : 429,
      json: { error: "Private backend message" },
    });
  });
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          document.body.dataset.copied = text;
        },
      },
    });
  });
  const logged = page.waitForResponse("**" + path);
  await submit.click();
  const response = await logged;
  expect(response.status()).toBe(204);
  const request = response.request();
  expect(request.headers().referer).toBeUndefined();
  const report = JSON.parse(request.postData()!);
  expect(report).toEqual({
    id: expect.stringMatching(/^[\da-f-]{36}$/),
    time: expect.stringMatching(/^\d{4}-/),
    build: expect.stringMatching(/^([a-f0-9]{8}|unknown)$/),
    locale: "en",
    category: "generator_error",
    status: 500,
    durationMs: expect.any(Number),
    online: true,
    browser: expect.stringMatching(/^(Chrome|Firefox)$/),
    chromiumMajor: browserName === "firefox" ? null : expect.any(Number),
    os: expect.any(String),
    osMajor: null,
    rows: 1,
    attachmentCount: 1,
    totalKiB: 1,
    attachments: [{ format: "pdf", sizeKiB: 1, firstByte: "unchecked" }],
  });
  await page.clock.install();
  await copy.click();
  await expect(page.getByText("Copied", { exact: true })).toBeVisible();
  await page.clock.fastForward(3100);
  await expect(page.getByText("Copied", { exact: true })).toHaveCount(0);
  const copied = await page.locator("body").getAttribute("data-copied");
  expect(copied?.split("\n")).toEqual([
    `Error ID: ${report.id}`,
    `Time: ${report.time}`,
    `Error: generator_error (HTTP 500), ${report.durationMs} ms, online`,
    `Build: ${report.build} (en)`,
    `Browser and OS: ${report.browser}${report.chromiumMajor ? ` (Chromium ${report.chromiumMajor})` : ""}, ${report.os}`,
    "Invoice rows: 1",
    "Attachments: 1 (1 KiB)",
    "PDF 1 KiB",
  ]);
  await expect(page.getByText(/If you ask for help/)).toBeVisible();
  expect(copied).not.toMatch(
    /private|confidential|Test User|example.com|358401234567|02150|Espoo|Test Street|FI21|Kahvi|12\.34|Test receipt/i,
  );
  await expect(page.getByText(report.id.slice(0, 8))).toBeVisible();
  expect(
    (
      await page.request.post(path, {
        data: { ...report, recipient: "private" },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await page.request.post(path, {
        data: {
          ...report,
          attachments: [{ ...report.attachments[0], filename: "private" }],
        },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await page.request.post(path, { data: { extra: "x".repeat(4096) } })
    ).status(),
  ).toBe(413);
  await page.route("**" + path, (route) => route.abort());
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  });
  const failedLog = page.waitForRequest("**" + path);
  await submit.click();
  await expect(page.getByText(/Too many attempts/)).toBeVisible();
  await copy.click();
  const fallback = page.getByLabel(/Couldn't copy to the clipboard/);
  const second = JSON.parse((await failedLog).postData()!);
  expect(second).toMatchObject({ category: "rate_limited", status: 429 });
  expect(second.id).not.toEqual(report.id);
  await expect(fallback).toBeFocused();
  expect(await fallback.inputValue()).toContain(`Error ID: ${second.id}\n`);
  await expect(fallback).toHaveValue(/rate_limited \(HTTP 429\)/);
  await expect(field("recipient_name")).toHaveValue("Test User");
  expect(attempts).toBe(2);

  // Simulate the invoice timeout without waiting three minutes.
  await page.evaluate(() => {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    AbortSignal.timeout = (ms) =>
      ms === 180_000 ? AbortSignal.abort() : timeout(ms);
  });
  const timedOut = page.waitForRequest("**" + path);
  await submit.click();
  expect((await timedOut).postDataJSON()).toMatchObject({
    category: "request_timeout",
    status: null,
  });
  await expect(page.getByText(/check your email for a copy/)).toBeVisible();
});

test("an invoice survives failed uploads and can be corrected and sent", async ({
  page,
}) => {
  await page.goto("/fi/laskugeneraattori");
  const submit = page.getByRole("button", { name: "Lähetä", exact: true });
  const field = await fillInvoice(page);
  await page.locator('fieldset[name="attachments"]').getByText("Lisää").click();
  await field("attachment_descriptions").fill("Kuitti");
  const receipt = page.locator('input[name="attachments"]');
  await receipt.setInputFiles({
    name: "rikki.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("broken"),
  });
  await expect(receipt).toHaveAccessibleDescription(/Kuvaa ei voi avata/);
  await expect(receipt).toHaveAttribute("aria-invalid", "true");
  const preview = page.locator('fieldset[name="attachments"] img');
  await expect(preview).toHaveCount(0);
  const png = await sharp({
    create: { width: 10, height: 10, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  await receipt.setInputFiles({
    name: "kuitti.png",
    mimeType: "image/png",
    buffer: png,
  });
  await expect(receipt).toHaveAccessibleDescription("");
  await expect(receipt).not.toHaveAttribute("aria-invalid", "true");
  const firstUpload = Promise.withResolvers<void>();
  const failures: string[] = [];
  await page.route("**/next_api/invoice-diagnostics", (route) => {
    const report = route.request().postDataJSON();
    failures.push(report.category);
    if (report.category === "fetch_failed")
      expect(report.attachments[0].firstByte).toBe("read");
    return route.fulfill({ status: 204 });
  });
  let attempts = 0;
  await page.route("**/invoices", async (route) => {
    attempts++;
    expect(route.request().postDataBuffer()?.toString()).toContain(
      '"unit_price":1234}',
    );
    if (attempts === 1) {
      await firstUpload.promise;
      return route.abort();
    }
    if (attempts === 2)
      return route.fulfill({ status: 502, body: "<html>Bad gateway</html>" });
    if (attempts === 3)
      return route.fulfill({ status: 400, json: { errors: [null] } });
    if (attempts === 4)
      return route.fulfill({ status: 200, body: "<html>Sign in</html>" });
    if (attempts === 5) return route.fulfill({ status: 413 });
    if (attempts === 6)
      return route.fulfill({
        status: 422,
        json: {
          errors: [
            [
              [
                ["key", "data"],
                ["key", "bank_account_number"],
              ],
              { message: "Invalid IBAN" },
            ],
          ],
        },
      });
    if (attempts === 7)
      return route.fulfill({
        status: 422,
        json: {
          errors: [
            [[["none"]], { message: "Check invoice" }],
            [
              [
                ["key", "data"],
                ["key", "rows"],
                ["index", "0"],
                ["key", "product"],
              ],
              { message: "Invalid product" },
            ],
            [
              [
                ["key", "attachments"],
                ["index", "0"],
              ],
              { message: "Invalid receipt" },
            ],
          ],
        },
      });
    expect(route.request().postDataBuffer()?.includes(png)).toBe(true);
    return route.fulfill({ status: 201, json: {} });
  });

  const price = field("rows.unit_price");
  await expect(price).toHaveAttribute("inputmode", "decimal");
  for (const [raw, formatted] of [
    ["12", "12,00"],
    ["12.5", "12,50"],
    ["12,50", "12,50"],
    ["12.5000", "12,50"],
  ]) {
    await price.fill(raw);
    await expect(price).toHaveValue(raw);
    await price.blur();
    await expect(price).toHaveValue(formatted);
  }
  for (const [value, message] of [
    ["", "Anna hinta."],
    ["0", "Hinnan on oltava suurempi kuin nolla."],
    ["1,000", /ilman tuhaterottimia/],
    ["12,345", "Käytä enintään kahta desimaalia."],
    ["1.234,56", /esimerkiksi 12,34/],
    ["21474836,48", /enintään 21 474 836,47 €/],
  ] as const) {
    await price.fill(value);
    await price.blur();
    await expect(price).toHaveValue(value);
    await expect(price).toHaveAccessibleDescription(message);
  }
  expect(attempts).toBe(0);
  await price.clear();
  await price.pressSequentially("12,34");
  await expect(price).toHaveValue("12,34");

  for (let attempt = 1; attempt <= 4; attempt++) {
    await submit.click();
    if (attempt === 1) {
      try {
        await expect(
          page.getByRole("button", { name: "Lähetetään laskua…" }),
        ).toBeDisabled();
      } finally {
        firstUpload.resolve();
      }
    }
    await expect.poll(() => attempts).toBe(attempt);
    await expect(submit).toBeEnabled();
    await expect(
      page.getByText(/saitko laskusta kopion sähköpostiisi/),
    ).toBeVisible();
    await expect(field("subject")).toHaveValue("Kahvi ☕");
    await expect(receipt).toHaveValue(/kuitti.png$/);
    await expect(preview).toHaveJSProperty("naturalWidth", 10);
  }
  await submit.click();
  await expect(page.getByText(/Pienennä liitteitä/)).toBeVisible();
  await expect(page.getByText("Kopioi virhetiedot")).toHaveCount(0);
  await submit.click();
  await expect(page.getByText("Invalid IBAN")).toBeVisible();
  await expect(page.getByText("Kopioi virhetiedot")).toHaveCount(0);
  await submit.click();
  await expect(
    page.locator('fieldset[name="rows"]').getByText("Invalid product"),
  ).toBeVisible();
  await expect(page.getByText("Check invoice", { exact: true })).toBeVisible();
  await expect(receipt).toHaveAccessibleDescription("Invalid receipt");
  await expect(field("rows.product")).toBeFocused();
  await receipt.setInputFiles({
    name: "replacement.png",
    mimeType: "image/png",
    buffer: png,
  });
  await expect(receipt).toHaveAccessibleDescription("");
  await field("rows.product").fill("Tee");
  await price.clear();
  await price.pressSequentially("12.3400");
  await price.press("Enter");
  await expect(field("subject")).toHaveValue("");
  await expect(receipt).toHaveValue("");
  await expect(page.getByText("Kopioi virhetiedot")).toHaveCount(0);
  expect(failures).toEqual([
    "fetch_failed",
    "generator_error",
    "unexpected_response",
    "unexpected_response",
    "payload_too_large",
    "validation_failed",
    "validation_failed",
  ]);
  await expect(preview).toHaveCount(0);
  expect(attempts).toBe(8);
});

test("the van reservation form shows when the van is taken and month view fills its space", async ({
  page,
}) => {
  await page.goto("/fi/pakuvaraus");
  await expect(
    page.getByRole("textbox", { name: "Koko nimi", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Lähetä varauspyyntö", exact: true }),
  ).toBeVisible();
  // The fake pakuvaraus has the van taken all of this week
  await expect(
    page.locator(".rbc-event", { hasText: "Varattu" }).first(),
  ).toBeVisible();

  await test.step("the van calendar's month view fills its space", async () => {
    await page.getByRole("button", { name: "Kuukausi", exact: true }).click();
    // A month has at least four weeks, each a row as tall as the others
    const firstWeek = await page
      .locator(".rbc-month-row")
      .first()
      .boundingBox();
    expect(firstWeek?.height).toBeGreaterThan(50);
  });
});

/**
 * The middles of half hours in the van calendar's week view, given as [day,
 * half hour], with the first in the middle of the window. The others must fit
 * on screen with it.
 */
async function vanHalfHours(page: Page, ...halfHours: [number, number][]) {
  const slots = halfHours.map(([day, halfHour]) =>
    page
      .locator(".rbc-day-slot")
      .nth(day)
      .locator(".rbc-time-slot")
      .nth(halfHour),
  );
  // Clear of the page's fixed header
  await slots[0].evaluate((element) => {
    element.scrollIntoView({ block: "center" });
  });
  return Promise.all(
    slots.map(async (slot) => {
      const box = await slot.boundingBox();
      if (!box) throw new Error("The calendar has no such half hour");
      // The reservations are drawn in a layer over the half hours
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    }),
  );
}

// A column header reads like "08\nti"
const vanDayOfMonth = async (page: Page, day: number) =>
  (await page.locator(".rbc-time-header .rbc-header").nth(day).innerText())
    .trim()
    .slice(0, 2);

/** Opens a week of the van calendar with no reservations in it. */
async function openFreeVanWeek(page: Page) {
  await page.goto("/fi/pakuvaraus");
  // The fake pakuvaraus has the van taken until a week from now
  const next = page.getByRole("button", { name: "Seuraava", exact: true });
  await next.click();
  await next.click();
}

// From 10:00 on the second day of the week to the half hour that starts at
// 14:00 on the fourth
async function expectSecondToFourthDay(page: Page) {
  await expect(
    page.getByRole("textbox", { name: "Alkaa", exact: true }),
  ).toHaveValue(new RegExp(`-${await vanDayOfMonth(page, 1)}T10:00$`));
  await expect(
    page.getByRole("textbox", { name: "Päättyy", exact: true }),
  ).toHaveValue(new RegExp(`-${await vanDayOfMonth(page, 3)}T14:30$`));
}

test("the van calendar's toolbar fits on one line", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  // Among the longest labels: "marraskuu 2026" and a week of two months
  await page.clock.setFixedTime(new Date("2026-11-30T12:00:00+02:00"));
  for (const [path, views] of [
    ["/fi/pakuvaraus", ["Kuukausi", "Viikko", "Päivä"]],
    ["/en/van-reservation", ["Month", "Week", "Day"]],
  ] as const) {
    await page.goto(path);
    for (const view of views) {
      await page.getByRole("button", { name: view, exact: true }).click();
      const [navigation, viewButtons] = await page
        .locator(".rbc-toolbar .rbc-btn-group")
        .evaluateAll((groups) =>
          groups.map((group) => group.getBoundingClientRect().top),
        );
      expect(viewButtons, `${path} ${view}`).toBe(navigation);
    }
  }
});

test("picking and cancelling multi-day reservations in the van calendar", async ({
  page,
}) => {
  await openFreeVanWeek(page);
  const selected = page.locator(".rbc-event", { hasText: "Valittu" });

  await test.step("two clicks pick a reservation of several days", async () => {
    for (const halfHour of [
      [1, 20],
      [3, 28],
    ] as const) {
      const [{ x, y }] = await vanHalfHours(page, [...halfHour]);
      await page.mouse.click(x, y);
    }
    await expectSecondToFourthDay(page);
  });

  for (const backwards of [false, true]) {
    await test.step(`a drag across days ${backwards ? "backwards " : ""}picks a reservation of several days`, async () => {
      const [first, second, earlier] = await vanHalfHours(
        page,
        [1, 20],
        [3, 28],
        [5, 20],
      );
      const [start, end] = backwards ? [second, first] : [first, second];
      await page.mouse.click(earlier.x, earlier.y);
      await expect(selected).toHaveCount(1);

      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      // The calendar takes the start from where the drag first moves to, so that
      // stays within the half hour
      await page.mouse.move(start.x + 10, start.y);
      // The drag replaces the selection as soon as it starts
      await expect(selected).toHaveCount(0);
      await page.mouse.move(end.x, end.y, { steps: 10 });
      // The drag is drawn over the days it covers before it is let go
      const drawn = page.locator(".rbc-event");
      await expect(drawn).toHaveCount(3);
      const fontSize = (locator: typeof drawn) =>
        locator.evaluate((element) => getComputedStyle(element).fontSize);
      expect(await fontSize(drawn.locator(".rbc-event-label").first())).toBe(
        await fontSize(drawn.first()),
      );
      await page.mouse.up();
      await expectSecondToFourthDay(page);
    });
  }

  await test.step("a cancelled drag keeps the selection", async () => {
    const [start, end, picked] = await vanHalfHours(
      page,
      [1, 20],
      [3, 28],
      [5, 20],
    );
    const startField = page.getByRole("textbox", {
      name: "Alkaa",
      exact: true,
    });
    await page.mouse.click(picked.x, picked.y);
    await expect(selected).toHaveCount(1);
    const pickedStart = await startField.inputValue();

    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + 10, start.y);
    await page.mouse.move(end.x, end.y, { steps: 10 });
    await expect(selected).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await expect(selected).toHaveCount(1);
    await expect(startField).toHaveValue(pickedStart);
  });
});

test("calendar weekday headers use short abbreviations and stack date over weekday in week view", async ({
  page,
}) => {
  const finnishWeekdays = ["ma", "ti", "ke", "to", "pe", "la", "su"];
  const englishWeekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  const expectStackedWeekHeaders = async (weekdays: string[]) => {
    const headers = page.locator(".rbc-time-header .rbc-header");
    await expect(headers).toHaveCount(7);
    const lines = await headers.evaluateAll((elements) =>
      elements.map((element) => ({
        lines: (element as HTMLElement).innerText
          .trim()
          .split("\n")
          .map((part) => part.trim()),
        overflows:
          element.scrollWidth > element.clientWidth ||
          element.scrollHeight > element.clientHeight,
      })),
    );
    expect(lines.map((header) => header.lines[1])).toEqual(weekdays);
    for (const header of lines) {
      expect(header.lines).toHaveLength(2);
      expect(header.lines[0]).toMatch(/^\d{2}$/);
      expect(header.overflows).toBe(false);
    }
  };

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/fi/pakuvaraus");
  await page.getByRole("button", { name: "Viikko", exact: true }).click();
  await expectStackedWeekHeaders(finnishWeekdays);

  await page.getByRole("button", { name: "Kuukausi", exact: true }).click();
  const monthHeaders = page.locator(".rbc-month-header .rbc-header");
  await expect(monthHeaders).toHaveText(finnishWeekdays);
  expect(
    await monthHeaders.evaluateAll((elements) =>
      elements.some((element) => element.scrollWidth > element.clientWidth),
    ),
  ).toBe(false);

  await page.goto("/fi/tapahtumat");
  await expect(page.locator(".rbc-month-header .rbc-header")).toHaveText(
    finnishWeekdays,
  );
  await page.getByRole("button", { name: "Viikko", exact: true }).click();
  await expectStackedWeekHeaders(finnishWeekdays);

  await page.goto("/en/van-reservation");
  await page.getByRole("button", { name: "Week", exact: true }).click();
  await expectStackedWeekHeaders(englishWeekdays);
  await page.getByRole("button", { name: "Month", exact: true }).click();
  await expect(page.locator(".rbc-month-header .rbc-header")).toHaveText(
    englishWeekdays,
  );
});

test("a navigation link to a page of this site keeps the visitor's language", async ({
  page,
}) => {
  // Straight to an English page, so no cookie remembers a language
  await page.goto("/en");
  const menu = page.getByRole("button", { name: "Guild", exact: true });
  // A hover before hydration is lost, so repeat it until the menu opens
  await expect(async () => {
    await page.mouse.move(0, 0);
    await menu.hover();
    await expect(menu).toHaveAttribute("aria-expanded", "true", {
      timeout: 1000,
    });
  }).toPass();
  const opened = page.waitForEvent("popup");
  await page
    .getByRole("link", { name: "Van reservation", exact: true })
    .click();
  await expect(await opened).toHaveURL(/\/en\/van-reservation$/);
});

test("mobile navigation opens and follows a link", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/fi");
  await page.getByRole("button", { name: "Avaa valikko", exact: true }).click();
  const menu = page.getByRole("dialog");
  await expect(menu).toBeVisible();
  // A native <summary>, which has no ARIA role of its own
  await menu.locator("summary", { hasText: /^Kilta$/ }).click();
  await menu.getByRole("link", { name: "Opinnot", exact: true }).click();
  await expect(page).toHaveURL(/\/fi\/kilta\/opinnot$/);
  await expect(
    page.getByRole("heading", { name: "Opinnot", exact: true }),
  ).toBeVisible();
  await expect(menu).not.toBeVisible();
});

async function fetchHeroURLs(request: APIRequestContext) {
  const landingPage = (await (
    await request.get("/api/globals/landing-page?depth=1")
  ).json()) as { heroImages: { image: { url: string } }[] };
  return new Set(landingPage.heroImages.map(({ image }) => image.url));
}

test("the landing page downloads only the hero images it is about to show", async ({
  page,
}) => {
  const heroURLs = await fetchHeroURLs(page.request);
  expect(heroURLs.size).toBeGreaterThan(2);

  const downloaded = new Set<string>();
  page.on("request", (request) => {
    const url = new URL(request.url());
    const source = url.searchParams.get("url");
    if (url.pathname === "/_next/image" && source && heroURLs.has(source)) {
      downloaded.add(source);
    }
  });
  await page.clock.install();
  await page.goto("/fi", { waitUntil: "networkidle" });
  // The current image and the next one
  expect(downloaded.size).toBe(2);

  await page.clock.runFor(15_000);
  await expect.poll(() => downloaded.size).toBe(3);
});

test("the landing page hero starts from a random photo on each visit", async ({
  page,
}) => {
  const heroURLs = await fetchHeroURLs(page.request);

  async function startingPhoto(random: number) {
    const initScript = await page.addInitScript((value) => {
      Math.random = () => value;
    }, random);
    try {
      await page.goto("/fi");
      const shownPhotos = () =>
        page
          .locator('main img[src^="/_next/image"]')
          .evaluateAll((images) =>
            images
              .filter((image) => getComputedStyle(image).opacity !== "0")
              .map((image) =>
                new URL((image as HTMLImageElement).src).searchParams.get(
                  "url",
                ),
              ),
          )
          .then((sources) => sources.filter((source) => heroURLs.has(source!)));
      await expect.poll(shownPhotos).toHaveLength(1);
      const [photo] = await shownPhotos();
      return photo;
    } finally {
      await initScript.dispose();
    }
  }

  expect(await startingPhoto(0)).not.toBe(await startingPhoto(0.99));
});

test("landing page images load through Payload and Next image optimization", async ({
  page,
}) => {
  await page.goto("/fi");
  const images = page.locator("img:visible");
  await expect(images.first()).toBeVisible();
  expect(await images.count()).toBeGreaterThan(1);
  for (const image of await images.all()) {
    await image.scrollIntoViewIfNeeded();
    await expect(image).toHaveJSProperty("complete", true);
    await expect
      .poll(
        () =>
          image.evaluate((element: HTMLImageElement) => element.naturalWidth),
        {
          message: `Image failed to load: ${await image.getAttribute("src")}`,
        },
      )
      .toBeGreaterThan(0);
  }
  // Ensure this covers CMS media and the optimizer, not just bundled icons.
  await expect(
    page.locator('img[src^="/_next/image?"]:visible').first(),
  ).toHaveJSProperty("complete", true);
  const mediaURL = await page
    .locator('img[src^="/api/media/file/"]')
    .first()
    .evaluate((element: HTMLImageElement) => element.src);
  const mediaResponse = await page.request.get(mediaURL);
  expect(mediaResponse.ok()).toBe(true);
  expect(mediaResponse.headers()["content-type"]).toMatch(/^image\//);
});

test("admin explains why password recovery is unavailable", async ({
  page,
}) => {
  await page.goto("/admin/forgot");
  await expect(
    page.getByRole("heading", { name: "Password recovery is disabled." }),
  ).toBeVisible();
  await expect(page.locator("form")).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Back to login" }),
  ).toHaveAttribute("href", "/admin/login");
});

test("admin login offers Google sign-in and a generic error", async ({
  page,
}) => {
  await page.goto("/admin/login?oidc_error=sign_in_failed");
  const link = page.getByRole("link", { name: "Sign in with Google" });
  await expect(link).toHaveAttribute(
    "href",
    "/api/users/oauth/google/authorize",
  );
  await expect(
    page.getByText("Google sign-in failed. Please try again."),
  ).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/admin$/);
});

test("media upload rejects files over 20 MB and accepts valid images", async ({
  page,
}) => {
  await page.context().addCookies([
    {
      name: "payload-token",
      value: process.env.E2E_ADMIN_TOKEN!,
      url: process.env.E2E_BASE_URL!,
    },
  ]);
  await page.goto("/admin/collections/media/create?locale=fi");

  const fileInput = page.locator('input[type="file"]');
  const alert = page.getByRole("alert").filter({ hasText: "max 20 MB" });

  // Retry until the form hydrates and attaches the file change handler.
  await expect(async () => {
    await fileInput.setInputFiles({
      name: "oversized.png",
      mimeType: "image/png",
      buffer: Buffer.alloc(20 * 1024 * 1024 + 1),
    });
    await expect(alert).toContainText("oversized.png is 20.1 MB (max 20 MB).", {
      timeout: 1000,
    });
  }).toPass();

  await fileInput.setInputFiles({
    name: "valid-upload.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  await expect(alert).toHaveCount(0);

  await page.locator("#field-alt").fill("Valid upload");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Media successfully created.")).toBeVisible();
});
