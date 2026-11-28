"use client";

import { useDocumentInfo } from "@payloadcms/ui";
import * as React from "react";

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

/** Saves the published newsletter as HTML; returns why it failed, if it did. */
const downloadHtml = async (
  newsletterId: string,
  locale: "fi" | "en" | undefined,
): Promise<string | null> => {
  const response = await fetch(
    `/api/weekly-newsletters/mail/${newsletterId}${locale ? `?locale=${locale}` : ""}`,
  );
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as {
      error?: string;
    };
    return body.error ?? response.statusText;
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(await response.blob());
  link.download =
    /filename="([^"]*)"/.exec(
      response.headers.get("Content-Disposition") ?? "",
    )?.[1] ?? "newsletter.html";
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(link.href);
  }, 1000);
  return null;
};

const downloads = [
  { locale: undefined, label: "Download published HTML (FI + EN)" },
  { locale: "fi", label: "Download published Finnish HTML" },
  { locale: "en", label: "Download published English HTML" },
] as const;

export function NewsletterButton(): React.ReactElement {
  const { id: newsletterId } = useDocumentInfo();
  const [downloadError, setDownloadError] = React.useState<string | null>(null);

  if (!newsletterId) {
    return <div>Loading...</div>;
  }

  if (typeof newsletterId !== "string") {
    return <div>Invalid newsletter ID, how tf?</div>;
  }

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
  const buttonStyle = {
    padding: "10px 20px",
    fontSize: "16px",
    borderRadius: "5px",
    backgroundColor: "#000",
    color: "white",
    border: "none",
    cursor: "pointer",
    transition: "background-color 0.3s ease",
  };
  const buttonHoverStyle = {
    backgroundColor: "#333333",
  };

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(2, 1fr)",
        gridGap: "10px",
        maxWidth: "400px",
        margin: "0 auto",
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
            buttonStyle.backgroundColor)
        }
        onClick={() => void handleButtonClick()}
      >
        Send email
      </button>
      {downloads.map(({ locale, label }) => (
        <button
          key={label}
          style={buttonStyle}
          onMouseOver={(e) =>
            ((e.target as HTMLElement).style.backgroundColor =
              buttonHoverStyle.backgroundColor)
          }
          onMouseOut={(e) =>
            ((e.target as HTMLElement).style.backgroundColor =
              buttonStyle.backgroundColor)
          }
          onClick={() => {
            setDownloadError(null);
            void downloadHtml(newsletterId, locale).then(setDownloadError);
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
            buttonStyle.backgroundColor)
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
            buttonStyle.backgroundColor)
        }
        onClick={() => void copyTelegramMessage("en", newsletterId)}
      >
        Copy english tg
      </button>
      {downloadError ? (
        <p role="alert" style={{ gridColumn: "1 / -1", color: "#b00020" }}>
          Download failed: {downloadError}
        </p>
      ) : null}
    </div>
  );
}
