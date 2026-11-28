import * as React from "react";
import { cn } from "../../utils";

interface ProgressProps extends Omit<
  React.ProgressHTMLAttributes<HTMLProgressElement>,
  "value"
> {
  /** Leave out for an indeterminate bar, which is drawn empty */
  value?: number | null;
  /** A finite number above 0; like the browser, anything else counts as 1 */
  max?: number;
}

const Progress = React.forwardRef<HTMLProgressElement, ProgressProps>(
  ({ className, value, max = 100, ...props }, ref) => {
    const validMax = Number.isFinite(max) && max > 0 ? max : 1;
    return (
      <progress
        className={cn(
          "block h-6 w-full appearance-none overflow-hidden rounded-md border-2 border-gray-900 bg-gray-200",
          // The bar is styled through each engine's own pseudo-elements.
          // Firefox draws an indeterminate bar full, so empty it to match.
          "[&::-moz-progress-bar]:bg-primary-500 [&::-webkit-progress-bar]:bg-gray-200 [&::-webkit-progress-value]:bg-primary-500 [&::-webkit-progress-value]:transition-all [&:indeterminate::-moz-progress-bar]:bg-transparent",
          // A dividing line where the fill ends, unless it is empty or full
          typeof value === "number" &&
            value > 0 &&
            value < validMax &&
            "[&::-moz-progress-bar]:border-r-2 [&::-moz-progress-bar]:border-gray-900 [&::-webkit-progress-value]:border-r-2 [&::-webkit-progress-value]:border-gray-900",
          className,
        )}
        max={validMax}
        ref={ref}
        value={value ?? undefined}
        {...props}
      />
    );
  },
);
Progress.displayName = "Progress";

export { Progress, type ProgressProps };
