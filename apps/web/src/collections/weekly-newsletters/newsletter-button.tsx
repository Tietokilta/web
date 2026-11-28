"use client";

import { useDocumentInfo } from "@payloadcms/ui";
import * as React from "react";

type Status =
  | { kind: "idle" }
  | { kind: "busy"; text: string }
  | { kind: "ok"; text: string }
  | { kind: "error"; text: string };

const errorText = async (response: Response): Promise<string> => {
  try {
    const body = (await response.json()) as { error?: string };
    if (body.error) return body.error;
  } catch {
    // not JSON, fall through to the status line
  }
  return `${response.status.toString()} ${response.statusText}`.trim();
};

/** The file name from a Content-Disposition header, preferring filename*. */
const filenameFrom = (header: string | null): string | undefined => {
  if (!header) return undefined;
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header)?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded);
    } catch {
      // malformed, fall back to the plain filename
    }
  }
  return /filename="([^"]*)"/i.exec(header)?.[1];
};

const downloadHtml = async (
  newsletterId: string,
  locale: "fi" | "en" | undefined,
): Promise<Status> => {
  try {
    // A plain <a download> can't tell why the server refused (e.g. the
    // newsletter was never published), so fetch it and save the file ourselves.
    const response = await fetch(
      `/api/weekly-newsletters/mail/${newsletterId}${locale ? `?locale=${locale}` : ""}`,
      { credentials: "include" },
    );
    if (!response.ok) {
      return {
        kind: "error",
        text: `Download failed: ${await errorText(response)}`,
      };
    }
    const filename =
      filenameFrom(response.headers.get("Content-Disposition")) ??
      "newsletter.html";
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    // Give the browser a moment to start the download before freeing it.
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 10_000);
    return {
      kind: "ok",
      text:
        response.headers.get("X-Unpublished-Changes") === "true"
          ? `Downloaded ${filename}. It is the published version: unpublished changes are not in it.`
          : `Downloaded ${filename}.`,
    };
  } catch (error) {
    return {
      kind: "error",
      text: `Download failed: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
};

const getTelegramMessage = async (
  locale: string,
  newsletterId: string,
): Promise<{
  message: string;
}> => {
  const response = await fetch(
    `/api/weekly-newsletters/telegram/${newsletterId}?locale=${locale}`,
  );
  return (await response.json()) as { message: string };
};

const copyTelegramMessage = async (
  locale: string,
  newsletterId: string,
): Promise<void> => {
  const textToCopy = await getTelegramMessage(locale, newsletterId);
  void navigator.clipboard.writeText(textToCopy.message);
};

const downloads = [
  { locale: undefined, label: "Download published HTML (FI + EN)" },
  { locale: "fi", label: "Download published Finnish HTML" },
  { locale: "en", label: "Download published English HTML" },
] as const;

export function NewsletterButton(): React.ReactElement {
  const { id: newsletterId } = useDocumentInfo();
  const [status, setStatus] = React.useState<Status>({ kind: "idle" });

  if (!newsletterId) {
    return <div>Loading...</div>;
  }

  if (typeof newsletterId !== "string") {
    return <div>Invalid newsletter ID, how tf?</div>;
  }

  const busy = status.kind === "busy";

  const run = (text: string, action: () => Promise<Status>): void => {
    setStatus({ kind: "busy", text });
    void action().then(setStatus);
  };

  const handleButtonClick = async (): Promise<void> => {
    // eslint-disable-next-line no-alert -- Good to have confirmation
    const confirmed = confirm(
      `Are you sure you want to send email? Remember to publish changes before.`,
    );
    if (!confirmed) return;
    await fetch(`/api/weekly-newsletters/mail/${newsletterId}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
    });
  };
  const buttonStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    textAlign: "center",
    padding: "10px 20px",
    fontSize: "16px",
    borderRadius: "5px",
    backgroundColor: "#000",
    color: "white",
    border: "none",
    cursor: "pointer",
    transition: "background-color 0.3s ease",
  };
  const disabledStyle: React.CSSProperties = {
    ...buttonStyle,
    backgroundColor: "#666",
    cursor: "wait",
  };
  const buttonHoverStyle = {
    backgroundColor: "#333333",
  };

  return (
    <div style={{ maxWidth: "400px", margin: "0 auto" }}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(2, 1fr)",
          gridGap: "10px",
        }}
      >
        <button
          style={buttonStyle}
          onMouseOver={(e) =>
            ((e.target as HTMLElement).style.backgroundColor =
              buttonHoverStyle.backgroundColor)
          }
          onMouseOut={(e) =>
            ((e.target as HTMLElement).style.backgroundColor =
              buttonStyle.backgroundColor ?? "")
          }
          onClick={() => void handleButtonClick()}
        >
          Send email
        </button>
        {downloads.map(({ locale, label }) => (
          <button
            key={label}
            type="button"
            style={busy ? disabledStyle : buttonStyle}
            disabled={busy}
            onMouseOver={(e) => {
              if (!busy)
                e.currentTarget.style.backgroundColor =
                  buttonHoverStyle.backgroundColor;
            }}
            onMouseOut={(e) => {
              if (!busy)
                e.currentTarget.style.backgroundColor =
                  buttonStyle.backgroundColor ?? "";
            }}
            onClick={() => {
              run("Downloading…", () => downloadHtml(newsletterId, locale));
            }}
          >
            {label}
          </button>
        ))}
        <button
          style={buttonStyle}
          onMouseOver={(e) =>
            ((e.target as HTMLElement).style.backgroundColor =
              buttonHoverStyle.backgroundColor)
          }
          onMouseOut={(e) =>
            ((e.target as HTMLElement).style.backgroundColor =
              buttonStyle.backgroundColor ?? "")
          }
          onClick={() => void copyTelegramMessage("fi", newsletterId)}
        >
          Copy finnish tg
        </button>
        <button
          style={buttonStyle}
          onMouseOver={(e) =>
            ((e.target as HTMLElement).style.backgroundColor =
              buttonHoverStyle.backgroundColor)
          }
          onMouseOut={(e) =>
            ((e.target as HTMLElement).style.backgroundColor =
              buttonStyle.backgroundColor ?? "")
          }
          onClick={() => void copyTelegramMessage("en", newsletterId)}
        >
          Copy english tg
        </button>
      </div>
      {status.kind === "idle" ? null : (
        <p
          role={status.kind === "error" ? "alert" : "status"}
          style={{
            marginTop: "10px",
            padding: "8px 12px",
            borderRadius: "5px",
            color:
              status.kind === "error"
                ? "var(--theme-error-750, #8a1c1c)"
                : status.kind === "ok"
                  ? "var(--theme-success-750, #1c5e2b)"
                  : "inherit",
            backgroundColor:
              status.kind === "error"
                ? "var(--theme-error-100, #fde8e8)"
                : status.kind === "ok"
                  ? "var(--theme-success-100, #e6f4ea)"
                  : "var(--theme-elevation-100, #eee)",
          }}
        >
          {status.text}
        </p>
      )}
    </div>
  );
}
