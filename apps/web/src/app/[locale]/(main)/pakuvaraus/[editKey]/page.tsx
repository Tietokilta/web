import { Button, Card } from "@tietokilta/ui";
import type { Metadata } from "next";
import { getMessages } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getReservation } from "@lib/api/external/pakuvaraus";
import { cn, formatDatetimeYear } from "@lib/utils";
import { NextIntlClientProvider } from "@locales/client";
import { getTranslations, setLocaleFromParams } from "@locales/server";
import { CancelReservation } from "./cancel-reservation";

interface PageProps {
  params: Promise<{ locale: string; editKey: string }>;
}

export const generateMetadata = async (props: PageProps): Promise<Metadata> => {
  await setLocaleFromParams(props.params);
  const t = await getTranslations("vanreservation");
  return {
    title: t("Van reservation"),
    // The address holds the key that cancels the reservation
    robots: { index: false },
    referrer: "no-referrer",
  };
};

const statusColors = {
  pending: "bg-warning-400",
  approved: "bg-primary-500",
  cancelled: "bg-gray-300",
} as const;

export default async function Page(props: PageProps) {
  const locale = await setLocaleFromParams(props.params);
  const { editKey } = await props.params;

  const reservation = await getReservation(editKey);
  if (
    !reservation.ok &&
    reservation.error === "pakuvaraus-reservation-not-found"
  ) {
    notFound();
  }
  if (!reservation.ok) {
    throw new Error("Failed to fetch the reservation from pakuvaraus");
  }

  const t = await getTranslations("vanreservation");
  const messages = await getMessages();
  const { id, start_time, end_time, internal, status } = reservation.data;

  return (
    <main
      id="main"
      className="relative mb-8 flex flex-col items-center gap-2 md:gap-6"
    >
      <div className="relative flex w-full max-w-prose flex-col gap-8 p-4 md:p-6">
        <Button className="self-start" variant="backLink" asChild>
          {/* The CMS page with the form. Its English address redirects from this one */}
          <Link href={`/${locale}/pakuvaraus`}>{t("To van reservation")}</Link>
        </Button>
        <h1 className="font-mono text-2xl md:text-4xl">
          {t("Van reservation {id}", { id: String(id) })}
        </h1>
        <Card className="space-y-4">
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
            <dt className="font-bold">{t("Starts")}</dt>
            <dd className="font-mono">
              <time dateTime={start_time}>
                {formatDatetimeYear(start_time, locale)}
              </time>
            </dd>
            <dt className="font-bold">{t("Ends")}</dt>
            <dd className="font-mono">
              <time dateTime={end_time}>
                {formatDatetimeYear(end_time, locale)}
              </time>
            </dd>
            <dt className="font-bold">{t("Use")}</dt>
            <dd>{internal ? t("Guild use") : t("Personal use")}</dd>
            <dt className="font-bold">{t("Status")}</dt>
            <dd>
              <span
                data-status={status}
                className={cn(
                  "inline-block rounded-md border-2 border-gray-900 px-2 font-mono text-sm",
                  statusColors[status],
                )}
              >
                {t(`status.${status}`)}
              </span>
            </dd>
          </dl>
          <p>
            {t(`statusDescription.${status}`)} {t("timezoneNote")}
          </p>
        </Card>
        {status !== "cancelled" ? (
          <NextIntlClientProvider locale={locale} messages={messages}>
            <CancelReservation editKey={editKey} />
          </NextIntlClientProvider>
        ) : null}
      </div>
    </main>
  );
}
