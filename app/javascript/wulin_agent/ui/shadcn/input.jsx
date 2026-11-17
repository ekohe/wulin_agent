// Adapted from shadcn/ui (MIT). See ../NOTICE.md.
import * as React from "react";
import { cn } from "../utils";
const Input = React.forwardRef(
  ({ className, type, ...props }, ref) => {
    return <input
      type={type}
      className={cn(
        "wui:flex wui:min-h-[var(--wulin-agent-control-height)] wui:h-auto wui:w-full wui:rounded-md wui:border wui:border-input wui:bg-transparent wui:px-3 wui:py-1 wui:text-base wui:shadow-sm wui:transition-colors wui:file:border-0 wui:file:bg-transparent wui:file:text-sm wui:file:font-medium wui:file:text-foreground wui:placeholder:text-muted-foreground wui:focus-visible:outline-none wui:focus-visible:ring-1 wui:focus-visible:ring-ring wui:disabled:cursor-not-allowed wui:disabled:opacity-50 wui:md:text-sm",
        className
      )}
      ref={ref}
      {...props}
    />;
  }
);
Input.displayName = "Input";
export {
  Input
};
