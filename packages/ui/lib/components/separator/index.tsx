import * as React from "react";
import { cn } from "../../utils";

// A horizontal separator is a void <hr>, so it takes no children
interface SeparatorProps extends Omit<
  React.HTMLAttributes<HTMLElement>,
  "children" | "dangerouslySetInnerHTML"
> {
  orientation?: "horizontal" | "vertical";
  /** A purely visual line, hidden from screen readers */
  decorative?: boolean;
}

const Separator = React.forwardRef<HTMLElement, SeparatorProps>(
  (
    { className, orientation = "horizontal", decorative = true, ...props },
    ref,
  ) => {
    const classes = cn(
      "shrink-0 border-0 bg-gray-900",
      orientation === "horizontal" ? "h-[2px] w-full" : "h-full w-[2px]",
      className,
    );

    // <hr> is always a horizontal separator, so a vertical one is a div
    return orientation === "horizontal" ? (
      <hr
        className={classes}
        ref={ref as React.Ref<HTMLHRElement>}
        role={decorative ? "none" : undefined}
        {...props}
      />
    ) : (
      <div
        aria-orientation={decorative ? undefined : "vertical"}
        className={classes}
        ref={ref as React.Ref<HTMLDivElement>}
        role={decorative ? "none" : "separator"}
        {...props}
      />
    );
  },
);
Separator.displayName = "Separator";

export { Separator, type SeparatorProps };
