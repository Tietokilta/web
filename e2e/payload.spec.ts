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

test("a conflicting draft keeps its slug and needs a free URL to publish", async ({
  request,
}) => {
  const headers = { Authorization: `JWT ${process.env.E2E_ADMIN_TOKEN}` };
  const existing = await request.get("/api/pages", {
    params: { depth: 0, "where[path][equals]": "/fi/kilta/saannot" },
  });
  expect(existing.ok()).toBe(true);
  const {
    docs: [rules],
  } = await existing.json();
  expect(rules?.topic?.value).toBeTruthy();
  const draft = await request.post("/api/pages?locale=fi&draft=true", {
    headers,
    data: {
      title: "Test rules",
      description: "Test page",
      type: "events-list",
      topic: rules.topic,
      slug: rules.slug,
    },
  });
  expect(draft.ok(), await draft.text()).toBe(true);
  const { doc } = await draft.json();
  expect(doc.slug).toBe("saannot");
  expect(doc.path).toBeFalsy();

  const url = `/api/pages/${doc.id}?locale=fi`;
  const autosave = await request.patch(`${url}&draft=true&autosave=true`, {
    headers,
    data: { description: "Edited draft" },
  });
  expect(autosave.ok(), await autosave.text()).toBe(true);
  expect((await autosave.json()).doc.path).toBeFalsy();

  const conflict = await request.patch(url, {
    headers,
    data: { _status: "published" },
  });
  expect(conflict.status(), await conflict.text()).toBe(400);
  const [error] = (await conflict.json()).errors[0].data.errors;
  expect(error.path).toBe("slug");
  expect(error.message).toContain("/fi/kilta/saannot");
  expect(error.message).toContain(
    `/admin/collections/pages/${rules.id}?locale=fi`,
  );
  expect(error.message).toContain("saannot-2");

  for (const edit of [
    { slug: "saannot-2" },
    { description: "New description" },
  ]) {
    const published = await request.patch(url, {
      headers,
      data: { ...edit, _status: "published" },
    });
    expect(published.ok(), await published.text()).toBe(true);
    expect((await published.json()).doc.path).toBe("/fi/kilta/saannot-2");
  }

  // Publishing in Finnish also publishes pending English edits.
  const english = await request.patch(
    `/api/pages/${doc.id}?locale=en&draft=true`,
    {
      headers,
      data: { title: "Rules", slug: "rules", description: "English rules" },
    },
  );
  expect(english.ok(), await english.text()).toBe(true);
  const publishBoth = await request.patch(url, {
    headers,
    data: { _status: "published" },
  });
  expect(publishBoth.status(), await publishBoth.text()).toBe(400);
  const live = await request.get(url);
  expect((await live.json()).path).toBe("/fi/kilta/saannot-2");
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
