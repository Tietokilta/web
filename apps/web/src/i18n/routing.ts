import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["fi", "en"],
  defaultLocale: "fi",
  localePrefix: "always",
  localeDetection: false,
  // src/proxy.ts owns the locale cookie
  localeCookie: false,
  // Pages set their own hreflang links, since slugs differ between locales
  alternateLinks: false,
});

export type Locale = (typeof routing.locales)[number];

/**
 * Editors link to pages of this site that are not CMS pages by their path
 * without a locale, such as /pakuvaraus. Keeps the visitor in the locale they
 * are reading, where the proxy would choose by cookie. Other URLs stay as they
 * are.
 */
export function localizeHref(href: string, locale: Locale): string {
  const isSitePath = href.startsWith("/") && !href.startsWith("//");
  const hasLocale = routing.locales.some(
    (known) => href === `/${known}` || href.startsWith(`/${known}/`),
  );
  return isSitePath && !hasLocale ? `/${locale}${href}` : href;
}
