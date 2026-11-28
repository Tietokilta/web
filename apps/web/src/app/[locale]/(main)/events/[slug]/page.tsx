import {
  getSignupsByQuota,
  type SignupWithQuota,
  type QuotaSignups,
} from "@tietokilta/ilmomasiina-client/dist/utils/signupUtils";
import {
  type PublicSignupSchema,
  type Question,
  type UserEventResponse,
  SignupStatus,
} from "@tietokilta/ilmomasiina-models";
import { Card, Progress } from "@tietokilta/ui";
import { type Metadata } from "next";
import { getMessages } from "next-intl/server";
/* eslint-disable no-nested-ternary -- much uglier without */
import { notFound } from "next/navigation";
import Markdown from "react-markdown";
import { remark } from "remark";
import remarkGfm from "remark-gfm";
import stripMarkdown from "strip-markdown";
import { BackButton } from "@components/back-button";
import { DateTime } from "@components/datetime";
import { MarkdownBlockquote } from "@components/markdown-blockquote";
import { fetchEvent } from "@lib/api/external/ilmomasiina";
import { remarkGfmAlerts } from "@lib/plugins/remark-gfm-alerts";
import { remarkI18n } from "@lib/plugins/remark-i18n";
import {
  formatDateTimeSeconds,
  formatDateTimeSecondsOptions,
  formatDatetimeYear,
  formatDatetimeYearOptions,
} from "@lib/utils";
import { NextIntlClientProvider } from "@locales/client";
import {
  getLocale,
  getTranslations,
  setLocaleFromParams,
} from "@locales/server";
import { SignupCountdown } from "./signup-countdown";

function getFormattedAnswer(
  question: Question,
  answers: PublicSignupSchema["answers"],
) {
  const answer = answers.find((a) => a.questionId === question.id)?.answer;

  if (!answer) {
    return "";
  }

  if (Array.isArray(answer)) {
    return answer.join(", ");
  }

  return answer;
}

async function SignUpRow({
  signup,
  publicQuestions,
  isGeneratedQuota,
}: {
  signup: SignupWithQuota;
  publicQuestions: Question[];
  isGeneratedQuota: boolean;
}) {
  const t = await getTranslations("ilmomasiina");
  return (
    <tr className="odd:bg-gray-300 even:bg-gray-200">
      <td className="border-b border-gray-900 px-2 py-1">
        <span>{signup.position}.</span>
      </td>
      <td className="border-b border-gray-900 px-2 py-1">
        {signup.namePublic ? (
          <span>
            {signup.firstName} {signup.lastName}
          </span>
        ) : (
          <span className="italic">
            {signup.confirmed ? t("Hidden") : t("Unconfirmed")}
          </span>
        )}
      </td>
      {publicQuestions.map((question) => (
        <td key={question.id} className="border-b border-gray-900 px-2 py-1">
          {getFormattedAnswer(question, signup.answers)}
        </td>
      ))}
      {isGeneratedQuota ? (
        <td className="border-b border-gray-900 px-2 py-1">
          {signup.quota.title}
        </td>
      ) : null}
      <td className="border-b border-gray-900 px-2 py-1">
        <time dateTime={signup.createdAt} className="group">
          <DateTime
            as="span"
            defaultFormattedDate={formatDateTimeSeconds(signup.createdAt)}
            rawDate={signup.createdAt}
            formatOptions={formatDateTimeSecondsOptions}
          />
          <span className="invisible group-hover:visible">
            .
            {new Date(signup.createdAt)
              .getMilliseconds()
              .toFixed()
              .padStart(3, "0")}
          </span>
        </time>
      </td>
    </tr>
  );
}

