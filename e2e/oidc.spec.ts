import { randomUUID } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";
import { admin, expect, test, unlinkedEditor } from "./fixtures";

const path = "/api/users/oauth/google";
const noRedirect = { maxRedirects: 0 };
const failure = "/admin/login?oidc_error=sign_in_failed";

async function signIn(
  request: APIRequestContext,
  sub: string,
  email: string,
  mode = "",
) {
  const start = await request.get(`${path}/authorize`, noRedirect);
  expect(start.status()).toBe(302);
  const provider = new URL(start.headers().location);
  const params = provider.searchParams;
  expect(params.get("redirect_uri")).toBe(
    new URL(`${path}/callback`, start.url()).href,
  );
  expect(params.get("scope")).toBe("openid email");
  expect(params.get("client_id")).toBe("e2e-google.apps.example.org");
  expect(params.get("response_type")).toBe("code");
  expect(params.get("nonce")).toBeTruthy();
  expect(params.get("state")).toBeTruthy();
  params.set("sub", sub);
  params.set("email", email);
  params.set("mode", mode);
  if (mode === "bad-pkce") params.set("code_challenge", "wrong");
  const consent = await request.get(provider.href, noRedirect);
  expect(consent.status()).toBe(302);
  const callback = await request.get(consent.headers().location, noRedirect);
  expect(callback.status()).toBe(302);
  expect(callback.headers()["set-cookie"]).toMatch(
    /oidc-google=;[^\n]*Max-Age=0/,
  );
  const { cookies } = await request.storageState();
  expect(cookies.some(({ name }) => name === "oidc-google")).toBe(false);
  return { location: callback.headers().location, issuer: provider.origin };
}

async function me(
  request: APIRequestContext,
  headers?: Record<string, string>,
) {
  const response = await request.get("/api/users/me", { headers });
  expect(response.ok()).toBe(true);
  return (await response.json()).user;
}

test("links a verified email once without enabling local login", async ({
  request,
}) => {
  const { id, email } = unlinkedEditor;
  const first = await signIn(request, "editor", email.toUpperCase());
  expect(first.location).toBe("/admin");
  const googleIdentityKey = `${first.issuer}\0editor`;
  expect(await me(request)).toMatchObject({ id, googleIdentityKey });
  await request.post("/api/users/logout");
  expect((await signIn(request, "other", email)).location).toBe(failure);
  expect(await me(request)).toBeNull();
  expect(
    (await signIn(request, "editor", "changed@example.org")).location,
  ).toBe("/admin");
  expect(await me(request)).toMatchObject({ id, googleIdentityKey, email });
  await request.post("/api/users/logout");
  const login = await request.post("/api/users/login", {
    data: { email, password: admin.password },
  });
  expect(login.status()).toBe(401);
  expect(await me(request)).toBeNull();
});

test("rejects legacy API keys and password recovery", async ({ request }) => {
  expect(
    await me(request, {
      Authorization: `users API-Key ${process.env.E2E_API_KEY}`,
    }),
  ).toBeNull();
  const forgot = await request.post("/api/users/forgot-password", {
    data: { email: unlinkedEditor.email },
  });
  expect(forgot.status()).toBe(403);
  const reset = await request.post("/api/users/reset-password", {
    data: { token: process.env.E2E_RESET_TOKEN, password: randomUUID() },
  });
  expect(reset.status()).toBe(403);
  expect(await me(request)).toBeNull();
});

for (const editor of ["admin", "google"]) {
  test(`${editor} can read users but cannot manage them`, async ({
    request,
  }) => {
    expect((await request.get("/api/users")).status()).toBe(403);
    const headers =
      editor === "admin"
        ? { Authorization: `JWT ${process.env.E2E_ADMIN_TOKEN}` }
        : undefined;
    if (editor === "google") {
      expect(
        (await signIn(request, "reader", "reader@example.org")).location,
      ).toBe("/admin");
    }
    const user = await me(request, headers);
    expect(user.localLoginAllowed).toBe(editor === "admin");
    const users = await request.get("/api/users", { headers });
    expect(users.ok()).toBe(true);
    expect((await users.json()).docs).toContainEqual(
      expect.objectContaining(unlinkedEditor),
    );

    const create = await request.post("/api/users", {
      headers,
      data: { email: `${editor}-created@example.org`, password: randomUUID() },
    });
    expect(create.status()).toBe(403);
    const update = await request.patch(`/api/users/${user.id}`, {
      headers,
      data: { localLoginAllowed: true, rekisteriIdentityKey: "ignored" },
    });
    expect(update.status()).toBe(403);
    const unlock = await request.post("/api/users/unlock", {
      headers,
      data: { email: user.email },
    });
    expect(unlock.status()).toBe(403);
    expect(
      (await request.delete(`/api/users/${user.id}`, { headers })).status(),
    ).toBe(403);
  });
}

