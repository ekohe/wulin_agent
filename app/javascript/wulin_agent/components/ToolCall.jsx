import {ApprovalCard} from "./ApprovalCard";
import {viewsFor} from "./resultViews";
import {usePresentation} from "../openui/OpenUIContext";
import {OpenUIResult} from "../openui/OpenUIResult";
import {strings} from "../strings";
import {toolError} from "../toolOutcome";
import {inspectPresentation} from "../openui/validation";

export function ToolCall({
  toolCallId,
  toolName,
  args,
  result: rawResult,
  approval,
  respondToApproval,
}) {
  const {owner, fail, plan, presentation, sources = []} = usePresentation();
  const entry = plan?.entry(toolCallId, rawResult);
  const result = entry?.result || rawResult;
  const isPending =
    approval?.approved === undefined && approval?.resolution === undefined;
  const showOpenUI = result?.display === "openui";
  const composed = Boolean(
    owner?.result.sources &&
      Object.hasOwn(owner.result.sources, result?.ui_ref || entry?.id || toolCallId),
  );
  const error = toolError(result);

  if (approval && isPending) {
    return (
      <ApprovalCard
        toolName={toolName}
        args={args}
        approval={approval}
        respondToApproval={respondToApproval}
      />
    );
  }

  if (presentation && !presentation.showUncomposed) return null;

  if (entry?.role === "diagnostic" && !(showOpenUI && (result.streaming || !sources.length))) return null;

  return (
    <div className="wulin-agent-tool">
      {error && toolName !== "present_openui" && (
        <p className="wulin-agent-error" role="alert">
          {error}
        </p>
      )}
      {["rejected", "expired"].includes(result?.status) && (
        <p role="status">
          {result.reason || result.message || strings.status[result.status]}
        </p>
      )}
      {showOpenUI && (owner?.result === result ||
        (!result.streaming && !sources.length && !inspectPresentation(result).valid)) && (
          <OpenUIResult responseId={toolCallId} result={result} onFailure={fail} />
        )}
      {viewsFor(result, {composed}).map(({View}, index) => <View key={index} result={result} />)}
    </div>
  );
}
