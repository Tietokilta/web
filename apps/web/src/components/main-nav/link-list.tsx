"use client";

import {
  Button,
  ExternalLinkIcon,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuTrigger,
  RenderIcon,
  navigationMenuTriggerStyle,
} from "@tietokilta/ui";
import NextLink, { type LinkProps } from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, type HTMLProps } from "react";
import { localizeHref } from "@i18n/routing";
import { usePathnameLocale } from "@lib/use-pathname-locale";
import type { MainNavigationItem, Page, Topic } from "@payload-types";
import { cn } from "../../lib/utils";

// Links keep 0.5rem of padding. The room around them comes from Spacer.
const fluidPaddingClassName = "px-2";

function Link({
  href,
  className,
  ...props
}: Omit<LinkProps & HTMLProps<HTMLAnchorElement>, "ref">) {
  const pathname = usePathname();
  const isActive = pathname === href;

  return (
    <NavigationMenuLink active={isActive} asChild className={className}>
      <NextLink href={href} {...props} />
    </NavigationMenuLink>
  );
}

function NavigationLink({
  pageOrTopic,
}: {
  pageOrTopic: MainNavigationItem[number];
}) {
  const locale = usePathnameLocale();

  if (pageOrTopic.type === "page") {
    const localisedPath =
      (pageOrTopic.pageConfig?.page as Page | undefined)?.path ?? "#broken";
    const page = pageOrTopic.pageConfig?.page as Page;
    return (
      <div className="group/link relative flex h-20 items-center justify-center">
        <Link
          className={cn(
            navigationMenuTriggerStyle(),
            fluidPaddingClassName,
            "relative z-10 hover:underline",
          )}
          href={localisedPath}
        >
          {page.title}
        </Link>
        {!!page.icon && (
          <span
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center"
          >
            <RenderIcon
              width={80}
              height={80}
              aria-hidden="true"
              className="z-0 opacity-0 transition-opacity duration-300 group-hover/link:opacity-15"
              name={page.icon ?? "HelpCircle"}
            />
          </span>
        )}
      </div>
    );
  }

  const topic = pageOrTopic.topicConfig?.topic as Topic;
  return (
    <>
      <div className="group/link relative flex h-20 items-center justify-center">
        <NavigationMenuTrigger className={fluidPaddingClassName}>
          <span className="hover:underline">{topic.title}</span>
          {!!topic.icon && (
            <span
              aria-hidden="true"
              className="absolute inset-0 flex items-center justify-center"
            >
              <RenderIcon
                width={100}
                height={100}
                aria-hidden="true"
                className="z-0 opacity-0 transition-opacity duration-300 group-hover/link:opacity-30"
                name={topic.icon ?? "HelpCircle"}
              />
            </span>
          )}
        </NavigationMenuTrigger>
      </div>
      <NavigationMenuContent>
        <ul className="flex flex-wrap justify-center gap-x-8 gap-y-6 p-6 xl:gap-x-16 xl:p-8">
          {pageOrTopic.topicConfig?.categories?.map((linkCategorySublist) => (
            <li key={linkCategorySublist.title}>
              <header className="mb-4 text-xl font-bold">
                {linkCategorySublist.title}
              </header>
              <ul>
                {linkCategorySublist.pages?.map(({ page }) => (
                  <li key={(page as Page).id}>
                    <Button
                      asChild
                      className="m-0 mr-2 w-full border-b-0 p-0"
                      variant="link"
                    >
                      <Link href={(page as Page).path ?? "#broken"}>
                        {(page as Page).title}
                      </Link>
                    </Button>
                  </li>
                ))}
                {linkCategorySublist.externalLinks?.map((externalLink) => (
                  <li key={externalLink.title}>
                    <Button
                      asChild
                      className="relative z-10 my-2 w-full border-b-0 px-2"
                      variant="outlineLink"
                    >
                      <Link
                        href={localizeHref(externalLink.href, locale)}
                        target="_blank"
                        className="flex justify-between gap-1"
                      >
                        <RenderIcon
                          className="size-6"
                          name={externalLink.icon}
                        />
                        <span>{externalLink.title}</span>
                        <ExternalLinkIcon className="size-4" />
                      </Link>
                    </Button>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </NavigationMenuContent>
    </>
  );
}

/**
 * Empty room beside a link. Every spacer starts the same width, and flexbox
 * shrinks same-width items by the same amount, so when the bar runs out of room
 * every gap gives up the same space whatever the labels say.
 */
function Spacer({ className }: { className?: string }) {
  return (
    <li aria-hidden="true" className={cn("w-2.5 min-w-0 xl:w-3", className)} />
  );
}

export const LinkList = ({
  links,
  className,
}: {
  links: MainNavigationItem;
  className?: string;
}) =>
  links.map((pageOrTopic) => (
    <Fragment key={pageOrTopic.id}>
      <Spacer className={className} />
      <NavigationMenuItem className={cn("shrink-0", className)}>
        <NavigationLink pageOrTopic={pageOrTopic} />
      </NavigationMenuItem>
      <Spacer className={className} />
    </Fragment>
  ));
