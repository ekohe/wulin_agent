// Adapted from shadcn/ui (MIT). See ../NOTICE.md.
import { cva } from "class-variance-authority";
import { cn } from "../utils";
const badgeVariants = cva(
  "wui:inline-flex wui:items-center wui:rounded-md wui:border wui:px-2.5 wui:py-0.5 wui:text-xs wui:font-semibold wui:transition-colors wui:focus:outline-none wui:focus:ring-2 wui:focus:ring-ring wui:focus:ring-offset-2",
  {
    variants: {
      variant: {
        default: "wui:border-transparent wui:bg-primary wui:text-primary-foreground wui:shadow wui:hover:bg-primary-hover",
        secondary: "wui:border-transparent wui:bg-secondary wui:text-secondary-foreground wui:hover:bg-secondary/80",
        destructive: "wui:border-transparent wui:bg-destructive wui:text-destructive-foreground wui:shadow wui:hover:bg-destructive-hover",
        outline: "wui:text-foreground"
      }
    },
    defaultVariants: {
      variant: "default"
    }
  }
);
function Badge({ className, variant, ...props }) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}
export {
  Badge,
  badgeVariants
};
