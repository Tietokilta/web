import { Button } from "@payloadcms/ui";

export function OAuthButton({ enabled }: { enabled: boolean }) {
  if (!enabled) {
    return null;
  }
  return (
    <div
      style={{ marginBottom: 40, display: "flex", justifyContent: "center" }}
    >
      {/* eslint-disable-next-line nextjs/no-html-link-for-pages -- the OAuth API route needs a full page load, not client-side navigation */}
      <a href="/api/users/oauth/google/authorize">
        <Button>Sign in with OAuth</Button>
      </a>
    </div>
  );
}
