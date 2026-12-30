import { TZDate } from "@date-fns/tz";
import { clsx, type ClassValue } from "clsx";
import { getISOWeek, getISOWeekYear } from "date-fns";
import { twMerge } from "tailwind-merge";
import type { EditorState, Node } from "@lexical-types";
import type { Committee } from "@payload-types";
import { type Locale } from "../locales/server";

export const cn = (...inputs: ClassValue[]): string => twMerge(clsx(inputs));

export const lexicalNodeToTextContent = (node: Node): string => {
  if (!("children" in node)) {
    if (node.type === "text") return node.text;

    return "";
  }

  const children = node.children;
  return children.map((child) => lexicalNodeToTextContent(child)).join("");
};

export const stringToId = (string: string): string =>
  string
    // split accents and other diacritics
    .normalize("NFD")
    // remove split accents
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .trim()
    // remove all characters except a-z, 0-9, space and hyphen
    .replace(/[^a-z0-9 -]/g, "")
    .replace(/\s/g, "-");

export const makeUniqueId = (
  baseId: string,
  seenIds: Map<string, number>,
): string => {
  const count = seenIds.get(baseId) ?? 0;
  seenIds.set(baseId, count + 1);
  return count === 0 ? baseId : `${baseId}-${count}`;
};

export interface TocItem {
  text: string;
  level: 2 | 3;
  id: string;
}

type ContentsEntry = TocItem | { committeeYear: string; prefix: string };

export const committeeHeading = (
  committee: Committee,
  seenIds: Map<string, number>,
  prefix = `committee-card-${committee.year}`,
): TocItem => ({
  text: committee.name.trim(),
  level: 2,
  id: makeUniqueId(
    `${prefix}-${stringToId(committee.name) || committee.id}`,
    seenIds,
  ),
});

const collectHeadings = (
  nodes: Node[],
  toc: ContentsEntry[],
  seenIds: Map<string, number>,
  onlyTopLevel: boolean,
): void => {
  for (const node of nodes) {
    if (node.type === "heading" && (node.tag === "h2" || node.tag === "h3")) {
      const level = parseInt(node.tag[1], 10) as 2 | 3;
      if (onlyTopLevel && level === 3) continue;

      const text = lexicalNodeToTextContent(node);
      const baseId = stringToId(text);
      const id = makeUniqueId(baseId, seenIds);

      toc.push({ text, level, id });
    } else if (
      node.type === "relationship" &&
      node.relationTo === "committees" &&
      node.value?.name
    ) {
      toc.push(committeeHeading(node.value, seenIds));
    } else if (
      node.type === "block" &&
      node.fields.blockType === "committees-in-year"
    ) {
      toc.push({
        committeeYear: node.fields.year,
        prefix: makeUniqueId(`committee-${node.fields.year}`, seenIds),
      });
    } else if (node.type === "block") {
      walkBlockFields(node.fields, toc, seenIds, onlyTopLevel);
    }
  }
};

const walkBlockFields = (
  value: unknown,
  toc: ContentsEntry[],
  seenIds: Map<string, number>,
  onlyTopLevel: boolean,
): void => {
  if (!value || typeof value !== "object") return;
  const maybeRoot = (value as { root?: { children?: unknown } }).root;
  if (maybeRoot && Array.isArray(maybeRoot.children)) {
    collectHeadings(maybeRoot.children as Node[], toc, seenIds, onlyTopLevel);
    return;
  }
  const children = Array.isArray(value) ? value : Object.values(value);
  for (const child of children) {
    walkBlockFields(child, toc, seenIds, onlyTopLevel);
  }
};

export const generateTocFromRichText = (
  content?: EditorState,
  onlyTopLevel = false,
): ContentsEntry[] => {
  if (!content) return [];
  const toc: ContentsEntry[] = [];
  const seenIds = new Map<string, number>();
  collectHeadings(content.root.children, toc, seenIds, onlyTopLevel);
  return toc;
};

/**
 * Insert soft hyphens or breaks where lacking in the Finnish dictionary.
 *
 * **Finnish dictionary not supported in Chromium browsers.**
 */
