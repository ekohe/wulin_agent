import {replace} from "../../replace.mjs";

// Overlays mount inside the chat root; the trigger takes the host control height.
export default function adapt(code) {
  code = replace(code, "wui:h-9", "wui:min-h-[var(--wulin-agent-control-height)] wui:h-auto");
  return 'import {usePortalContainer} from "../../theme";\n' +
    replace(code, /<SelectPrimitive.Portal>/g, "<SelectPrimitive.Portal container={usePortalContainer()}>");
}
