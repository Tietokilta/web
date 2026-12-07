import type { APIRequestContext, Page } from "@playwright/test";
import { test, expect } from "./fixtures";

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors(), "Uncaught browser errors").toEqual([]);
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

for (const [url, heading] of [
  ["/fi/kilta/saannot", "Säännöt"],
  ["/en/guild/rules", "Rules"],
  ["/fi/kilta/opinnot", "Opinnot"],
  ["/fi/viikkotiedotteet", "Viikkotiedotteet"],
  ["/en/weekly-newsletters/csg-weekly-mail-192024", "CSG Weekly mail 19/2024"],
]) {
  test(`seeded page ${url} renders`, async ({ page }) => {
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
  test(`event page ${url} renders from Ilmomasiina`, async ({ page }) => {
    const response = await page.goto(url);
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { name: "E2E-testitapahtuma", exact: true }),
    ).toBeVisible();
  });
}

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

test("the landing page pages through upcoming events", async ({ page }) => {
  await page.goto("/fi");
  await expect(shownEvents(page)).toHaveText(firstEventPage);

  await eventPagination(page).getByRole("link", { name: /2$/ }).click();
  await expect(page).toHaveURL(/\/fi\/?\?page=2$/);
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
  test(`the landing page shows the first events for page ${invalid}`, async ({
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

  await eventPagination(page).getByRole("link", { name: /2$/ }).click();
  await expect(shownEvents(page)).toHaveText(secondEventPage);
});

for (const url of ["/en", "/en?page=2"]) {
  test(`${url} links to its canonical page and translations`, async ({
    page,
  }) => {
    await page.goto(url);
    const linkedPath = async (selector: string) => {
      const { pathname, search } = new URL(
        (await page.locator(selector).getAttribute("href")) ?? "",
        "http://localhost",
      );
      return pathname + search;
    };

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

test("the landing page can switch languages", async ({ page }) => {
  await page.goto("/fi");
  await page.getByRole("link", { name: "In English", exact: true }).click();
  await expect(page).toHaveURL(/\/en$/);
  await expect(
    page.getByRole("heading", { name: "Tietokilta", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Guild", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Suomeksi", exact: true }).click();
  await expect(page).toHaveURL(/\/fi$/);
});

test("the root redirects to the language chosen earlier", async ({ page }) => {
  await page.goto("/fi");
  await page.getByRole("link", { name: "In English", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Guild", exact: true }),
  ).toBeVisible();
  await page.goto("/");
  await expect(page).toHaveURL(/\/en$/);
});

test("the events page shows the event calendar", async ({ page }) => {
  await page.goto("/fi/tapahtumat");
  await expect(page.locator(".rbc-calendar")).toBeVisible();
});

test("the events page downloads the calendar feed only when asked", async ({
  page,
}) => {
  const feedRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/next_api/ilmo-calendar") {
      feedRequests.push(request.url());
    }
  });
  await page.goto("/fi/tapahtumat", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Tilaa kalenteri" }).hover();
  await page.waitForLoadState("networkidle");

  expect(feedRequests).toEqual([]);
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

test("the van reservation form shows when the van is taken", async ({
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
});

test("two clicks in the van calendar pick a reservation of several days", async ({
  page,
}) => {
  await page.goto("/fi/pakuvaraus");
  // The fake pakuvaraus has the van taken until a week from now
  const next = page.getByRole("button", { name: "Seuraava", exact: true });
  await next.click();
  await next.click();

  const clickHalfHour = async (day: number, halfHour: number) => {
    const slot = page
      .locator(".rbc-day-slot")
      .nth(day)
      .locator(".rbc-time-slot")
      .nth(halfHour);
    // To the middle of the window, clear of the page's fixed header
    await slot.evaluate((element) => {
      element.scrollIntoView({ block: "center" });
    });
    const box = await slot.boundingBox();
    if (!box) throw new Error("The calendar has no such half hour");
    // The reservations are drawn in a layer over the half hours
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  };
  // A column header reads like "08\nti"
  const dayOfMonth = async (day: number) =>
    (await page.locator(".rbc-time-header .rbc-header").nth(day).innerText())
      .trim()
      .slice(0, 2);

  // From 10:00 on the second day of the week to the half hour that starts at
  // 14:00 on the fourth
  await clickHalfHour(1, 20);
  await clickHalfHour(3, 28);
  await expect(
    page.getByRole("textbox", { name: "Alkaa", exact: true }),
  ).toHaveValue(new RegExp(`-${await dayOfMonth(1)}T10:00$`));
  await expect(
    page.getByRole("textbox", { name: "Päättyy", exact: true }),
  ).toHaveValue(new RegExp(`-${await dayOfMonth(3)}T14:30$`));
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
  context,
}) => {
  const heroURLs = await fetchHeroURLs(context.request);

  async function startingPhoto(random: number) {
    const page = await context.newPage();
    await page.addInitScript((value) => {
      Math.random = () => value;
    }, random);
    await page.goto("/fi");
    const shownPhotos = () =>
      page
        .locator('main img[src^="/_next/image"]')
        .evaluateAll((images) =>
          images
            .filter((image) => getComputedStyle(image).opacity !== "0")
            .map((image) =>
              new URL((image as HTMLImageElement).src).searchParams.get("url"),
            ),
        )
        .then((sources) => sources.filter((source) => heroURLs.has(source!)));
    await expect.poll(shownPhotos).toHaveLength(1);
    const [photo] = await shownPhotos();
    await page.close();
    return photo;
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

for (const [path, contentType] of [
  ["/.well-known/security.txt", /^text\/plain/],
  ["/favicon.ico", /^image\//],
  ["/apple-touch-icon.png", /^image\/png/],
  ["/robots.txt", /^text\/plain/],
] as const) {
  test(`${path} is served as a file, not a page`, async ({ request }) => {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toMatch(contentType);
  });
}