export const insertSoftHyphens = (text: string): string => {
  return (
    text
      // soft-break before @ sign
      .replaceAll(/(?<word>@)/g, "\u200b$<word>")
      // soft-break after /
      .replaceAll(/(?<word>\/)/g, "$<word>\u200b")
      // soft-hyphen after toimikunta
      .replaceAll(/(?<word>toimikunta)/g, "\u00ad$<word>")
      // soft-hyphen after työryhmä
      .replaceAll(/(?<word>työryhmä)/g, "\u00ad$<word>")
      // soft-hyphen after henkilö
      .replaceAll(/(?<word>henkilö)/g, "\u00ad$<word>")
      // soft-hyphen after vastaava
      .replaceAll(/(?<word>vastaava)/g, "\u00ad$<word>")
  );
};

export type GetDateTimeFormatterOptions = Omit<
  Intl.DateTimeFormatOptions,
  "timeZone"
>;

/**
 * Construct a function that formats a date string to a given format.
 */
export function getDateTimeFormatter(options: GetDateTimeFormatterOptions) {
  const formatFn = (
    date: string,
    locale?: Locale,
    timeZone = "Europe/Helsinki",
  ): string => {
    const formatter = new Intl.DateTimeFormat(`${locale ?? "fi"}-FI`, {
      ...options,
      timeZone,
    });

    return formatter.format(new Date(date));
  };

  return formatFn;
}

export const formatDateTimeSecondsOptions = {
  day: "numeric",
  month: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
} as const;
/**
 * Get date in format 12.2.2024 18:00:03
 */
export const formatDateTimeSeconds = getDateTimeFormatter(
  formatDateTimeSecondsOptions,
);

export const formatDateTimeOptions = {
  weekday: "short",
  day: "numeric",
  month: "numeric",
  hour: "numeric",
  minute: "numeric",
} as const;
/**
 * Get date in format "su 12.2. klo 18"
 */
export const formatDateTime = getDateTimeFormatter(formatDateTimeOptions);

export const formatDatetimeYearOptions = {
  weekday: "short",
  day: "numeric",
  month: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "numeric",
} as const;
/**
 * Get date in format "su 12.2.2024 klo 18"
 */
export const formatDatetimeYear = getDateTimeFormatter(
  formatDatetimeYearOptions,
);

export const formatDateYearOptions = {
  day: "numeric",
  month: "numeric",
  year: "numeric",
} as const;
/**
 * Get date in format "12.2.2024"
 */
export const formatDateYear = getDateTimeFormatter(formatDateYearOptions);

const formatDateOptions = {
  day: "numeric",
  month: "numeric",
} as const;
/**
 * Get date in format "12.2."
 */
export const formatDate = getDateTimeFormatter(formatDateOptions);

const TIMEZONE = "Europe/Helsinki";

export const isThisWeek = (date: string): boolean => {
  const now = new TZDate(new Date(), TIMEZONE);
  const eventDate = new TZDate(new Date(date), TIMEZONE);
  return (
    getISOWeek(now) === getISOWeek(eventDate) &&
    getISOWeekYear(now) === getISOWeekYear(eventDate)
  );
};

export const isNextWeek = (date: string): boolean => {
  const now = new TZDate(new Date(), TIMEZONE);
  const nextWeek = new TZDate(new Date(now.getTime() + 7 * 86400000), TIMEZONE);
  const eventDate = new TZDate(new Date(date), TIMEZONE);
  return (
    getISOWeek(nextWeek) === getISOWeek(eventDate) &&
    getISOWeekYear(nextWeek) === getISOWeekYear(eventDate)
  );
};

export const isLater = (date: string): boolean =>
  !isThisWeek(date) && !isNextWeek(date);

export const byDate = (
  a: { date?: string | null },
  b: { date?: string | null },
): number => {
  if (!a.date || !b.date) return 0;
  return new Date(a.date).getTime() - new Date(b.date).getTime();
};

export function assertUnreachable(value: never) {
  throw new Error("Didn't expect to get here", { cause: { value } });
}

export type NonNullableKeys<T, K extends keyof T> = T & {
  [P in K]-?: NonNullable<T[P]>;
};

export const currencyFormatter = (locale: Locale, amount: number): string => {
  const fullLocale = `${locale}-FI`;
  return new Intl.NumberFormat(fullLocale, {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 0,
  }).format(amount / 100);
};
