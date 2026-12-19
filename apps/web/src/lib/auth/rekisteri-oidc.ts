import { randomBytes } from "node:crypto";
import { ClientSecretBasic } from "openid-client";
import type { PayloadRequest } from "payload";
import type { User } from "@payload-types";
import { env } from "../../env";
import { type Identity, oidcEndpoints } from "./oidc";

const eligible = {
  rekisteriIdentityKey: { exists: false },
  localLoginAllowed: { not_equals: true },
};

async function resolveUser(
  req: PayloadRequest,
  { iss, sub, email, verified_emails = [] }: Identity,
  linkUser?: User,
): Promise<User> {
  const { payload } = req;
  const rekisteriIdentityKey = `${iss}|${sub}`;
  const options = { collection: "users", depth: 0, limit: 1, req } as const;
  const {
    docs: [linked],
  } = await payload.find({
    ...options,
    where: { rekisteriIdentityKey: { equals: rekisteriIdentityKey } },
  });
  if (linked) {
    if (linkUser) throw new Error("Identity already linked");
    return linked;
  }

  const primary = email.toLowerCase();
  const emails = new Set([
    primary,
    ...verified_emails.map((value) => value.toLowerCase()),
  ]);
  const { docs: matches } = await payload.find({
    ...options,
    limit: 2,
    where: { ...eligible, email: { in: [...emails] } },
  });
  const [match] = matches;
  if (matches.length > 1 || (linkUser && match && linkUser.id !== match.id))
    throw new Error("Ambiguous identity");

  // Explicit linking proves ownership through the existing CMS session.
  // Automatic linking also requires the email to still match at write time.
  const target = linkUser ?? match;
  if (target) {
    const bound = await payload.db.updateOne({
      collection: "users",
      req,
      where: {
        ...eligible,
        id: { equals: target.id },
        ...(!linkUser && { email: { equals: target.email } }),
      },
      data: { rekisteriIdentityKey },
    });
    if (!bound) throw new Error("Rekisteri account could not be linked");
    return target;
  }

  const { totalDocs } = await payload.count({
    collection: "users",
    req,
    where: { email: { equals: primary } },
  });
  if (totalDocs) throw new Error("Email already in use");

  return payload.create({
    collection: "users",
    req,
    data: {
      email: primary,
      rekisteriIdentityKey,
      localLoginAllowed: false,
      password: randomBytes(32).toString("base64url"),
    },
  });
}

export function rekisteriOidcEndpoints() {
  return oidcEndpoints({
    name: "rekisteri",
    basePath: "/oidc/rekisteri",
    issuer: env.REKISTERI_OIDC_ISSUER!,
    clientId: env.REKISTERI_OIDC_CLIENT_ID!,
    clientAuth: ClientSecretBasic(env.REKISTERI_OIDC_CLIENT_SECRET),
    resolveUser,
    canLink: (user) => !user.rekisteriIdentityKey,
    async linkUser(req, userId, identity) {
      if (req.user?.id !== userId) throw new Error("Missing editor");
      await resolveUser(req, identity, req.user);
    },
  });
}
