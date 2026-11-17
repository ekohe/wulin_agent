// Adapted from shadcn/ui (MIT). See ../NOTICE.md.
import {usePortalContainer} from "../theme";
"use client";
import * as React from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "../utils";
const Select = SelectPrimitive.Root;
const SelectGroup = SelectPrimitive.Group;
const SelectValue = SelectPrimitive.Value;
const SelectTrigger = React.forwardRef(({ className, children, ...props }, ref) => <SelectPrimitive.Trigger
  ref={ref}
  className={cn(
    "wui:flex wui:min-h-[var(--wulin-agent-control-height)] wui:h-auto wui:w-full wui:items-center wui:justify-between wui:whitespace-nowrap wui:rounded-md wui:border wui:border-input wui:bg-transparent wui:px-3 wui:py-2 wui:text-sm wui:shadow-sm wui:ring-offset-background wui:data-[placeholder]:text-muted-foreground wui:focus:outline-none wui:focus:ring-1 wui:focus:ring-ring wui:disabled:cursor-not-allowed wui:disabled:opacity-50 wui:[&>span]:line-clamp-1",
    className
  )}
  {...props}
>
    {children}
    <SelectPrimitive.Icon asChild>
      <ChevronDown className="wui:h-4 wui:w-4 wui:opacity-50" />
    </SelectPrimitive.Icon>
  </SelectPrimitive.Trigger>);
SelectTrigger.displayName = SelectPrimitive.Trigger.displayName;
const SelectScrollUpButton = React.forwardRef(({ className, ...props }, ref) => <SelectPrimitive.ScrollUpButton
  ref={ref}
  className={cn(
    "wui:flex wui:cursor-default wui:items-center wui:justify-center wui:py-1",
    className
  )}
  {...props}
>
    <ChevronUp className="wui:h-4 wui:w-4" />
  </SelectPrimitive.ScrollUpButton>);
SelectScrollUpButton.displayName = SelectPrimitive.ScrollUpButton.displayName;
const SelectScrollDownButton = React.forwardRef(({ className, ...props }, ref) => <SelectPrimitive.ScrollDownButton
  ref={ref}
  className={cn(
    "wui:flex wui:cursor-default wui:items-center wui:justify-center wui:py-1",
    className
  )}
  {...props}
>
    <ChevronDown className="wui:h-4 wui:w-4" />
  </SelectPrimitive.ScrollDownButton>);
SelectScrollDownButton.displayName = SelectPrimitive.ScrollDownButton.displayName;
const SelectContent = React.forwardRef(({ className, children, position = "popper", ...props }, ref) => <SelectPrimitive.Portal container={usePortalContainer()}>
    <SelectPrimitive.Content
  ref={ref}
  className={cn(
    "wui:relative wui:z-50 wui:max-h-[var(--radix-select-content-available-height)] wui:min-w-[8rem] wui:overflow-y-auto wui:overflow-x-hidden wui:rounded-md wui:border wui:bg-popover wui:text-popover-foreground wui:shadow-md wui:origin-[var(--radix-select-content-transform-origin)]",
    position === "popper" && "wui:data-[side=bottom]:translate-y-1 wui:data-[side=left]:-translate-x-1 wui:data-[side=right]:translate-x-1 wui:data-[side=top]:-translate-y-1",
    className
  )}
  position={position}
  {...props}
>
      <SelectScrollUpButton />
      <SelectPrimitive.Viewport
  className={cn(
    "wui:p-1",
    position === "popper" && "wui:h-[var(--radix-select-trigger-height)] wui:w-full wui:min-w-[var(--radix-select-trigger-width)]"
  )}
>
        {children}
      </SelectPrimitive.Viewport>
      <SelectScrollDownButton />
    </SelectPrimitive.Content>
  </SelectPrimitive.Portal>);
SelectContent.displayName = SelectPrimitive.Content.displayName;
const SelectLabel = React.forwardRef(({ className, ...props }, ref) => <SelectPrimitive.Label
  ref={ref}
  className={cn("wui:px-2 wui:py-1.5 wui:text-sm wui:font-semibold", className)}
  {...props}
/>);
SelectLabel.displayName = SelectPrimitive.Label.displayName;
const SelectItem = React.forwardRef(({ className, children, ...props }, ref) => <SelectPrimitive.Item
  ref={ref}
  className={cn(
    "wui:relative wui:flex wui:w-full wui:cursor-default wui:select-none wui:items-center wui:rounded-sm wui:py-1.5 wui:pl-2 wui:pr-8 wui:text-sm wui:outline-none wui:focus:bg-accent wui:focus:text-accent-foreground wui:data-[disabled]:pointer-events-none wui:data-[disabled]:opacity-50",
    className
  )}
  {...props}
>
    <span className="wui:absolute wui:right-2 wui:flex wui:h-3.5 wui:w-3.5 wui:items-center wui:justify-center">
      <SelectPrimitive.ItemIndicator>
        <Check className="wui:h-4 wui:w-4" />
      </SelectPrimitive.ItemIndicator>
    </span>
    <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
  </SelectPrimitive.Item>);
SelectItem.displayName = SelectPrimitive.Item.displayName;
const SelectSeparator = React.forwardRef(({ className, ...props }, ref) => <SelectPrimitive.Separator
  ref={ref}
  className={cn("wui:-mx-1 wui:my-1 wui:h-px wui:bg-muted", className)}
  {...props}
/>);
SelectSeparator.displayName = SelectPrimitive.Separator.displayName;
export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue
};
