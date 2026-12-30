import { cache, type JSX } from "react";
import type { CommitteesYearBlockNode } from "@lexical-types";
import { fetchCommittees } from "../../lib/api/committees";
import { committeeHeading } from "../../lib/utils";
import { getLocale } from "../../locales/server";
import { CommitteeCard } from "../committee-card";

// The page contents and the cards must use the same visible committees in the same order.
export const committeesWithHeadings = cache(
  async (year: string, prefix: string) => {
    const locale = await getLocale();
    const committees = await fetchCommittees({
      where: { year: { equals: year }, hidden: { not_equals: true } },
      locale,
    });

    if (!committees || committees.length === 0) {
      // eslint-disable-next-line no-console -- Nice to know if there is a missing year
      console.warn(`No committees found for year ${year}`);
      return [];
    }
    const sorted = committees.toSorted((a, b) => {
      if (!a.name || !b.name) return Number(!a.name) - Number(!b.name);
      // Puts others as last element in the list.
      const others = ["muut", "others"];
      const isAOthers = others.includes(a.name.toLowerCase());
      const isBOthers = others.includes(b.name.toLowerCase());
      if (isBOthers) return -1;
      if (isAOthers) return 1;
      return a.name.localeCompare(b.name, locale);
    });
    const seenIds = new Map<string, number>();
    return sorted.map((committee) => ({
      committee,
      heading: committee.name
        ? committeeHeading(committee, seenIds, prefix)
        : undefined,
    }));
  },
);

export async function CommitteeList({
  year,
  prefix,
}: {
  year: CommitteesYearBlockNode["fields"]["year"];
  prefix: string;
}): Promise<JSX.Element> {
  const committees = await committeesWithHeadings(year, prefix);
  return (
    <>
      {committees.map(({ committee, heading }) => (
        <CommitteeCard
          committee={committee}
          headingId={heading?.id}
          key={committee.id}
        />
      ))}
    </>
  );
}
