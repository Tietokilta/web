import { test, expect } from "./fixtures";

// Every client component receives its props inside the page's HTML, so data
// that only the server needs must not reach them.
const htmlBudget = 300_000;

test("the admin can find a seeded page by ID and topic in drafts", async ({
  request,
}) => {
  const pages = await request.get("/api/pages", {
    params: { depth: 0, "where[path][equals]": "/fi/kilta/saannot" },
  });
  expect(pages.ok()).toBe(true);
  const {
    docs: [page],
  } = await pages.json();

  const drafts = await request.get("/api/pages", {
    headers: { Authorization: `JWT ${process.env.E2E_ADMIN_TOKEN}` },
    params: {
      draft: true,
      depth: 0,
      "where[id][in]": page.id,
      "where[topic.value][equals]": page.topic.value,
    },
  });
  expect(drafts.ok()).toBe(true);
  expect((await drafts.json()).docs).toMatchObject([{ id: page.id }]);
});

for (const url of [
  "/fi/kilta/saannot",
  "/en/guild/rules",
  "/fi/viikkotiedotteet",
  "/fi",
]) {
  test(`${url} stays within the HTML budget`, async ({ request }) => {
    const html = await (await request.get(url)).body();
    expect(html.length).toBeLessThanOrEqual(htmlBudget);
  });
}

const linkedPageFields = ["id", "title", "path", "icon", "description"];

function linkedPages(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) return value.flatMap(linkedPages);
  if (!value || typeof value !== "object") return [];
  const object = value as Record<string, unknown>;
  const isPage = "path" in object && "title" in object;
  return [
    ...(isPage ? [object] : []),
    ...Object.values(object).flatMap(linkedPages),
  ];
}

for (const global of ["main-navigation", "footer", "landing-page"]) {
  test(`pages linked from ${global} carry only what links need`, async ({
    request,
  }) => {
    const response = await request.get(
      `/api/globals/${global}?locale=fi&depth=10`,
    );
    const pages = linkedPages(await response.json());
    expect(pages.length).toBeGreaterThan(0);

    for (const page of pages) {
      expect(
        Object.keys(page).filter((key) => !linkedPageFields.includes(key)),
        String(page.path),
      ).toEqual([]);
    }
  });
}

// Raw bytes of the scripts a page loads up front; modern browsers skip nomodule scripts
const scriptBudget = 1_100_000;

for (const url of ["/fi/kilta/saannot", "/fi"]) {
  test(`${url} stays within the JavaScript budget`, async ({ request }) => {
    const html = await (await request.get(url)).text();
    const sources = new Set(
      [...html.matchAll(/<script(?![^>]*nomodule)[^>]*src="([^"]+\.js)"/g)].map(
        (match) => match[1],
      ),
    );
    let bytes = 0;
    for (const source of sources) {
      bytes += (await (await request.get(source)).body()).length;
    }
    expect(bytes).toBeLessThanOrEqual(scriptBudget);
  });
}
