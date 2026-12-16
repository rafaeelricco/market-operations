/*
The shared class name merger gives later Tailwind utilities precedence over conflicting defaults.
*/

export { cn };

import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
