import * as React from "react";
import { cn } from "../../utils";

interface CollapsibleProps extends React.DetailsHTMLAttributes<HTMLDetailsElement> {
  onOpenChange?: (open: boolean) => void;
}

/**
 * A native <details> element, so it opens and closes without JavaScript and
 * works in server components. Style the open state with `group-open:` on a
 * `group` Collapsible, or `open:` on the Collapsible itself.
 */
const Collapsible = React.forwardRef<HTMLDetailsElement, CollapsibleProps>(
  ({ onOpenChange, onToggle, ...props }, ref) => (
    <details
      // Only with a listener, as server components can't pass event handlers
      onToggle={
        onOpenChange || onToggle
          ? (event) => {
              onToggle?.(event);
              onOpenChange?.(event.currentTarget.open);
            }
          : undefined
      }
      ref={ref}
      {...props}
    />
  ),
);
Collapsible.displayName = "Collapsible";

/** A native <summary>, so it must be the Collapsible's first child */
const CollapsibleTrigger = React.forwardRef<
  HTMLElement,
  React.HTMLAttributes<HTMLElement>
>(({ className, ...props }, ref) => (
  <summary
    className={cn(
      "cursor-pointer list-none [&::-webkit-details-marker]:hidden",
      className,
    )}
    ref={ref}
    {...props}
  />
));
CollapsibleTrigger.displayName = "CollapsibleTrigger";

const CollapsibleContent = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>((props, ref) => <div ref={ref} {...props} />);
CollapsibleContent.displayName = "CollapsibleContent";

export {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  type CollapsibleProps,
};
