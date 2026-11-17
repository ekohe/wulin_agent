import {ActivityStatus} from "../ui/activity";
import {strings} from "../strings";

// `phase` is the lifecycle the status glyph draws.
export const TOOL_STATUSES = {
  running: {phase: "running", label: strings.status.running},
  awaiting_approval: {phase: "pending", label: strings.awaitingApproval},
  complete: {phase: "done", label: strings.status.complete},
  rejected: {phase: "cancelled", label: strings.status.rejected},
  expired: {phase: "cancelled", label: strings.status.expired},
  failed: {phase: "failed", label: strings.status.failed},
};

export function ToolStatus({status}) {
  const mark = Object.hasOwn(TOOL_STATUSES, status) ? TOOL_STATUSES[status] : null;
  return mark && <ActivityStatus status={status} {...mark} />;
}