async function SignUpTable({
  quota,
  publicQuestions,
  signupsPublic,
}: {
  quota: QuotaSignups;
  publicQuestions: Question[];
  signupsPublic?: boolean;
}) {
  const t = await getTranslations("ilmomasiina");

  if (!signupsPublic) {
    return <p>{t("Signup information is not public")}</p>;
  }

  const signups = quota.signups;
  if (signups.length === 0) {
    return <p>{t("No signups yet")}</p>;
  }

  const isOpenQuota = quota.type === SignupStatus.IN_OPEN_QUOTA;
  const isQueueQuota = quota.type === SignupStatus.IN_QUEUE;
  const isGeneratedQuota = isOpenQuota || isQueueQuota;

  return (
    <div className="block w-full overflow-x-auto rounded-md border-2 border-gray-900 shadow-solid">
      <table className="w-full table-auto border-separate border-spacing-0">
        <thead>
          <tr className="bg-gray-200">
            <th className="rounded-tl-md border-b border-gray-900 p-2">
              {t("Position")}
            </th>
            <th className="border-b border-gray-900 p-2">{t("Name")}</th>
            {publicQuestions.map((question) => (
              <th key={question.id} className="border-b border-gray-900 p-2">
                {question.question}
              </th>
            ))}
            {isGeneratedQuota ? (
              <th className="border-b border-gray-900 p-2">{t("Quota")}</th>
            ) : null}
            <th className="rounded-tr-md border-b border-gray-900 p-2">
              {t("Signup time")}
            </th>
          </tr>
        </thead>
        <tbody>
          {signups
            .filter(
              (signup) =>
                isGeneratedQuota || signup.status === SignupStatus.IN_QUOTA,
            )
            .toSorted(
              (a, b) => (a.position ?? Infinity) - (b.position ?? Infinity),
            )
            .map((signup) => (
              <SignUpRow
                key={signup.position}
                signup={signup}
                publicQuestions={publicQuestions}
                isGeneratedQuota={isGeneratedQuota}
              />
            ))}
        </tbody>
      </table>
    </div>
  );
}

