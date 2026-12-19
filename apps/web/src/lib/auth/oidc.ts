import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
  randomUUID,
} from "node:crypto";
import * as client from "openid-client";
import {
  type Endpoint,
  generatePayloadCookie,
  getFieldsToSign,
  jwtSign,
  parseCookies,
  type PayloadRequest,
} from "payload";
import { z } from "zod";
import type { User } from "@payload-types";
import { env } from "../../env";

interface Transaction {
  state: string;
  nonce: string;
  codeVerifier: string;
  expiresAt: number;
  linkUserId?: User["id"];
}

const lifetime = 300;

function transactionKey(provider: string) {
  return hkdfSync("sha256", env.PAYLOAD_SECRET, "", `oidc:${provider}`, 32);
}

function encrypt(provider: string, transaction: Transaction) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", transactionKey(provider), iv);
  return Buffer.concat([
    iv,
    cipher.update(JSON.stringify(transaction)),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64url");
}

function decrypt(provider: string, value: string) {
  const bytes = Buffer.from(value, "base64url");
  const cipher = createDecipheriv(
    "aes-256-gcm",
    transactionKey(provider),
    bytes.subarray(0, 12),
  );
  cipher.setAuthTag(bytes.subarray(-16));
  const plaintext = Buffer.concat([
    cipher.update(bytes.subarray(12, -16)),
    cipher.final(),
  ]);
  const transaction = JSON.parse(plaintext.toString()) as Transaction;
  if (transaction.expiresAt <= Date.now())
    throw new Error("Expired transaction");
  return transaction;
}

// Mirrors Payload 3.97's internal addSessionToUser, writing only session fields.
async function sessionCookie(req: PayloadRequest, user: User) {
  const { payload } = req;
  const collectionConfig = payload.collections.users.config;
  const { auth } = collectionConfig;
  const now = new Date();
  const sid = randomUUID();
  const target = {
    collection: "users",
    id: user.id,
    req,
    returning: false,
  } as const;
  // Never write a snapshot back over a concurrent logout. MongoDB requires
  // separate updates for $pull and $push on the same array.
  if (user.sessions?.some(({ expiresAt }) => new Date(expiresAt) <= now)) {
    await payload.db.updateOne({
      ...target,
      data: {
        $pull: { sessions: { expiresAt: { $lte: now } } },
        updatedAt: null,
      },
    });
  }
  await payload.db.updateOne({
    ...target,
    data: {
      sessions: {
        $push: {
          id: sid,
          createdAt: now,
          expiresAt: new Date(now.getTime() + auth.tokenExpiration * 1000),
        },
      },
      updatedAt: null,
    },
  });
  const { token } = await jwtSign({
    fieldsToSign: getFieldsToSign({
      collectionConfig,
      user: { ...user, collection: "users" },
      email: user.email,
      sid,
    }),
    secret: payload.secret,
    tokenExpiration: auth.tokenExpiration,
  });
  return generatePayloadCookie({
    collectionAuthConfig: auth,
    cookiePrefix: payload.config.cookiePrefix,
    token,
  });
}

const verifiedIdentity = z.object({
  iss: z.string(),
  sub: z.string().min(1),
  email: z.email(),
  email_verified: z.literal(true),
  verified_emails: z.array(z.email()).optional(),
});

export type Identity = z.infer<typeof verifiedIdentity>;

interface Provider {
  basePath?: string;
  canLink?: (user: User) => boolean;
  linkUser?: (
    req: PayloadRequest,
    userId: User["id"],
    identity: Identity,
  ) => Promise<void>;
  name: string;
  issuer: string;
  clientId: string;
  clientAuth: client.ClientAuth;
  resolveUser: (req: PayloadRequest, claims: Identity) => Promise<User>;
}

export function oidcEndpoints({
  name,
  basePath: path = `/oauth/${name}`,
  canLink,
  linkUser,
  issuer: issuerUrl,
  clientId,
  clientAuth,
  resolveUser,
}: Provider): Endpoint[] {
  const cookieName = `oidc-${name}`;
  // Build and codegen may load this config without environment defaults.
  const redirectUri = () =>
    `${new URL(env.PUBLIC_FRONTEND_URL).origin}/api/users${path}/callback`;
  const linkFailure = "/admin?oidc_error=link_failed";
  const failure = "/admin/login?oidc_error=sign_in_failed";

  async function discover() {
    const issuer = new URL(issuerUrl);
    const loopback =
      issuer.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(issuer.hostname);
    const config = await client.discovery(
      issuer,
      clientId,
      undefined,
      clientAuth,
      loopback ? { execute: [client.allowInsecureRequests] } : undefined,
    );
    client.enableNonRepudiationChecks(config);
    return config;
  }

  let pending: Promise<client.Configuration> | undefined;
  function configuration() {
    return (pending ??= discover().catch((error) => {
      pending = undefined;
      throw error;
    }));
  }

  function redirect(
    req: PayloadRequest,
    location: string,
    transaction?: string,
    session?: string,
  ) {
    const secure = req.payload.collections.users.config.auth.cookies.secure;
    const headers = new Headers({
      Location: location,
      "Cache-Control": "no-store",
    });
    if (transaction !== undefined)
      headers.append(
        "Set-Cookie",
        `${cookieName}=${transaction}; Path=/api/users${path}; HttpOnly; SameSite=Lax; Max-Age=${transaction ? lifetime : 0}${secure ? "; Secure" : ""}`,
      );
    if (session) headers.append("Set-Cookie", session);
    return new Response(null, { status: 302, headers });
  }

  function start(action: "authorize" | "link"): Endpoint {
    const linking = action === "link";
    return {
      method: "get",
      path: `${path}/${action}`,
      handler: async (req) => {
        if (
          req.headers.get("RSC") === "1" ||
          req.headers.has("Next-Router-Prefetch") ||
          req.headers.has("Next-Router-State-Tree") ||
          req.searchParams.has("_rsc")
        ) {
          return new Response(null, { status: 204 });
        }
        const canonical = new URL(env.PUBLIC_FRONTEND_URL);
        if (req.headers.get("host")?.toLowerCase() !== canonical.host) {
          return redirect(
            req,
            `${canonical.origin}/api/users${path}/${action}`,
          );
        }
        if (linking) {
          if (!req.user) return redirect(req, "/admin/login");
          if (
            req.headers.get("Sec-Fetch-Site") === "cross-site" ||
            req.user.localLoginAllowed === true ||
            !canLink?.(req.user)
          )
            return redirect(req, linkFailure);
        }
        try {
          const config = await configuration();
          const codeVerifier = client.randomPKCECodeVerifier();
          const state = client.randomState();
          const nonce = client.randomNonce();
          const url = client.buildAuthorizationUrl(config, {
            redirect_uri: redirectUri(),
            scope: "openid email",
            code_challenge_method: "S256",
            code_challenge:
              await client.calculatePKCECodeChallenge(codeVerifier),
            state,
            nonce,
          });
          return redirect(
            req,
            url.href,
            encrypt(name, {
              state,
              nonce,
              codeVerifier,
              linkUserId: linking ? req.user?.id : undefined,
              expiresAt: Date.now() + lifetime * 1000,
            }),
          );
        } catch {
          req.payload.logger.warn(`OIDC ${name} authorization failed`);
          return redirect(req, linking ? linkFailure : failure, "");
        }
      },
    };
  }

  return [
    start("authorize"),
    ...(linkUser ? [start("link")] : []),
    {
      method: "get",
      path: `${path}/callback`,
      handler: async (req) => {
        let errorRedirect = failure;
        let stage = "transaction cookie";
        try {
          const cookie = parseCookies(req.headers).get(cookieName);
          if (!cookie) throw new Error("Missing transaction cookie");
          const { state, nonce, codeVerifier, linkUserId } = decrypt(
            name,
            cookie,
          );
          if (linkUserId !== undefined) {
            errorRedirect = linkFailure;
            stage = "link session";
            if (req.user?.id !== linkUserId)
              throw new Error("Link session changed");
          }
          // The proxy's internal host must never become the redirect_uri.
          const currentUrl = new URL(redirectUri());
          currentUrl.search = req.searchParams.toString();
          stage = "discovery";
          const config = await configuration();
          stage = "authorization code grant";
          const tokens = await client.authorizationCodeGrant(
            config,
            currentUrl,
            {
              pkceCodeVerifier: codeVerifier,
              expectedState: state,
              expectedNonce: nonce,
              idTokenExpected: true,
            },
          );
          stage = "identity verification";
          const identity = verifiedIdentity.parse(tokens.claims());
          if (linkUserId !== undefined) {
            stage = "account linking";
            if (!linkUser) throw new Error("Linking disabled");
            await linkUser(req, linkUserId, identity);
            return redirect(req, "/admin?rekisteri_linked=1", "");
          }
          stage = "account lookup";
          const user = await resolveUser(req, identity);
          stage = "session creation";
          return redirect(req, "/admin", "", await sessionCookie(req, user));
        } catch (error) {
          // Only log fixed labels. Provider errors can contain credentials.
          if (
            error instanceof client.WWWAuthenticateChallengeError ||
            (error instanceof client.ResponseBodyError &&
              error.error === "invalid_client")
          ) {
            stage = "client authentication";
          }
          req.payload.logger.warn(
            `OIDC ${name} callback failed during ${stage}`,
          );
          return redirect(req, errorRedirect, "");
        }
      },
    },
  ];
}