test("a Google editor can select another user as news author and edit the news", async ({
  request,
}) => {
  expect((await signIn(request, "writer", "writer@example.org")).location).toBe(
    "/admin",
  );
  const users = await request.get("/api/users", {
    params: { "where[email][equals]": admin.email },
  });
  const {
    docs: [author],
  } = await users.json();
  expect(author.email).toBe(admin.email);
  const news = await request.get("/api/news?limit=1&depth=0&locale=fi");
  const {
    docs: [article],
  } = await news.json();
  const created = await request.post("/api/news?depth=0&locale=fi", {
    data: {
      title: "Google editor",
      slug: "google-editor",
      excerpt: "News",
      author: author.id,
      content: article.content,
    },
  });
  expect(created.ok(), await created.text()).toBe(true);
  const { doc } = await created.json();
  expect(doc.author).toBe(author.id);
  const edited = await request.patch(`/api/news/${doc.id}?depth=0&locale=fi`, {
    data: { title: "Updated" },
  });
  expect(edited.ok()).toBe(true);
  expect((await edited.json()).doc).toMatchObject({
    title: "Updated",
    author: author.id,
  });
});

test("creates a Google editor with a revocable Payload session and draft preview", async ({
  request,
}) => {
  const { location, issuer } = await signIn(request, "new", "New@example.org");
  expect(location).toBe("/admin");
  const user = await me(request);
  expect(user).toMatchObject({
    email: "new@example.org",
    localLoginAllowed: false,
    googleIdentityKey: `${issuer}\0new`,
  });
  const { cookies } = await request.storageState();
  const token = cookies.find(({ name }) => name === "payload-token")!.value;
  const [header, claims] = token
    .split(".")
    .map((part) => Buffer.from(part, "base64url").toString());
  expect(JSON.parse(header).authVersion).toBe(1);
  expect(JSON.parse(claims).googleIdentityKey).toBeUndefined();
  expect(JSON.parse(claims).rekisteriIdentityKey).toBeUndefined();
  expect(JSON.parse(claims).localLoginAllowed).toBeUndefined();
  expect(user.sessions).toContainEqual(
    expect.objectContaining({ id: JSON.parse(claims).sid }),
  );

  const write = await request.post("/api/topics", {
    data: { slug: "oidc", title: "OIDC" },
  });
  expect(write.ok()).toBe(true);
  const preview = await request.get("/next_api/preview?url=/fi", noRedirect);
  expect(preview.status()).toBe(307);
  expect(preview.headers()["set-cookie"]).toContain("__prerender_bypass=");
  expect((await request.post("/api/users/logout")).ok()).toBe(true);
  expect(await me(request, { Cookie: `payload-token=${token}` })).toBeNull();
  const login = await request.post("/api/users/login", {
    data: { email: user.email, password: admin.password },
  });
  expect(login.status()).toBe(401);
});

for (const mode of [
  "unverified",
  "bad-state",
  "missing-state",
  "bad-nonce",
  "bad-pkce",
  "bad-signature",
  "access_denied",
]) {
  test(`rejects ${mode} and clears the transaction`, async ({ request }) => {
    const { location } = await signIn(
      request,
      mode,
      `${mode}@example.org`,
      mode,
    );
    expect(location).toBe(failure);
    expect(await me(request)).toBeNull();
  });
}

test("prefetch leaves the scoped transaction cookie alone", async ({
  request,
}) => {
  const start = await request.get(`${path}/authorize`, noRedirect);
  const cookie = start.headers()["set-cookie"];
  expect(cookie).toContain(`Path=${path}; HttpOnly; SameSite=Lax; Max-Age=300`);
  expect(cookie).not.toContain("Secure");
  const prefetches: Parameters<typeof request.get>[1][] = [
    { headers: { RSC: "1" } },
    { headers: { "Next-Router-Prefetch": "1" } },
    { headers: { "Next-Router-State-Tree": "[]" } },
    { params: { _rsc: "1" } },
  ];
  for (const options of prefetches) {
    const response = await request.get(`${path}/authorize`, {
      // Next redirects RSC requests once to add its cache key.
      maxRedirects: 1,
      ...options,
    });
    expect(response.status(), JSON.stringify(options)).toBe(204);
    expect(response.headers()["set-cookie"]).toBeUndefined();
  }
});

test("parallel sign-ins keep independent sessions for a linked editor", async ({
  request,
  playwright,
  baseURL,
}) => {
  const other = await playwright.request.newContext({ baseURL });
  const login = (context: APIRequestContext) =>
    signIn(context, "parallel", "parallel@example.org");
  try {
    expect((await login(request)).location).toBe("/admin");
    const { id } = await me(request);
    const results = await Promise.all([login(request), login(other)]);
    expect(results.map(({ location }) => location)).toEqual([
      "/admin",
      "/admin",
    ]);
    expect((await me(request)).sessions).toHaveLength(3);
    expect(await me(other)).toMatchObject({ id });
    expect((await request.post("/api/users/logout")).ok()).toBe(true);
    expect(await me(other)).toMatchObject({ id });
  } finally {
    await other.dispose();
  }
});
