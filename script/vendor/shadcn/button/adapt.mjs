import {replaceFirst} from "../../replace.mjs";

// Host spacing, icon and control-height tokens.
export default function adapt(code) {
  code = replaceFirst(code, "wui:gap-2 ", "wui:gap-[var(--wulin-agent-icon-label-gap)] ");
  code = replaceFirst(code, "wui:[&_svg]:size-4", "wui:[&_svg]:size-[var(--wulin-agent-action-icon-size)]");
  code = replaceFirst(code, 'default: "wui:h-9 wui:px-4 wui:py-2"', 'md: "wui:min-h-[var(--wulin-agent-control-height)] wui:h-auto wui:px-3 wui:py-2"');
  code = replaceFirst(code, 'sm: "wui:h-8 wui:rounded-md wui:px-3 wui:text-xs"', 'sm: "wui:min-h-[var(--wulin-agent-action-height)] wui:h-auto wui:px-2 wui:py-1 wui:text-[length:var(--wulin-agent-type-small)]"');
  return replaceFirst(code, 'size: "default"', 'size: "md"');
}