async function SignUpList({ event }: { event: UserEventResponse }) {
  if (!event.registrationStartDate || !event.registrationEndDate) {
    return null;
  }

  const t = await getTranslations("ilmomasiina");

  const signupsByQuota = getSignupsByQuota(event);

  const publicQuestions = event.questions.filter((question) => question.public);

  return (
    <div className="space-y-4">
      <h2 className="font-mono text-xl font-semibold text-gray-900">
        {t("Signups")}
      </h2>
      <ul className="space-y-16">
        {signupsByQuota.map((quota) => (
          <li key={quota.id ?? quota.type} className="space-y-2">
            <h3 className="font-mono text-lg font-semibold text-gray-900">
              {quota.type === SignupStatus.IN_OPEN_QUOTA
                ? t("Open quota")
                : quota.type === SignupStatus.IN_QUEUE
                  ? t("Queue")
                  : quota.title}
            </h3>
            <SignUpTable
              signupsPublic={event.signupsPublic}
              publicQuestions={publicQuestions}
              quota={quota}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

async function Tldr({ event }: { event: UserEventResponse }) {
  const t = await getTranslations("ilmomasiina");
  const locale = await getLocale();
  return (
    <div className="rounded-md border-2 border-gray-900 p-4 shadow-solid md:p-6">
      {event.category ? (
        <span className="block">
          <span className="font-medium">{t("Category")}:</span>{" "}
          <span>{event.category}</span>
        </span>
      ) : null}
      {event.location ? (
        <span className="block">
          <span className="font-medium">{t("Location")}:</span>{" "}
          <span>{event.location}</span>
        </span>
      ) : null}
      {event.date ? (
        <span className="block">
          <span className="font-medium">{t("Starts")}:</span>{" "}
          <DateTime
            rawDate={event.date}
            defaultFormattedDate={formatDatetimeYear(event.date, locale)}
            formatOptions={formatDatetimeYearOptions}
          />
        </span>
      ) : null}
      {event.endDate ? (
        <span className="block">
          <span className="font-medium">{t("Ends")}:</span>{" "}
          <DateTime
            rawDate={event.endDate}
            defaultFormattedDate={formatDatetimeYear(event.endDate, locale)}
            formatOptions={formatDatetimeYearOptions}
          />
        </span>
      ) : null}
      {event.price ? (
        <span className="block">
          <span className="font-medium">{t("Price")}:</span>{" "}
          <span>{event.price}</span>
        </span>
      ) : null}
    </div>
  );
}

async function SignUpQuotas({ event }: { event: UserEventResponse }) {
  if (!event.registrationStartDate || !event.registrationEndDate) {
    return null;
  }

  const t = await getTranslations("ilmomasiina");

  const signupsByQuota = getSignupsByQuota(event);

  return (
    <Card className="max-w-prose space-y-4">
      <h2 className="font-mono text-lg font-semibold text-gray-900">
        {t("Signups")}
      </h2>
      <ul className="flex flex-col gap-2">
        {signupsByQuota.map((quota) => (
          <li key={quota.id ?? quota.type} className="contents">
            {quota.type === SignupStatus.IN_QUEUE ? (
              <span>
                {/* The confirmed count only matters when some aren't */}
                {quota.signups.every((s) => s.confirmed)
                  ? t("In queue: {queueCount}", {
                      queueCount: String(quota.signupCount),
                    })
                  : t("In queue: {queueCount} ({confirmedCount} confirmed)", {
                      queueCount: String(quota.signupCount),
                      confirmedCount: String(
                        quota.signups.filter((s) => s.confirmed).length,
                      ),
                    })}
              </span>
            ) : (
              <>
                {/* The count sits beside the title rather than on the bar,
                    where the edge of the fill could cut through it */}
                <div className="flex items-baseline justify-between gap-2">
                  <span id={`quota-${quota.id ?? quota.type}`}>
                    {quota.type === SignupStatus.IN_OPEN_QUOTA
                      ? t("Open quota")
                      : quota.title}
                  </span>
                  <span className="text-sm tabular-nums">
                    {typeof quota.size === "number"
                      ? `${String(Math.min(quota.signupCount, quota.size))} / ${String(quota.size)}`
                      : quota.signupCount}
                  </span>
                </div>
                {/* An unlimited quota has nothing to fill, so it shows only
                    the count. A quota with no places is full, and 0 isn't a
                    valid maximum. */}
                {typeof quota.size === "number" ? (
                  <Progress
                    aria-labelledby={`quota-${quota.id ?? quota.type}`}
                    max={Math.max(quota.size, 1)}
                    value={
                      quota.size > 0
                        ? Math.min(quota.signupCount, quota.size)
                        : 1
                    }
                  />
                ) : null}
              </>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

async function SignUpActions({ event }: { event: UserEventResponse }) {
  const t = await getTranslations("ilmomasiina");
  const locale = await getLocale();
  const messages = await getMessages();
  return (
    <div className="max-w-prose space-y-4 rounded-md border-2 border-gray-900 p-4 shadow-solid md:p-6">
      <h2 className="font-mono text-lg font-semibold text-gray-900">
        {t("Signup")}
      </h2>
      <NextIntlClientProvider locale={locale} messages={messages}>
        <SignupCountdown
          startDate={event.registrationStartDate}
          endDate={event.registrationEndDate}
          event={event}
        />
      </NextIntlClientProvider>
    </div>
  );
}

interface PageProps {
  params: Promise<{
    locale: string;
    slug: string;
  }>;
}

export const generateStaticParams = () => [];

export const generateMetadata = async (props: PageProps): Promise<Metadata> => {
  const locale = await setLocaleFromParams(props.params);
  const { slug } = await props.params;
  const event = await fetchEvent(slug, locale);
  if (!event.ok) {
    // eslint-disable-next-line no-console -- nice to know if something goes wrong
    console.warn("Failed to fetch event from Ilmomasiina", event.error);
    return {};
  }

  // Remove markdown from the description
  const description = (
    await remark()
      .use(stripMarkdown)
      .process(event.data.description ?? "")
  ).toString();

  return {
    title: event.data.title,
    description: description,
    robots: {
      index: false,
    },
  };
};

export default async function Page(props: PageProps) {
  const locale = await setLocaleFromParams(props.params);
  const { slug } = await props.params;

  const event = await fetchEvent(slug, locale);
  const t = await getTranslations("ilmomasiina");
  if (!event.ok && event.error === "ilmomasiina-event-not-found") {
    notFound();
  }

  if (!event.ok) {
    // eslint-disable-next-line no-console -- nice to know if something goes wrong
    console.warn("Failed to fetch event from Ilmomasiina", event.error);
    throw new Error("Failed to fetch event from Ilmomasiina");
  }
  return (
    <main
      id="main"
      className="relative mb-8 flex flex-col items-center gap-2 md:gap-6"
    >
      <div className="relative m-auto flex max-w-full flex-col gap-8 p-4 md:p-6">
        <div className="max-w-5xl space-y-4 md:my-8 md:space-y-8">
          <BackButton>{t("Back")}</BackButton>
          <h1 className="font-mono text-2xl hyphens-auto md:text-4xl">
            {event.data.title}
          </h1>
          <div className="flex flex-col gap-16">
            <div className="flex flex-col gap-4 md:grid md:grid-cols-[2fr_1fr] md:gap-16">
              <div className="flex min-w-0 flex-col gap-8">
                <Tldr event={event.data} />
                {event.data.description ? (
                  <div className="prose">
                    <Markdown
                      remarkPlugins={[
                        [remarkI18n, { locale }],
                        remarkGfm,
                        remarkGfmAlerts,
                      ]}
                      components={{
                        blockquote: MarkdownBlockquote,
                      }}
                    >
                      {event.data.description}
                    </Markdown>
                  </div>
                ) : null}
              </div>
              <div className="flex min-w-0 flex-col gap-8">
                <SignUpActions event={event.data} />
                <SignUpQuotas event={event.data} />
              </div>
            </div>
            <SignUpList event={event.data} />
          </div>
        </div>
      </div>
    </main>
  );
}
