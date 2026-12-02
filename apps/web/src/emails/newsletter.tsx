import * as React from "react";
import { type EditorState } from "@lexical-types";
import { type NewsItem, type WeeklyNewsletter } from "@payload-types";
import {
  Calendar,
  Greetings,
  NewsletterCategory,
  TableOfContents,
} from "./helper-components";
import {
  byDate,
  formatDateYear,
  isLater,
  isNextWeek,
  isThisWeek,
  type TocItem,
} from "./utils/utils";

interface NewsletterEmailProps {
  newsletter: WeeklyNewsletter;
  locale: "en" | "fi";
  PUBLIC_LEGACY_URL: string;
  PUBLIC_FRONTEND_URL: string;
}

export function Newsletter({
  newsletter,
  locale,
  PUBLIC_FRONTEND_URL,
}: NewsletterEmailProps): React.ReactElement {
  const t = {
    en: {
      calendar: "Calendar",
      guild: "Guild",
      "ayy-aalto": "AYY & Aalto",
      other: "Other",
      "bottom-corner": "Bottom Corner",
      read: "Read",
      path: "weekly-newsletters",
      "old-link": "old weekly newsletters",
      summary: "Table of Contents",
    },
    fi: {
      calendar: "Kalenteri",
      guild: "Kilta",
      "ayy-aalto": "AYY & Aalto",
      other: "Muut",
      "bottom-corner": "Pohjanurkkaus",
      read: "Lue",
      path: "viikkotiedotteet",
      "old-link": "vanhoja viikkotiedotteita",
      summary: "Sisällysluettelo",
    },
  };

  const greetings = newsletter.greetings as EditorState | undefined;

  const allNewsItems =
    newsletter.newsItems?.map((item) => item.newsItem as NewsItem) ?? [];

  const guildNewsItems = allNewsItems.filter(
    (newsItem) => newsItem.newsItemCategory === "guild",
  );
  const ayyAaltoNewsItems = allNewsItems.filter(
    (newsItem) => newsItem.newsItemCategory === "ayy-aalto",
  );
  const otherNewsItems = allNewsItems.filter(
    (newsItem) => newsItem.newsItemCategory === "other",
  );
  const bottomCornerNewsItems = allNewsItems.filter(
    (newsItem) => newsItem.newsItemCategory === "bottom-corner",
  );

  const eventsThisWeek = allNewsItems
    .filter((newsItem) => newsItem.date && isThisWeek(newsItem.date))
    .toSorted(byDate);
  const eventsNextWeek = allNewsItems
    .filter((newsItem) => newsItem.date && isNextWeek(newsItem.date))
    .toSorted(byDate);
  const eventsLater = allNewsItems
    .filter((newsItem) => newsItem.date && isLater(newsItem.date))
    .toSorted(byDate);
  const signupsThisWeek = allNewsItems
    .filter(
      (newsItem) =>
        newsItem.signupStartDate && isThisWeek(newsItem.signupStartDate),
    )
    .toSorted(byDate);
  const showCalendar =
    eventsThisWeek.length > 0 ||
    eventsNextWeek.length > 0 ||
    eventsLater.length > 0 ||
    signupsThisWeek.length > 0;
  const toc: TocItem[] = [
    showCalendar ? { text: t[locale].calendar, children: [] } : null,
    guildNewsItems.length > 0
      ? {
          text: t[locale].guild,
          children: guildNewsItems.map((newsItem) => ({
            text: newsItem.title,
          })),
        }
      : null,
    ayyAaltoNewsItems.length > 0
      ? {
          text: t[locale]["ayy-aalto"],
          children: ayyAaltoNewsItems.map((newsItem) => ({
            text: newsItem.title,
          })),
        }
      : null,
    otherNewsItems.length > 0
      ? {
          text: t[locale].other,
          children: otherNewsItems.map((newsItem) => ({
            text: newsItem.title,
          })),
        }
      : null,
    bottomCornerNewsItems.length > 0
      ? {
          text: t[locale]["bottom-corner"],
          children: bottomCornerNewsItems.map((newsItem) => ({
            text: newsItem.title,
          })),
        }
      : null,
  ].filter((itemOrNull): itemOrNull is TocItem => Boolean(itemOrNull));
  const newsletterCategories = [
    { title: t[locale].guild, newsItems: guildNewsItems },
    { title: t[locale]["ayy-aalto"], newsItems: ayyAaltoNewsItems },
    { title: t[locale].other, newsItems: otherNewsItems },
    { title: t[locale]["bottom-corner"], newsItems: bottomCornerNewsItems },
  ];
  return (
    <div lang={locale}>
      <div>
        <h1>{newsletter.title}</h1>
        <p>{formatDateYear(newsletter.createdAt)}</p>
        <Greetings content={greetings} />
        <h2>{t[locale].summary}</h2>
        <TableOfContents toc={toc} />

        <Calendar
          eventsThisWeek={eventsThisWeek}
          eventsNextWeek={eventsNextWeek}
          eventsLater={eventsLater}
          signupsThisWeek={signupsThisWeek}
          locale={locale}
          order="1."
        />
        {newsletterCategories
          .filter((c) => c.newsItems.length > 0)
          .map((category, index) => (
            <NewsletterCategory
              key={category.title}
              title={category.title}
              newsItems={category.newsItems}
              locale={locale}
              order={
                showCalendar
                  ? `${(index + 2).toString()}.`
                  : `${(index + 1).toString()}.`
              }
            />
          ))}
      </div>

      <p>
        {t[locale].read}{" "}
        <a href={`${PUBLIC_FRONTEND_URL}/${locale}/${t[locale].path}`}>
          {t[locale]["old-link"]}
        </a>
      </p>
    </div>
  );
}

export default Newsletter;
