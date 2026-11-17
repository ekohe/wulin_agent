import {replace} from "../../replace.mjs";

// The host control height, growing with its content.
export default (code) => replace(code, "wui:h-9", "wui:min-h-[var(--wulin-agent-control-height)] wui:h-auto");
