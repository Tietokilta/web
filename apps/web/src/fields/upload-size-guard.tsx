"use client";

import { Banner, useDocumentInfo, useFormFields } from "@payloadcms/ui";
import { useEffect, useState } from "react";

// Matches Payload's default 20 MiB multipart fileSize limit.
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

export function UploadSizeGuard(): React.JSX.Element | null {
  const { collectionSlug } = useDocumentInfo();
  const [file, dispatch] = useFormFields(
    ([fields, d]) => [fields.file?.value, d] as const,
  );
  const [seen, setSeen] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (file instanceof File && file !== seen) {
    setSeen(file);
    const mib = (Math.ceil((file.size / 1024 / 1024) * 10) / 10).toFixed(1);
    setError(
      file.size > MAX_UPLOAD_BYTES
        ? `${file.name} is ${mib} MB (max 20 MB). ${
            collectionSlug === "media"
              ? "Convert large PNGs to JPEG/WebP or resize first."
              : "Compress the file first."
          }`
        : null,
    );
  }

  useEffect(() => {
    if (file instanceof File && file.size > MAX_UPLOAD_BYTES) {
      dispatch({ type: "UPDATE", path: "file", value: null });
    }
  }, [dispatch, file]);

  return error ? (
    <div role="alert">
      <Banner type="error">{error}</Banner>
    </div>
  ) : null;
}
