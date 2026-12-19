export function OAuthButton({
  enabled,
  searchParams,
}: {
  enabled: boolean;
  searchParams: Record<string, unknown>;
}) {
  if (!enabled) return null;

  return (
    <div style={{ marginBottom: 40, textAlign: "center" }}>
      {"oidc_error" in searchParams && (
        <p role="alert">Google sign-in failed. Please try again.</p>
      )}
      {/* eslint-disable-next-line nextjs/no-html-link-for-pages -- the OAuth API route needs a full page load */}
      <a
        className="btn btn--style-primary btn--size-large"
        href="/api/users/oauth/google/authorize"
      >
        Sign in with Google
      </a>
    </div>
  );
}
