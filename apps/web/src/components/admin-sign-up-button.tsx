import { env } from "../env";
import { isGoogleAuthEnabled, isRekisteriAuthEnabled } from "../util";

export function OAuthButton({
  searchParams,
}: {
  searchParams: Record<string, unknown>;
}) {
  const google = isGoogleAuthEnabled();
  const rekisteri = isRekisteriAuthEnabled();
  if (!google && !rekisteri) return null;

  const origin = new URL(env.PUBLIC_FRONTEND_URL).origin;
  return (
    <div style={{ marginBottom: 40, textAlign: "center" }}>
      {"oidc_error" in searchParams && (
        <p role="alert">Sign-in failed. Please try again.</p>
      )}
      {rekisteri && (
        <a
          className="btn btn--style-primary btn--size-large"
          style={{ marginInline: 6 }}
          href={`${origin}/api/users/oidc/rekisteri/authorize`}
        >
          Sign in with Rekisteri
        </a>
      )}
      {google && (
        <a
          className="btn btn--style-primary btn--size-large"
          style={{ marginInline: 6 }}
          href={`${origin}/api/users/oauth/google/authorize`}
        >
          Sign in with Google
        </a>
      )}
    </div>
  );
}
