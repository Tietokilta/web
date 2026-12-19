"use client";

import { FieldError, useField } from "@payloadcms/ui";

export function PageSlugError() {
  const { errorMessage, showError } = useField<string>({ path: "slug" });
  // Payload sends validation messages as plain text. Link only our own page editor.
  const link = errorMessage?.match(
    /\/admin\/collections\/pages\/[a-f0-9]{24}\?locale=(fi|en)$/,
  );
  if (!link) return <FieldError path="slug" showError={showError} />;
  if (!showError) return null;

  return (
    <div role="alert">
      {errorMessage?.slice(0, link.index)}
      <a href={link[0]} target="_blank" rel="noreferrer">
        Open existing page
      </a>
    </div>
  );
}
