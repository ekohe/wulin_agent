import {useState} from "react";
import {isRecordOutcome} from "../recordOutcome";
import {useAuiState} from "@assistant-ui/react";
import {usePresentation} from "../openui/OpenUIContext";
import {isLastAssistantInTurn} from "../turnFeedback";
import {ExecutionStep} from "./ExecutionStep";
import {RichText} from "./RichText";
import {strings} from "../strings";
import {inspectPresentation} from "../openui/validation";

export function ConversationDetails() {
  const [notesOpen, setNotesOpen] = useState(false);
  const last = useAuiState((s) =>
    isLastAssistantInTurn(
      s.thread.messages,
      s.thread.messages.indexOf(s.message),
    ),
  );
  const {parts = [], tools = [], sources = [], selected, presentation} = usePresentation();
  if (!last || presentation?.phase === "composing") return null;
  const prose = sources.length
    ? parts.filter(
        (p) =>
          p.type === "text" && p.text.trim() && !p.text.startsWith("Error :"),
      )
    : [];
  const compositionNotes = selected ? inspectPresentation(selected.result).notes || [] : [];
  const records = sources.filter(isRecordOutcome);
  const fieldLabels = records.length === 1 ? ["ID", ...records[0].record.fields.map((field) => field.label)] : undefined;
  const notes = [...new Set([...prose.map((p) => p.text), ...compositionNotes])];
  return (
    <div className="wulin-agent-conversation-details">
      {tools.length > 0 && (
        <details className="wulin-agent-result-details">
          <summary>{strings.executionSummary(tools.length)}</summary>
          {tools.map((tool) => <ExecutionStep key={tool.toolCallId} tool={tool} />)}
        </details>
      )}
      {notes.length > 0 && (
        <details className="wulin-agent-result-details" onToggle={(event) => setNotesOpen(event.currentTarget.open)}>
          <summary>{strings.assistantNotes}</summary>
          {notesOpen && notes.map((note, i) => (
            <RichText key={i} text={note} fieldLabels={fieldLabels} className="wulin-agent-original-note" />
          ))}
        </details>
      )}
    </div>
  );
}
