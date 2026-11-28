import * as React from "react";
import { cn } from "../../utils";

interface CollapsibleProps extends Omit<
  React.DetailsHTMLAttributes<HTMLDetailsElement>,
  "open"
> {
  /** Whether it starts open. After that the browser owns the open state. */
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/**
 * A native <details> element, so it opens and closes without JavaScript and
 * works in server components. Style the open state with `group-open:` on a
 * `group` Collapsible, or `open:` on the Collapsible itself.
 *
 * It can't be controlled: the browser toggles <details> itself, so an `open`
 * prop would fall out of sync. Use `onOpenChange` to follow the state.
 */
const Collapsible = React.forwardRef<HTMLDetailsElement, CollapsibleProps>(
  ({ defaultOpen, onOpenChange, onToggle, ...props }, ref) => (
    <details
      open={defaultOpen}
      // Only with a listener, as server components can't pass event handlers
      onToggle={
        onOpenChange || onToggle
          ? (event) => {
              onToggle?.(event);
              // React passes a nested <details> toggling up here too
              if (event.target === event.currentTarget)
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
