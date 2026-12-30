"use client";

import { ChevronDownIcon } from "@tietokilta/ui";
import { useEffect, useRef, useState } from "react";
import { cn, insertSoftHyphens, type TocItem } from "../../lib/utils";

function HeadingList({
  toc,
  activeHeadingId,
  onHeadingClick,
}: {
  toc: TocItem[];
  activeHeadingId?: string;
  onHeadingClick?: (heading: TocItem) => void;
}) {
  return (
    <ul>
      {toc.map((item) => (
        <li
          className={cn(
            "before:text-gray-600",
            item.level === 2 &&
              "ms-[2ch] mb-2 text-base before:-ms-[2ch] before:me-[1ch] before:content-['#'] before:content-alt-empty last:mb-0",
            item.level === 3 &&
              "ms-[3ch] mb-1 text-sm before:-ms-[3ch] before:me-[1ch] before:content-['##'] before:content-alt-empty last:mb-0",
          )}
          key={item.id}
        >
          <a
            className={cn(
              "underline-offset-2 hover:underline focus-visible:font-bold focus-visible:outline-2 focus-visible:outline-offset-8",
              item.id === activeHeadingId && "font-bold underline",
            )}
            href={`#${item.id}`}
            aria-current={item.id === activeHeadingId ? "location" : undefined}
            onClick={() => onHeadingClick?.(item)}
          >
            {insertSoftHyphens(item.text)}
          </a>
        </li>
      ))}
    </ul>
  );
}

function Desktop({
  activeHeadingId,
  toc,
  className,
}: {
  activeHeadingId?: string;
  toc: TocItem[];
  className?: string;
}) {
  return (
    <div
      className={cn(
        "absolute h-full -translate-x-[calc(100%+1.5rem)] font-mono",
        className,
      )}
    >
      <nav className="sticky top-32 max-h-[70dvh] w-64 overflow-y-auto rounded-md border-2 border-gray-900 scroll-shadows p-6 shadow-solid 2xl:w-72">
        <HeadingList activeHeadingId={activeHeadingId} toc={toc} />
      </nav>
    </div>
  );
}

function Mobile({
  activeHeadingId,
  toc,
  className,
}: {
  activeHeadingId?: string;
  toc: TocItem[];
  className?: string;
}) {
  const activeHeading = toc.find((item) => item.id === activeHeadingId);
  const detailsRef = useRef<HTMLDetailsElement>(null);

  if (!activeHeading) return null;

  return (
    <details
      className={cn(
        "group fixed top-[calc(5.5rem+max(0.5rem,env(safe-area-inset-top)))] left-0 -mt-4 flex w-screen flex-col gap-2 bg-gray-100/80 font-mono backdrop-blur-xs",
        className,
      )}
      ref={detailsRef}
    >
      <summary className="flex cursor-pointer items-center justify-between p-4 px-[max(1rem,var(--safe-x))] shadow-xs drop-shadow-xs group-open:shadow-none group-open:drop-shadow-none group-open:before:fixed group-open:before:inset-0 group-open:before:h-screen group-open:before:w-screen group-open:before:cursor-auto [&::-webkit-details-marker]:hidden [&::marker]:hidden">
        <span
          className={cn(
            "truncate text-2xl font-bold before:me-[2ch] before:text-gray-600",
            activeHeading.level === 2 &&
              "before:content-['#'] before:content-alt-empty",
            activeHeading.level === 3 &&
              "before:content-['##'] before:content-alt-empty",
          )}
        >
          {activeHeading.text}
        </span>
        <ChevronDownIcon className="size-6 transition-all group-open:rotate-180" />
      </summary>
      <nav className="max-h-[50lvh] overflow-y-scroll scroll-shadows-sm px-[max(1rem,var(--safe-x))] py-2 shadow-xs drop-shadow-xs">
        <HeadingList
          activeHeadingId={activeHeadingId}
          onHeadingClick={() => detailsRef.current?.removeAttribute("open")}
          toc={toc}
        />
      </nav>
    </details>
  );
}

export function TableOfContents({ toc }: { toc: TocItem[] }) {
  const [activeHeadingId, setActiveId] = useState<string>();

  useEffect(() => {
    const main = document.querySelector("main");
    if (!main || !toc.length) return undefined;
    let targets: { id: string; top: number }[] = [];

    function track() {
      const y = window.scrollY + 1;
      // Several short sections can share the last reachable scroll position.
      // Prefer the requested fragment there, otherwise highlight the last one.
      if (y + window.innerHeight >= document.documentElement.scrollHeight) {
        const requested = targets.find(
          ({ id, top }) =>
            id === location.hash.slice(1) && top >= window.scrollY - 1,
        );
        if (requested || window.scrollY > 0) {
          setActiveId((requested ?? targets.at(-1))?.id);
          return;
        }
      }
      setActiveId(targets.findLast(({ top }) => top <= y)?.id);
    }

    const collect = () => {
      // Measure at layout changes. A heading becomes current at the same
      // scroll position a link to its fragment would land on.
      targets = [];
      for (const { id } of toc) {
        const heading = document.getElementById(id);
        if (!heading?.getClientRects().length) continue;
        const margin = parseFloat(getComputedStyle(heading).scrollMarginTop);
        targets.push({
          id,
          top: heading.getBoundingClientRect().top + window.scrollY - margin,
        });
      }
      track();
    };
    collect();
    const observer = new ResizeObserver(collect);
    observer.observe(main);
    window.addEventListener("scroll", track, { passive: true });
    window.addEventListener("resize", collect);
    window.addEventListener("hashchange", track);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", track);
      window.removeEventListener("resize", collect);
      window.removeEventListener("hashchange", track);
    };
  }, [toc]);

  if (!toc.length) return null;

  return (
    <>
      <Desktop
        activeHeadingId={activeHeadingId}
        className="z-20 hidden xl:block"
        toc={toc}
      />
      <Mobile
        activeHeadingId={activeHeadingId}
        className="z-20 xl:hidden"
        toc={toc}
      />
    </>
  );
}
