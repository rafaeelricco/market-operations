/*
Hover and selection styles for table rows and list entries.
Mark custom rows with `data-glide-item` and the current row with `data-selected`.
*/

export { GlideList, glideRows };

import type { ReactNode } from "react";
import { cn } from "@ui/utils";

const glideRows = cn(
  "glide-rows",
  "[&_[data-glide-item]]:transition-colors",
  "[&_[data-glide-item]]:not-disabled:not-data-selected:hover:bg-hover",
  "[&_[data-glide-item]]:data-selected:bg-lime-soft",
);

function GlideList({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={cn(glideRows, className)}>{children}</div>;
}
