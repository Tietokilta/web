import { invoiceReport } from "@lib/api/external/laskugeneraattori/diagnostics";

// Bound log volume per process without keeping visitor identifiers.
let minute = 0;
let reports = 0;

export async function POST(request: Request) {
  if (request.headers.get("content-type") !== "application/json")
    return new Response(null, { status: 415 });
  const length = Number(request.headers.get("content-length"));
  if (!Number.isInteger(length) || length < 1 || length > 4096)
    return new Response(null, { status: 413 });

  const report = invoiceReport.safeParse(
    await request.json().catch(() => null),
  );
  if (!report.success) return new Response(null, { status: 400 });
  const now = Math.floor(Date.now() / 60000);
  if (minute !== now) {
    minute = now;
    reports = 0;
  }
  if (reports >= 60) return new Response(null, { status: 429 });

  reports++;
  // eslint-disable-next-line no-console -- structured, allowlisted client diagnostics
  console.warn("[invoice-diagnostics]", JSON.stringify(report.data));
  return new Response(null, { status: 204 });
}
