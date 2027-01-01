import {
  ChevronDownIcon,
  GavelIcon,
  GmailIcon,
  TelegramIcon,
} from "@tietokilta/ui";
import Image from "next/image";
import type { JSX } from "react";
import type { Committee, CommitteeMember, Media } from "@payload-types";
import TikLogo from "../../assets/TiK-logo.png";
import { cn, insertSoftHyphens } from "../../lib/utils";

function CommitteeMemberCard({
  committeeMember,
}: {
  committeeMember: CommitteeMember;
}) {
  if (
    committeeMember.name === null ||
    committeeMember.name === undefined ||
    committeeMember.title === null ||
    committeeMember.title === undefined
  ) {
    // Name and title are required, but the imported data might be incomplete
    return null;
  }
  const photo = committeeMember.photo as Media | undefined;
  const isChair = !!committeeMember.chair;
  const name = committeeMember.name.replace(/-/g, "\u2011"); // use non-breaking hyphens
  const parseTG = (username: string) => username.replace("@", "");
  return (
    <li className="relative row-span-3 grid grid-cols-1 grid-rows-subgrid gap-y-0 border-2 border-gray-900 bg-gray-100 text-center leading-tight text-balance wrap-anywhere">
      {/* Reserve the row before lazy portraits load so Firefox keeps the heading in place. */}
      <div className="col-start-1 row-start-1 aspect-square max-h-48 w-full">
        <Image
          alt={photo?.alt ?? ""}
          className={cn(
            "h-full w-full border-b-2 border-gray-900 object-center",
            photo?.url ? "object-cover" : "bg-gray-100 object-contain",
          )}
          height={photo?.height ? Math.trunc(photo.height) : undefined}
          src={photo?.url ?? TikLogo}
          width={photo?.width ? Math.trunc(photo.width) : undefined}
        />
      </div>
      {isChair ? <GavelIcon className="absolute top-0 left-0 size-6" /> : null}
      <span className="self-center px-1 pt-1 font-medium">{name}</span>
      <span className="px-1 pb-1 text-sm">
        {insertSoftHyphens(committeeMember.title)}
      </span>
      {committeeMember.email || committeeMember.telegramUsername ? (
        <div className="col-start-1 row-start-1 m-1 flex place-self-end overflow-hidden rounded-md border-2 border-gray-900 bg-gray-100 *:grid *:size-9 *:place-items-center *:hover:bg-gray-200 *:focus-visible:outline-2 *:focus-visible:-outline-offset-2">
          {committeeMember.email ? (
            <a
              aria-label={`${committeeMember.name} Email: ${committeeMember.email}`}
              href={`mailto:${committeeMember.email}`}
            >
              <GmailIcon className="size-5" />
            </a>
          ) : null}
          {committeeMember.telegramUsername ? (
            <a
              aria-label={`${committeeMember.name} Telegram: ${parseTG(committeeMember.telegramUsername)}`}
              href={`https://t.me/${parseTG(committeeMember.telegramUsername)}`}
              rel="noopener noreferrer"
              target="_blank"
            >
              <TelegramIcon className="size-5" />
            </a>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

export function CommitteeCard({
  committee,
  headingId,
  isTightLayout = false,
}: {
  committee: Committee;
  headingId: string | undefined;
  isTightLayout?: boolean;
}): JSX.Element {
  return (
    <section
      className={cn(
        "not-prose relative my-6 flex overflow-hidden rounded-md border-2 border-gray-900 px-2 pt-11 font-mono shadow-solid md:my-8 md:px-4 lg:px-6",
        !isTightLayout && "wide-block committee-grid",
      )}
    >
      <details open className="group w-full">
        <summary className="absolute top-0 left-0 flex w-full cursor-pointer justify-between border-b-2 border-gray-900 bg-gray-100 p-2 [&::-webkit-details-marker]:hidden [&::marker]:hidden">
          <span className="flex w-5 gap-1 sm:w-8">
            <span className="size-2 rounded-full border border-gray-900 bg-secondary-600 sm:size-3" />
            <span className="size-2 rounded-full border border-gray-900 bg-primary-600 sm:size-3" />
          </span>
          <h2
            id={headingId}
            className="scroll-mt-40 self-center truncate font-medium lg:scroll-mt-24"
          >
            {committee.name}
          </h2>
          <ChevronDownIcon className="size-6 transition-all group-open:rotate-180" />
        </summary>
        <ul className="my-6 grid w-full grid-cols-[repeat(auto-fill,minmax(128px,1fr))] gap-2 min-[28rem]:grid-cols-[repeat(auto-fill,minmax(160px,1fr))] md:gap-4 lg:gap-6 xl:grid-cols-[repeat(auto-fill,minmax(180px,1fr))] xl:gap-8">
          {committee.committeeMembers.map(({ committeeMember }) => {
            if (!committeeMember) {
              // eslint-disable-next-line no-console -- For debugging
              console.error(
                `Committee ${committee.name} contains a committee member with no value`,
              );
              return null;
            }
            return (
              <CommitteeMemberCard
                committeeMember={committeeMember as CommitteeMember}
                key={(committeeMember as CommitteeMember).id}
              />
            );
          })}
        </ul>
      </details>
    </section>
  );
}
