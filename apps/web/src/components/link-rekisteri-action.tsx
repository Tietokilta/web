import type { User } from "@payload-types";
import { env } from "../env";
import { isRekisteriAuthEnabled } from "../util";

export function LinkRekisteriAction({
  user,
  searchParams,
}: {
  user?: User | null;
  searchParams: Record<string, unknown>;
}) {
  if (!isRekisteriAuthEnabled() || !user || user.localLoginAllowed === true)
    return null;
  if (user.rekisteriIdentityKey) {
    return searchParams.rekisteri_linked === "1" ? (
      <output>Rekisteri linked</output>
    ) : null;
  }

  const origin = new URL(env.PUBLIC_FRONTEND_URL).origin;
  return (
    <>
      {searchParams.oidc_error === "link_failed" && (
        <span role="alert">Couldn’t link Rekisteri. Please try again.</span>
      )}
      <a href={`${origin}/api/users/oidc/rekisteri/link`}>Link Rekisteri</a>
    </>
  );
}
