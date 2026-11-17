import {useMemo, useId, useEffect, useState} from "react";
import {useOverflow} from "../../../../packages/response-ui/src/useOverflow.js";
import {Button} from "../ui/primitives";
import {StatusMark} from "./StatusMark";
import {toolLabel, toolStatus} from "../toolOutcome";
import {strings} from "../strings";

export function diagnosticJSON(value) {
  // Display/export of a trace must not expose approval capabilities.
  return JSON.stringify(value ?? null, (key, item) => /token|authorization|password|secret/i.test(key) ? "[redacted]" : item, 2);
}
function RawDataBody({label, value}) {
  const text = useMemo(() => diagnosticJSON(value), [value]);
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const {ref, vertical, horizontal} = useOverflow(text, expanded);
  useEffect(() => setExpanded(false), [text]);
  const scrolling = vertical || horizontal;
  return <>
    {(scrolling || expanded) && <div className="wulin-agent-raw-data__toolbar">
      <span>{horizontal && !vertical ? strings.scrollHorizontalData : scrolling ? strings.scrollData : strings.fullData}</span>
      {(vertical || expanded) && <Button size="sm" variant="outline" aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(!expanded)}>{expanded ? strings.collapseData : strings.expandData}</Button>}
    </div>}
    <pre ref={ref} id={id} tabIndex={scrolling ? 0 : undefined} aria-label={label} className={expanded ? "is-expanded" : ""}><code>{text}</code></pre>
  </>;
}
function RawData({label, value}) {
  const [open, setOpen] = useState(false);
  return <details className="wulin-agent-raw-data" onToggle={(event) => setOpen(event.currentTarget.open)}><summary>{label} · JSON</summary>
    {open && <RawDataBody label={label} value={value} />}
  </details>;
}
function resultSummary(result) {
  if (result?.error) return String(result.error);
  if (result?.receipt) return `${result.receipt.resource} · ID ${result.receipt.id ?? "—"}`;
  if (result?.display === "edit_draft") return result.title;
  if (Number.isFinite(result?.total)) return strings.gridSummary(result.total);
  if (result?.dataset?.rows) return strings.gridSummary(result.dataset.rows.length);
  if (Array.isArray(result)) return strings.traceItems(result.length);
  return null;
}
export function ExecutionStep({tool}) {
  const summary = resultSummary(tool.result);
  return <details className="wulin-agent-execution-step">
    <summary><span title={tool.toolName}>{toolLabel(tool.toolName)}</span><StatusMark status={toolStatus(tool)} /></summary>
    {summary && <p className="wulin-agent-execution-step__summary">{summary}</p>}
    <RawData label={strings.parameters} value={tool.args || {}} />
    <RawData label={strings.toolResult} value={tool.result} />
  </details>;
}
