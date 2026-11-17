// Adapted from shadcn/ui (MIT). See ../NOTICE.md.
"use client";
import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { cn } from "../utils";
const Tabs = TabsPrimitive.Root;
const TabsList = React.forwardRef(({ className, ...props }, ref) => <TabsPrimitive.List
  ref={ref}
  className={cn(
    "wui:inline-flex wui:h-9 wui:items-center wui:justify-center wui:rounded-lg wui:bg-muted wui:p-1 wui:text-muted-foreground",
    className
  )}
  {...props}
/>);
TabsList.displayName = TabsPrimitive.List.displayName;
const TabsTrigger = React.forwardRef(({ className, ...props }, ref) => <TabsPrimitive.Trigger
  ref={ref}
  className={cn(
    "wui:inline-flex wui:items-center wui:justify-center wui:whitespace-nowrap wui:rounded-md wui:px-3 wui:py-1 wui:text-sm wui:font-medium wui:ring-offset-background wui:transition-all wui:focus-visible:outline-none wui:focus-visible:ring-2 wui:focus-visible:ring-ring wui:focus-visible:ring-offset-2 wui:disabled:pointer-events-none wui:disabled:opacity-50 wui:data-[state=active]:bg-background wui:data-[state=active]:text-foreground wui:data-[state=active]:shadow",
    className
  )}
  {...props}
/>);
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;
const TabsContent = React.forwardRef(({ className, ...props }, ref) => <TabsPrimitive.Content
  ref={ref}
  className={cn(
    "wui:mt-2 wui:ring-offset-background wui:focus-visible:outline-none wui:focus-visible:ring-2 wui:focus-visible:ring-ring wui:focus-visible:ring-offset-2",
    className
  )}
  {...props}
/>);
TabsContent.displayName = TabsPrimitive.Content.displayName;
export {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger
};
