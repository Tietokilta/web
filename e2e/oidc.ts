import { createHash, generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { text } from "node:stream/consumers";

function encode(value: unknown) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

export async function startFakeOidc(provider: "google" | "rekisteri") {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  const clientId = `e2e-${provider}.apps.example.org`;
  const clientSecret = `test_${randomUUID()}`;
  const codes = new Map<string, URLSearchParams>();
  const credentials = new Set([clientSecret]);

  const server = createServer(async (req, res) => {
    const { pathname, searchParams } = new URL(req.url ?? "/", issuer);
    const json = (body: unknown, status = 200) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(body));
    };
    if (pathname === "/.well-known/openid-configuration") {
      return json({
        issuer,
        authorization_endpoint: `${issuer}/authorize`,
        token_endpoint: `${issuer}/token`,
        token_endpoint_auth_methods_supported: [
          "client_secret_post",
          "client_secret_basic",
        ],
        jwks_uri: `${issuer}/jwks`,
        response_types_supported: ["code"],
        subject_types_supported: ["public"],
        id_token_signing_alg_values_supported: ["RS256"],
        code_challenge_methods_supported: ["S256"],
      });
    }
    if (pathname === "/jwks") {
      return json({
        keys: [
          { ...publicKey.export({ format: "jwk" }), kid: "test", alg: "RS256" },
        ],
      });
    }
    if (pathname === "/authorize") {
      // Each request carries its own test profile, even across parallel workers.
      const callback = new URL(searchParams.get("redirect_uri")!);
      const mode = searchParams.get("mode");
      const state = searchParams.get("state")!;
      if (mode !== "missing-state")
        callback.searchParams.set(
          "state",
          mode === "bad-state" ? "wrong" : state,
        );
      if (mode === "access_denied") {
        callback.searchParams.set("error", "access_denied");
      } else {
        const code = randomUUID();
        credentials.add(code);
        codes.set(code, searchParams);
        callback.searchParams.set("code", code);
      }
      res.writeHead(302, { Location: callback.href });
      return res.end();
    }
    if (pathname !== "/token" || req.method !== "POST") return json({}, 404);
    const body = new URLSearchParams(await text(req));
    const code = body.get("code")!;
    const params = codes.get(code);
    codes.delete(code);
    // Google advertises Basic, but rejects the encoded credentials sent by
    // oauth4webapi. Require the form fields used by Google's token exchange.
    const authorization = req.headers.authorization;
    if (authorization) credentials.add(authorization);
    const authenticated =
      provider === "google"
        ? !authorization &&
          body.get("client_id") === clientId &&
          body.get("client_secret") === clientSecret
        : authorization?.startsWith("Basic ") &&
          !body.has("client_secret") &&
          decodeURIComponent(
            Buffer.from(authorization.slice(6), "base64").toString(),
          ) === `${clientId}:${clientSecret}`;
    if (!authenticated || params?.get("client_id") !== clientId) {
      return json({ error: "invalid_client" }, 401);
    }
    const challenge = createHash("sha256")
      .update(body.get("code_verifier") ?? "")
      .digest("base64url");
    if (
      body.get("grant_type") !== "authorization_code" ||
      body.get("redirect_uri") !== params.get("redirect_uri") ||
      params.get("code_challenge_method") !== "S256" ||
      params.get("code_challenge") !== challenge
    ) {
      return json({ error: "invalid_grant" }, 400);
    }

    const mode = params.get("mode");
    const now = Math.floor(Date.now() / 1000);
    const header = encode({ alg: "RS256", kid: "test" });
    const claims = encode({
      iss: issuer,
      aud: clientId,
      iat: now,
      exp: now + 300,
      sub: params.get("sub") ?? randomUUID(),
      email: params.get("email") ?? `${randomUUID()}@example.org`,
      email_verified: mode !== "unverified",
      verified_emails: params.has("verified_email")
        ? params.getAll("verified_email")
        : undefined,
      nonce: mode === "bad-nonce" ? "wrong" : params.get("nonce"),
    });
    const input = `${header}.${claims}`;
    const key =
      mode === "bad-signature"
        ? generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey
        : privateKey;
    const tokens = {
      token_type: "Bearer",
      access_token: randomUUID(),
      refresh_token: randomUUID(),
      id_token: `${input}.${sign("sha256", Buffer.from(input), key).toString("base64url")}`,
    };
    credentials.add(tokens.access_token);
    credentials.add(tokens.refresh_token);
    credentials.add(tokens.id_token);
    return json(tokens);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Could not start OIDC");
  const issuer = `http://127.0.0.1:${address.port}`;
  return { server, issuer, clientId, clientSecret, credentials };
}
