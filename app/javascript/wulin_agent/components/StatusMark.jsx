import {ActivityStatus} from "../ui/activity";
import {strings} from "../strings";

// `phase` is the lifecycle the status glyph draws.
export const STATUS_MARKS = {
  running: {phase: "running", label: strings.status.running},
  awaiting_approval: {phase: "pending", label: strings.awaitingApproval},
  complete: {phase: "done", label: strings.status.complete},
  rejected: {phase: "cancelled", label: strings.status.rejected},
  expired: {phase: "cancelled", label: strings.status.expired},
  failed: {phase: "failed", label: strings.status.failed},
};

export function StatusMark({status}) {
  const mark = Object.hasOwn(STATUS_MARKS, status) ? STATUS_MARKS[status] : null;
  return mark && <ActivityStatus status={status} {...mark} />;
}
