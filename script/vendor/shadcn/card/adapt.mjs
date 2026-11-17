import {replaceFirst} from "../../replace.mjs";

// Polymorphic Card: callers choose the element through `as`.
export default function adapt(code) {
  code = replaceFirst(code, "({ className, ...props }, ref)", '({ className, as: Component = "div", ...props }, ref)');
  return replaceFirst(code, "<div", "<Component");
}
