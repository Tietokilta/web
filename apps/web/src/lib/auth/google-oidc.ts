import { randomBytes } from "node:crypto";
import { ClientSecretPost } from "openid-client";
import { defaultGoogleIssuer, env } from "../../env";
import { oidcEndpoints } from "./oidc";

export function googleOidcEndpoints() {
  return oidcEndpoints({
    name: "google",
    issuer: env.GOOGLE_OAUTH_ISSUER ?? defaultGoogleIssuer,
    clientId: env.GOOGLE_OAUTH_CLIENT_ID ?? "",
    // Google rejects oauth4webapi's encoded Basic credentials despite discovery
    // advertising support. https://github.com/panva/oauth4webapi/issues/165
    clientAuth: ClientSecretPost(env.GOOGLE_OAUTH_CLIENT_SECRET),
    async resolveUser(req, { iss, sub, email }) {
      const googleIdentityKey = `${iss}\0${sub}`;
      const { payload } = req;
      const options = { collection: "users", depth: 0, limit: 1, req } as const;
      const {
        docs: [linked],
      } = await payload.find({
        ...options,
        where: { googleIdentityKey: { equals: googleIdentityKey } },
      });
      if (linked) return linked;

      const normalizedEmail = email.toLowerCase();
      const {
        docs: [existing],
      } = await payload.find({
        ...options,
        where: { email: { equals: normalizedEmail } },
      });
      if (!existing) {
        return payload.create({
          collection: "users",
          req,
          data: {
            email: normalizedEmail,
            googleIdentityKey,
            localLoginAllowed: false,
            password: randomBytes(32).toString("base64url"),
          },
        });
      }

      // Match the email and absence of a binding in the write itself so
      // concurrent first sign-ins cannot replace each other's identity.
      const bound = await payload.db.updateOne({
        collection: "users",
        req,
        where: {
          id: { equals: existing.id },
          email: { equals: normalizedEmail },
          googleIdentityKey: { exists: false },
        },
        data: { googleIdentityKey },
      });
      if (!bound) throw new Error("Google account could not be linked");
      return existing;
    },
  });
}
