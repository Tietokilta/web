"use client";
import { Button, Card } from "@tietokilta/ui";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { Locale } from "@i18n/routing";
import { NextIntlClientProvider, useTranslations } from "@locales/client";
import { locales, type Messages } from "@locales/index";

function NotFoundContent({ locale }: { locale: Locale }) {
  const t = useTranslations("not-found");
  const tVan = useTranslations("vanreservation");
  return (
    <main
      id="main"
      className="relative mb-8 flex flex-col items-center gap-2 md:gap-6"
    >
      <header className="full-bleed flex h-[15svh] items-center justify-center self-stretch bg-gray-900 p-2 px-[max(0.5rem,var(--safe-x))] text-gray-100 md:h-[25svh]">
        <h1 className="font-mono text-4xl md:text-5xl">
          404 - {t("Reservation not found")}
        </h1>
      </header>

      <div className="relative m-auto flex max-w-prose flex-col gap-8 p-4 md:p-6">
        <Card className="max-w-prose">
          <p>{t("reservationNotFoundDescription")}</p>
        </Card>
        <Button asChild variant="link">
          <Link href={`/${locale}/pakuvaraus`}>
            {tVan("To van reservation")}
          </Link>
        </Button>
      </div>
    </main>
  );
}

export default function Page() {
  const params = useParams<{ locale: Locale }>();
  const locale = params.locale;
  const messages = locales[locale] as Messages;

  return (
    <NextIntlClientProvider
      locale={locale}
      messages={messages}
      timeZone="Europe/Helsinki"
    >
      <NotFoundContent locale={locale} />
    </NextIntlClientProvider>
  );
}
