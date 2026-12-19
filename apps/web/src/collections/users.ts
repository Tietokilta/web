import type { CollectionConfig } from "payload";
import { env } from "../env";
import { googleOidcEndpoints } from "../lib/auth/google-oidc";
import { isGoogleAuthEnabled } from "../util";

export const Users = {
  slug: "users",
  auth: {
    useAPIKey: true,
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
  endpoints: isGoogleAuthEnabled() ? googleOidcEndpoints() : [],
  fields: [
    {
      name: "googleIdentityKey",
      type: "text",
      unique: true,
      saveToJWT: false,
      access: { create: () => false, update: () => false },
      admin: { readOnly: true },
    },
  ],
  hooks: {
    beforeChange: [
      ({ data }) => {
        // Sparse unique indexes only skip absent fields.
        if (!data.googleIdentityKey) delete data.googleIdentityKey;
        return data;
      },
    ],
  },
} as const satisfies CollectionConfig;
