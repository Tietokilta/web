import { useEffect, useRef, type ReactNode } from "react";
import { usePathnameLocale } from "@lib/use-pathname-locale";
import { cn } from "../../lib/utils";

export function Sidebar({
  activeHeadingId,
  children,
  className,
}: {
  activeHeadingId?: string;
  children: ReactNode;
  className?: string;
}) {
  const isFinnish = usePathnameLocale() === "fi";
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const panel = panelRef.current;
    if (!activeHeadingId || !panel) return undefined;
    const current = panel.querySelector<HTMLElement>(
      'a[aria-current="location"]',
    );
    if (!current) return undefined;

    // Move only the outline, and let readers browse it independently.
    const reveal = () => {
      if (panel.matches(":hover, :focus-within")) return;
      const top = current.offsetTop - panel.scrollTop;
      if (top < 0 || top + current.offsetHeight > panel.clientHeight) {
        panel.scrollTop =
          current.offsetTop - (panel.clientHeight - current.offsetHeight) / 2;
      }
    };
    const onBlur = (event: FocusEvent) => {
      if (
        event.relatedTarget instanceof Node &&
        panel.contains(event.relatedTarget)
      )
        return;
      reveal();
    };
    const observer = new ResizeObserver(reveal);
    observer.observe(panel);
    panel.addEventListener("pointerleave", reveal);
    panel.addEventListener("focusout", onBlur);
    return () => {
      observer.disconnect();
      panel.removeEventListener("pointerleave", reveal);
      panel.removeEventListener("focusout", onBlur);
    };
  }, [activeHeadingId]);

  return (
    <aside
      className={cn(
        "absolute h-full -translate-x-[calc(100%+1.5rem)] font-mono",
        className,
      )}
    >
      <nav
        ref={panelRef}
        aria-label={isFinnish ? "Tällä sivulla" : "On this page"}
        className="sticky top-24 max-h-[calc(100dvh-7rem)] w-64 overflow-y-auto overscroll-contain rounded-md border-2 border-gray-900 scroll-shadows p-4 wrap-anywhere shadow-solid 2xl:w-72"
      >
        <a
          href="#page_content"
          className="sr-only focus-visible:not-sr-only focus-visible:mb-3 focus-visible:block focus-visible:underline"
        >
          {isFinnish ? "Ohita sisällysluettelo" : "Skip table of contents"}
        </a>
        {children}
      </nav>
    </aside>
  );
}
