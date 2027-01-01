import { Card } from "@tietokilta/ui";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AdminBar } from "@components/admin-bar";
import { committeesWithHeadings } from "@components/committee-list";
import { LexicalSerializer } from "@components/lexical/lexical-serializer";
import { LivePreview } from "@components/live-preview-server";
import { TableOfContents } from "@components/table-of-contents";
import AllEventsPage from "@custom-pages/all-events-page";
import EventsPage from "@custom-pages/events-page";
import WeeklyNewsletterPage from "@custom-pages/weekly-newsletter-page";
import WeeklyNewslettersListPage from "@custom-pages/weekly-newsletters-list-page";
import type { EditorState } from "@lexical-types";
import { fetchPage, fetchPagePaths } from "@lib/api/pages";
import { generateTocFromRichText, insertSoftHyphens } from "@lib/utils";
import { setLocaleFromParams, type Locale } from "@locales/server";
import type { Page as CMSPage } from "@payload-types";

interface NextPage<Params extends Record<string, unknown>> {
  params: Promise<Params>;
}

type Props = NextPage<{ locale: string; path: string[] }>;

// Render CMS pages on first request and cache them until Payload revalidates them
export const generateStaticParams = () => [];

const getPage = async (path: string[], locale: Locale) => {
  if (path.length !== 1 && path.length !== 2) {
    return notFound();
  }

  const pagePath = `/${path.join("/")}`;
  const fullPath = `/${locale}${pagePath}`;

  const page = await fetchPage({
    where: {
      path: {
        equals: fullPath,
      },
    },
    locale,
  });

  if (!page) {
    const otherLang = locale === "fi" ? "en" : "fi";
    const otherFullPath = `/${otherLang}${pagePath}`;
    const localizedPathKey = `path.${otherLang}` as const;

    const otherPage = await fetchPage({
      // @ts-expect-error Typescript doesn't get as const keys in object assignments it seems
      where: {
        [localizedPathKey]: {
          equals: otherFullPath,
        },
      },
      locale: "all",
    });

    if (!otherPage?.path) {
      return notFound();
    }

    const allLocalesPath = otherPage.path as unknown as Record<Locale, string>;
    const localizedPath = allLocalesPath[locale];

    if (!localizedPath) {
      return notFound();
    }

    return redirect(localizedPath);
  }

  return page;
};

export const generateMetadata = async (props: Props): Promise<Metadata> => {
  const locale = await setLocaleFromParams(props.params);
  const { path } = await props.params;
  const page = await getPage(path, locale);
  const pagePaths = await fetchPagePaths({
    where: { id: { equals: page.id } },
    depth: 0,
    select: { path: true },
    locale: "all",
  });
  // Slugs differ between locales, so each language version has its own path
  const paths = pagePaths?.path as unknown as
    | Partial<Record<Locale, string>>
    | undefined;

  return {
    title: page.title,
    alternates: {
      canonical: page.path,
      languages: { ...paths, "x-default": paths?.fi },
    },
    description: page.description,
    openGraph: {
      type: "article",
      publishedTime: page.createdAt,
      modifiedTime: page.updatedAt,
      images: `/next_api/og/cms-page?title=${encodeURIComponent(page.title)}&description=${encodeURIComponent(page.description)}`,
    },
    ...(page.noIndex ? { robots: { index: false } } : {}),
  };
};

async function pageContents(
  content: EditorState | undefined,
  topLevelOnly: boolean,
) {
  const entries = generateTocFromRichText(content, topLevelOnly);
  const items = await Promise.all(
    entries.map(async (entry) => {
      if (!("committeeYear" in entry)) return entry;
      const cards = await committeesWithHeadings(
        entry.committeeYear,
        entry.prefix,
      );
      return cards.flatMap(({ heading }) => heading ?? []);
    }),
  );
  return items.flat();
}

function Content({ content }: { content?: EditorState }) {
  if (!content) return null;

  return (
    <article className="prose max-w-prose text-pretty hyphens-auto prose-headings:scroll-mt-40 lg:prose-headings:scroll-mt-24">
      <LexicalSerializer nodes={content.root.children} />
    </article>
  );
}

async function Page(props: Props) {
  const locale = await setLocaleFromParams(props.params);
  const { path } = await props.params;
  const page = await getPage(path, locale);

  if (page.type === "events-list") {
    return <EventsPage />;
  }

  if (page.type === "all-events-list") {
    return <AllEventsPage />;
  }

  if (page.type === "weekly-newsletter") {
    return <WeeklyNewsletterPage />;
  }

  if (page.type === "weekly-newsletters-list") {
    return <WeeklyNewslettersListPage />;
  }

  if (page.type === "redirect") {
    const redirectToPage = page.redirectToPage as CMSPage | undefined;
    if (!redirectToPage?.path) {
      // eslint-disable-next-line no-console -- nice to know
      console.error("Redirect page missing redirect target", page);
      return notFound();
    }

    return redirect(redirectToPage.path);
  }

  if (page.type === "external-redirect") {
    const href = page.externalLink as string | undefined;
    if (!href) {
      // eslint-disable-next-line no-console -- nice to know
      console.error("External redirect page missing URL", page);
      return notFound();
    }
    return redirect(href);
  }

  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- extra safety just in case
  if (page.type !== "standard") {
    // eslint-disable-next-line no-console -- nice to know
    console.error("Unknown page type", page.type);
    // eslint-disable-next-line no-console -- we really should start using logger
    console.error(page);
    return notFound();
  }

  const content = page.content as unknown as EditorState | undefined;

  return (
    <>
      <main
        id="main"
        className="relative mb-8 flex flex-col items-center gap-2 md:gap-6"
      >
        <header className="full-bleed flex min-h-[15svh] items-center justify-center self-stretch bg-gray-900 p-2 px-[max(0.5rem,var(--safe-x))] text-gray-100 md:min-h-[25svh]">
          <h1 className="font-mono text-4xl wrap-anywhere hyphens-auto md:text-5xl">
            {insertSoftHyphens(page.title)}
          </h1>
        </header>

        <div className="page-content">
          {page.tableOfContents !== "none" ? (
            <TableOfContents
              toc={await pageContents(
                content,
                page.tableOfContents === "top-level",
              )}
            />
          ) : null}
          <Card
            id="page_content"
            tabIndex={-1}
            className="max-w-prose scroll-mt-24"
          >
            <p>{page.description}</p>
          </Card>
          <Content content={content} />
        </div>
      </main>
      <LivePreview />
      <AdminBar collection="pages" id={page.id} />
    </>
  );
}

export default Page;
