import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Teach tailwind-merge the DS font sizes (styles/theme.css) so `text-body` and `text-danger`
// are not treated as conflicting colours.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: [
        "display", "heading", "h2", "section", "group", "row", "body", "label", "caption", "meta",
        "amount-hero", "amount", "delta", "qty",
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
