// Adapted from shadcn/ui (MIT). See ../NOTICE.md.
import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import { cn } from "../utils";
const buttonVariants = cva(
  "wui:inline-flex wui:items-center wui:justify-center wui:gap-[var(--wulin-agent-icon-label-gap)] wui:whitespace-nowrap wui:rounded-md wui:text-sm wui:font-medium wui:transition-colors wui:focus-visible:outline-none wui:focus-visible:ring-1 wui:focus-visible:ring-ring wui:disabled:pointer-events-none wui:disabled:opacity-50 wui:[&_svg]:pointer-events-none wui:[&_svg]:size-[var(--wulin-agent-action-icon-size)] wui:[&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "wui:bg-primary wui:text-primary-foreground wui:shadow wui:hover:bg-primary-hover",
        destructive: "wui:bg-destructive wui:text-destructive-foreground wui:shadow-sm wui:hover:bg-destructive-hover",
        outline: "wui:border wui:border-input wui:bg-background wui:shadow-sm wui:hover:bg-accent wui:hover:text-accent-foreground",
        secondary: "wui:bg-secondary wui:text-secondary-foreground wui:shadow-sm wui:hover:bg-secondary/80",
        ghost: "wui:hover:bg-accent wui:hover:text-accent-foreground",
        link: "wui:text-primary wui:underline-offset-4 wui:hover:underline"
      },
      size: {
        md: "wui:min-h-[var(--wulin-agent-control-height)] wui:h-auto wui:px-3 wui:py-2",
        sm: "wui:min-h-[var(--wulin-agent-action-height)] wui:h-auto wui:px-2 wui:py-1 wui:text-[length:var(--wulin-agent-type-small)]",
        lg: "wui:h-10 wui:rounded-md wui:px-8",
        icon: "wui:h-9 wui:w-9"
      }
    },
    defaultVariants: {
      variant: "default",
      size: "md"
    }
  }
);
const Button = React.forwardRef(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp
      className={cn(buttonVariants({ variant, size, className }))}
      ref={ref}
      {...props}
    />;
  }
);
Button.displayName = "Button";
export {
  Button,
  buttonVariants
};
