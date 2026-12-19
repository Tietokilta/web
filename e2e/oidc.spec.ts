import { randomUUID } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "./fixtures";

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

test("links a verified email once, keeping the local user and API key", async ({
  request,
}) => {
  const email = "local-editor@example.org";
  const apiKey = randomUUID();
  const password = randomUUID();
  const created = await request.post("/api/users", {
    headers: { Authorization: `JWT ${process.env.E2E_ADMIN_TOKEN}` },
    data: {
      email,
      password,
      apiKey,
      enableAPIKey: true,
      googleIdentityKey: "ignored",
    },
  });
  expect(created.ok()).toBe(true);
  const { doc } = await created.json();
  expect(doc.googleIdentityKey).toBeUndefined();
  const first = await signIn(request, "editor", email.toUpperCase());
  expect(first.location).toBe("/admin");
  const googleIdentityKey = `${first.issuer}\0editor`;
  expect(await me(request)).toMatchObject({ id: doc.id, googleIdentityKey });
  await request.patch(`/api/users/${doc.id}`, {
    data: { googleIdentityKey: "ignored" },
  });
  await request.post("/api/users/logout");
  expect((await signIn(request, "other", email)).location).toBe(failure);
  expect(await me(request)).toBeNull();
  expect(
    (await signIn(request, "editor", "changed@example.org")).location,
  ).toBe("/admin");
  expect(await me(request)).toMatchObject({
    id: doc.id,
    googleIdentityKey,
    email,
  });
  await request.post("/api/users/logout");
  expect(
    await me(request, { Authorization: `users API-Key ${apiKey}` }),
  ).toMatchObject({ id: doc.id });
  const login = await request.post("/api/users/login", {
    data: { email, password },
  });
  expect(login.ok()).toBe(true);
  expect(await me(request)).toMatchObject({ id: doc.id });
});

test("creates a Google editor with a revocable Payload session and draft preview", async ({
  request,
}) => {
  const { location, issuer } = await signIn(request, "new", "New@example.org");
  expect(location).toBe("/admin");
  const user = await me(request);
  expect(user).toMatchObject({
    email: "new@example.org",
    googleIdentityKey: `${issuer}\0new`,
  });
  const { cookies } = await request.storageState();
  const token = cookies.find(({ name }) => name === "payload-token")!.value;
  const [header, claims] = token
    .split(".")
    .map((part) => Buffer.from(part, "base64url").toString());
  expect(JSON.parse(header).authVersion).toBe(1);
  expect(JSON.parse(claims).googleIdentityKey).toBeUndefined();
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
