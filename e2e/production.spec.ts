import { test, expect, type APIRequestContext } from "@playwright/test";
import { expectSecurityHeaders } from "./security-headers";

const cmsPage = "/fi/kilta/saannot";

// A fresh query string gives each run its own cache entries, which the app ignores.
const fresh = (path: string) =>
  `${path}${path.includes("?") ? "&" : "?"}smoke=${Date.now()}-${Math.random()}`;

async function getTwice(
  request: APIRequestContext,
  url: string,
  headers: Record<string, string> = {},
) {
  const first = await request.get(url, { headers, maxRedirects: 0 });
  const second = await request.get(url, { headers, maxRedirects: 0 });
  return [first, second] as const;
}

// Run first so its 61 s TTL wait overlaps with the rest of the suite.
test("the edge refreshes a cached page within a minute", async ({
  request,
}) => {
  test.setTimeout(120_000);
  const url = fresh(cmsPage);
  await getTwice(request, url);
  await new Promise((resolve) => setTimeout(resolve, 61_000));

  const later = await request.get(url);
  if (later.headers()["cf-cache-status"] === "HIT") {
    expect(Number(later.headers()["age"])).toBeLessThanOrEqual(60);
  }
});

for (const path of [cmsPage, "/fi"]) {
  test(`${path} is served from the edge cache`, async ({ request }) => {
    const [, second] = await getTwice(request, fresh(path));

    expect(second.status()).toBe(200);
    expect(second.headers()["cf-cache-status"]).toBe("HIT");
    // The edge must keep the headers the app sent
    expectSecurityHeaders(second.headers());
  });
}

for (const path of [
  "/",
  "/admin",
  "/api/pages?limit=1",
  "/api/globals/footer",
  "/fi/signups/smoke/test",
]) {
  test(`${path} is never served from the edge cache`, async ({ request }) => {
    const [, second] = await getTwice(request, fresh(path));
    expect(second.headers()["cf-cache-status"]).not.toBe("HIT");
  });
}

test("preview requests skip the edge cache", async ({ request }) => {
  const url = fresh(cmsPage);
  await getTwice(request, url);

  const preview = await request.get(url, {
    headers: { Cookie: "__prerender_bypass=smoke" },
  });
  expect(preview.headers()["cf-cache-status"]).not.toBe("HIT");
});

test("a browser gets a compressed page even after a request without compression", async ({
  request,
}) => {
  // Cloudflare keeps the origin's bytes to preserve strong ETags, so it must
  // cache a separate copy per compression instead of serving the first one
  const url = fresh(cmsPage);
  await request.get(url, { headers: { "Accept-Encoding": "identity" } });

  const browser = await request.get(url, {
    headers: { "Accept-Encoding": "gzip, deflate, br, zstd" },
  });
  expect(browser.headers()["content-encoding"]).toMatch(/^(gzip|br|zstd)$/);
});

test("the edge answers a matching conditional request with 304", async ({
  request,
}) => {
  const url = fresh(cmsPage);
  const [, cached] = await getTwice(request, url);
  const etag = cached.headers()["etag"];
  expect(etag).toBeTruthy();

  const conditional = await request.get(url, {
    headers: { "If-None-Match": etag },
  });
  expect(conditional.status()).toBe(304);
});

test("assets referenced by a cached page exist", async ({ request }) => {
  const [, cached] = await getTwice(request, cmsPage);
  const assets = [
    ...new Set((await cached.text()).match(/\/_next\/static\/[^"'\s)]+/g)),
  ];
  expect(assets.length).toBeGreaterThan(0);

  await Promise.all(
    assets.map(async (asset) => {
      expect((await request.get(asset)).status(), asset).toBe(200);
    }),
  );
});

test("optimized images are cached at the edge once per format", async ({
  request,
}) => {
  // The hero photos are chosen in the browser, so they are not in the page's HTML
  const landingPage = (await (
    await request.get("/api/globals/landing-page?depth=1")
  ).json()) as { heroImages: { image: { url: string } }[] };
  const [photo] = landingPage.heroImages;
  if (!photo) throw new Error("The landing page has no hero photos");
  const url = fresh(
    `/_next/image?url=${encodeURIComponent(photo.image.url)}&w=1920&q=50`,
  );
  const webp = { Accept: "image/avif,image/webp,*/*" };
  const any = { Accept: "*/*" };

  // A browser caches the WebP copy first, which must not reach other clients
  await getTwice(request, url, webp);
  const [anyFirst, anySecond] = await getTwice(request, url, any);
  for (const response of [anyFirst, anySecond]) {
    expect(response.headers()["content-type"]).not.toBe("image/webp");
  }
  expect(anySecond.headers()["cf-cache-status"]).toBe("HIT");

  const webpAgain = await request.get(url, { headers: webp });
  expect(webpAgain.headers()["content-type"]).toBe("image/webp");
  expect(webpAgain.headers()["cf-cache-status"]).toBe("HIT");
});
