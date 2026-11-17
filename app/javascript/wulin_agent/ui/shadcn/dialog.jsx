// Adapted from shadcn/ui (MIT). See ../NOTICE.md.
import {usePortalContainer} from "../theme";
"use client";
import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "../utils";
const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogPortal = DialogPrimitive.Portal;
const DialogClose = DialogPrimitive.Close;
const DialogOverlay = React.forwardRef(({ className, ...props }, ref) => <DialogPrimitive.Overlay
  ref={ref}
  className={cn(
    "wui:fixed wui:inset-0 wui:z-50 wui:bg-black/80",
    className
  )}
  {...props}
/>);
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;
const DialogContent = React.forwardRef(({ className, children, ...props }, ref) => <DialogPortal container={usePortalContainer()}>
    <DialogOverlay />
    <DialogPrimitive.Content
  ref={ref}
  className={cn(
    "wui:fixed wui:left-[50%] wui:top-[50%] wui:z-50 wui:grid wui:w-full wui:max-w-lg wui:translate-x-[-50%] wui:translate-y-[-50%] wui:gap-4 wui:border wui:bg-background wui:p-6 wui:shadow-lg wui:duration-200 wui:sm:rounded-lg",
    className
  )}
  {...props}
>
      {children}
      <DialogPrimitive.Close className="wui:absolute wui:right-4 wui:top-4 wui:rounded-sm wui:opacity-70 wui:ring-offset-background wui:transition-opacity wui:hover:opacity-100 wui:focus:outline-none wui:focus:ring-2 wui:focus:ring-ring wui:focus:ring-offset-2 wui:disabled:pointer-events-none wui:data-[state=open]:bg-accent wui:data-[state=open]:text-muted-foreground">
        <X className="wui:h-4 wui:w-4" />
        <span className="wui:sr-only">Close</span>
      </DialogPrimitive.Close>
    </DialogPrimitive.Content>
  </DialogPortal>);
DialogContent.displayName = DialogPrimitive.Content.displayName;
const DialogHeader = ({
  className,
  ...props
}) => <div
  className={cn(
    "wui:flex wui:flex-col wui:space-y-1.5 wui:text-center wui:sm:text-left",
    className
  )}
  {...props}
/>;
DialogHeader.displayName = "DialogHeader";
const DialogFooter = ({
  className,
  ...props
}) => <div
  className={cn(
    "wui:flex wui:flex-col-reverse wui:sm:flex-row wui:sm:justify-end wui:sm:space-x-2",
    className
  )}
  {...props}
/>;
DialogFooter.displayName = "DialogFooter";
const DialogTitle = React.forwardRef(({ className, ...props }, ref) => <DialogPrimitive.Title
  ref={ref}
  className={cn(
    "wui:text-lg wui:font-semibold wui:leading-none wui:tracking-tight",
    className
  )}
  {...props}
/>);
DialogTitle.displayName = DialogPrimitive.Title.displayName;
const DialogDescription = React.forwardRef(({ className, ...props }, ref) => <DialogPrimitive.Description
  ref={ref}
  className={cn("wui:text-sm wui:text-muted-foreground", className)}
  {...props}
/>);
DialogDescription.displayName = DialogPrimitive.Description.displayName;
export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger
};
