import { z } from "zod";

const count = z.int().min(0).max(1_000_000);
const format = z.enum(["jpg", "jpeg", "png", "gif", "svg", "pdf", "other"]);
const version = z.int().min(1).max(9999).nullable();

// Shared by the clipboard and log endpoint. Never accept arbitrary free text.
export const invoiceReport = z.strictObject({
  id: z.uuid(),
  time: z.iso.datetime({ precision: 3 }),
  build: z.string().regex(/^(?:[a-f0-9]{7,12}|unknown)$/),
  locale: z.enum(["fi", "en"]),
  category: z.enum([
    "fetch_failed",
    "request_timeout",
    "validation_failed",
    "payload_too_large",
    "rate_limited",
    "generator_error",
    "unexpected_response",
  ]),
  status: z.int().min(100).max(599).nullable(),
  durationMs: z.int().min(0).max(86_400_000),
  online: z.boolean(),
  browser: z.enum([
    "DuckDuckGo",
    "Firefox",
    "Edge",
    "Chrome",
    "Safari",
    "WebView",
    "unknown",
  ]),
  chromiumMajor: version,
  os: z.enum(["Android", "iOS", "Windows", "macOS", "Linux", "unknown"]),
  osMajor: version,
  rows: count,
  attachmentCount: count,
  totalKiB: count,
  attachments: z
    .array(
      z.strictObject({
        format,
        sizeKiB: count,
        firstByte: z.enum(["read", "failed", "unchecked"]),
      }),
    )
    .max(16),
});

export type InvoiceReport = z.infer<typeof invoiceReport>;

function browserFamily(ua: string) {
  if (/DuckDuckGo|Ddg\//i.test(ua)) return "DuckDuckGo";
  if (/; wv\)/.test(ua)) return "WebView";
  if (/Firefox|FxiOS/.test(ua)) return "Firefox";
  if (/Edg[AiOS]*\//.test(ua)) return "Edge";
  if (/Chrome|CriOS/.test(ua)) return "Chrome";
  if (/Safari/.test(ua)) return "Safari";
  return "unknown";
}

function platform(ua: string) {
  const android = /Android (\d+)/.exec(ua);
  const ios = /(?:iPhone|iPad).*?OS (\d+)/.exec(ua);
  const chromium = /Chrome\/(\d+)/.exec(ua);
  let os = "unknown";
  if (android) os = "Android";
  else if (ios) os = "iOS";
  else if (/Windows/.test(ua)) os = "Windows";
  else if (/Macintosh/.test(ua)) os = "macOS";
  else if (/Linux/.test(ua)) os = "Linux";
  return {
    browser: browserFamily(ua),
    os,
    chromiumMajor: Number(chromium?.[1]) || null,
    osMajor: Number(android?.[1] ?? ios?.[1]) || null,
  };
}

// Only probe local access after a failed fetch. Never put bytes in the report.
async function firstByte(file: File) {
  if (!file.size) return "unchecked";
  try {
    await file.slice(0, 1).arrayBuffer();
    return "read";
  } catch {
    return "failed";
  }
}

export async function reportFailure(
  context: Pick<InvoiceReport, "locale" | "build">,
  category: InvoiceReport["category"],
  status: number | null,
  durationMs: number,
  rows: number,
  files: File[],
): Promise<InvoiceReport | undefined> {
  try {
    const sample = files.slice(0, 16);
    const access =
      category === "fetch_failed"
        ? await Promise.race([
            Promise.all(sample.map(firstByte)),
            new Promise<undefined>((resolve) => setTimeout(resolve, 300)),
          ])
        : undefined;
    const report = invoiceReport.parse({
      ...context,
      ...platform(navigator.userAgent),
      id: crypto.randomUUID(),
      time: new Date().toISOString(),
      category,
      status,
      durationMs: Math.round(durationMs),
      online: navigator.onLine,
      rows,
      attachmentCount: files.length,
      totalKiB: Math.ceil(
        files.reduce((sum, file) => sum + file.size, 0) / 1024,
      ),
      attachments: sample.map((file, i) => ({
        format:
          format.safeParse(file.name.split(".").pop()?.toLowerCase()).data ??
          "other",
        sizeKiB: Math.ceil(file.size / 1024),
        firstByte: access?.[i] ?? "unchecked",
      })),
    });
    void logReport(report).catch(() => undefined);
    return report;
  } catch {
    // Diagnostics must never replace the original submission result.
    return undefined;
  }
}

async function logReport(report: InvoiceReport) {
  await fetch("/next_api/invoice-diagnostics", {
    method: "POST",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    mode: "same-origin",
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(report),
  });
}
