import { AuthenticationError, type CollectionConfig, Forbidden } from "payload";
import { signedIn } from "../access/signed-in";
import { env } from "../env";
import { googleOidcEndpoints } from "../lib/auth/google-oidc";
import { rekisteriOidcEndpoints } from "../lib/auth/rekisteri-oidc";
import { isGoogleAuthEnabled, isRekisteriAuthEnabled } from "../util";

export const Users = {
  slug: "users",
  auth: {
    useSessions: true,
    loginWithUsername: false,
    cookies: {
      // Local development and E2E run over plain HTTP. The URL is unset when
      // codegen loads this config without environment validation.
      secure:
        typeof env.PUBLIC_FRONTEND_URL === "string" &&
        env.PUBLIC_FRONTEND_URL.startsWith("https://"),
    },
  },
  admin: {
    useAsTitle: "email",
  },
  access: {
    read: signedIn,
    create: () => false,
    update: () => false,
    delete: () => false,
    unlock: () => false,
  },
  endpoints: [
    ...(isGoogleAuthEnabled() ? googleOidcEndpoints() : []),
    ...(isRekisteriAuthEnabled() ? rekisteriOidcEndpoints() : []),
  ],
  fields: [
    {
      name: "googleIdentityKey",
      type: "text",
      unique: true,
      saveToJWT: false,
      access: { create: () => false, update: () => false },
      admin: { readOnly: true },
    },
    {
      name: "rekisteriIdentityKey",
      type: "text",
      unique: true,
      saveToJWT: false,
      access: { create: () => false, update: () => false },
      admin: { readOnly: true },
    },
    {
      name: "localLoginAllowed",
      type: "checkbox",
      defaultValue: false,
      saveToJWT: false,
      access: { create: () => false, update: () => false },
      admin: { readOnly: true },
    },
  ],
  hooks: {
    beforeChange: [
      async ({ data, operation, req }) => {
        // Sparse unique indexes only skip absent fields.
        if (!data.googleIdentityKey) delete data.googleIdentityKey;
        if (!data.rekisteriIdentityKey) delete data.rekisteriIdentityKey;

        // Payload logs in the first local user immediately after registration.
        if (
          operation === "create" &&
          !data.googleIdentityKey &&
          !data.rekisteriIdentityKey
        ) {
          const { totalDocs } = await req.payload.count({
            collection: "users",
            req,
          });
          if (totalDocs === 0) data.localLoginAllowed = true;
        }
        return data;
      },
    ],
    beforeLogin: [
      ({ user, req }) => {
        if (user.localLoginAllowed !== true)
          throw new AuthenticationError(req.t);
      },
    ],
    beforeOperation: [
      ({ operation, req }) => {
        if (operation === "forgotPassword" || operation === "resetPassword") {
          throw new Forbidden(req.t);
        }
      },
    ],
  },
} as const satisfies CollectionConfig;
