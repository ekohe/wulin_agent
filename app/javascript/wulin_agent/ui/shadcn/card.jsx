// Adapted from shadcn/ui (MIT). See ../NOTICE.md.
import * as React from "react";
import { cn } from "../utils";
const Card = React.forwardRef(({ className, as: Component = "div", ...props }, ref) => <Component
  ref={ref}
  className={cn(
    "wui:rounded-xl wui:border wui:bg-card wui:text-card-foreground wui:shadow",
    className
  )}
  {...props}
/>);
Card.displayName = "Card";
const CardHeader = React.forwardRef(({ className, ...props }, ref) => <div
  ref={ref}
  className={cn("wui:flex wui:flex-col wui:space-y-1.5 wui:p-6", className)}
  {...props}
/>);
CardHeader.displayName = "CardHeader";
const CardTitle = React.forwardRef(({ className, ...props }, ref) => <div
  ref={ref}
  className={cn("wui:font-semibold wui:leading-none wui:tracking-tight", className)}
  {...props}
/>);
CardTitle.displayName = "CardTitle";
const CardDescription = React.forwardRef(({ className, ...props }, ref) => <div
  ref={ref}
  className={cn("wui:text-sm wui:text-muted-foreground", className)}
  {...props}
/>);
CardDescription.displayName = "CardDescription";
const CardContent = React.forwardRef(({ className, ...props }, ref) => <div ref={ref} className={cn("wui:p-6 wui:pt-0", className)} {...props} />);
CardContent.displayName = "CardContent";
const CardFooter = React.forwardRef(({ className, ...props }, ref) => <div
  ref={ref}
  className={cn("wui:flex wui:items-center wui:p-6 wui:pt-0", className)}
  {...props}
/>);
CardFooter.displayName = "CardFooter";
export {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle
};
