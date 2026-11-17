import {useState} from "react";
import {Button, Dialog, DialogTrigger, DialogContent, DialogTitle, DialogDescription} from "../primitives";
import {WorkingIndicator} from "../activity";
import {Suggestion} from "../suggestion";
import {ToolStatus, TOOL_STATUSES} from "../../components/ToolStatus";
import {strings} from "../../strings";
import {ResponseTabs} from "../../components/ResponseTabs";
import {AnalysisResult} from "../../components/AnalysisResult";
import {DraftPanel} from "../../components/DraftPanel";
import {CopyButton} from "../../components/CopyButton";
import {ApprovalCard} from "../../components/ApprovalCard";
import {RecordResult, MetricResult} from "../../components/RecordResult";
import {OperationReceipt} from "../../components/OperationReceipt";
import {createPreviewDraft, previewAnalysis, previewDraftAction, previewRecord, previewApproval} from "./previewData";

function ApprovalExample() {
  const [decision, setDecision] = useState(null);
  return decision ? <div><p role="status">{decision.approved ? "Preview confirmed. No record was created." : "Preview declined."}</p><Button onClick={() => setDecision(null)}>Reset example</Button></div> :
    <ApprovalCard toolName="create_record" args={previewApproval.args} approval={{form: previewApproval.form}} respondToApproval={setDecision} />;
}

export function PreviewApp() {
  const [chart, setChart] = useState("donut");
  const [draft, setDraft] = useState(createPreviewDraft);
  const [values, setValues] = useState(draft.values);
  const [editing, setEditing] = useState(true);
  const reset = () => {const next = createPreviewDraft(); setDraft(next); setValues(next.values); setEditing(true);};
  const action = (name) => {
    if (!name) return reset();
    const next = previewDraftAction(draft, values, name);
    setDraft(next); setValues(next.values); setEditing(name !== "validate");
  };
  const analysis = {...previewAnalysis, presentation: chart === "donut" ? previewAnalysis.presentation : {type: "bar", task: "ranking"}};
  return <main className="wulin-agent-ui-preview">
    <header>
      <p className="wulin-agent-result-eyebrow">Conversation UI · component preview</p>
      <h1>Conversation UI standards</h1>
      <p>Charts, editable forms, change previews and compact status. The data is illustrative. Actions are simulated; no records are changed.</p>
      <div className="wulin-agent-ui-preview__toolbar">
        <Button onClick={() => setChart(chart === "donut" ? "bar" : "donut")}>Show {chart === "donut" ? "ranking" : "composition"}</Button>
        <Button onClick={reset}>Reset form</Button>
        <Dialog><DialogTrigger asChild><Button>About this preview</Button></DialogTrigger>
          <DialogContent><DialogTitle>Presentation, with clear boundaries</DialogTitle><DialogDescription>Inter typography and shadcn/ui primitives sit below the OpenUI renderer. The host still owns data, validation, permissions and submissions. This page uses illustrative data and local state only.</DialogDescription></DialogContent>
        </Dialog>
      </div>
    </header>
    <div className="wulin-agent-ui-preview__panes">
      <div className="wulin-agent-ui-preview__pane">
        <ResponseTabs label="Example views" items={[
          {label: "Chart", content: <AnalysisResult result={analysis} />},
          {label: "Create record", content: <ApprovalExample />},
          {label: "Saved record", content: <RecordResult result={previewRecord} />},
          {label: "Count", content: <MetricResult result={{display: "metric", version: 1, title: "Matching records", value: 0}} />},
          {label: "Activity", content: <><WorkingIndicator label={strings.working} />{Object.keys(TOOL_STATUSES).map((status) => <p key={status}><ToolStatus status={status} /></p>)}<Suggestion label="Show the details" onSelect={() => {}} /></>},
          {label: "Dynamic form", content: <DraftPanel draft={draft} values={values} loaded busy={false} editing={editing} onEdit={() => setEditing(true)} onChange={(next) => {setValues(next); setEditing(true);}} onAction={action} />},
        ]} />
        <CopyButton text="Illustrative result" label="Copy result" />
        <OperationReceipt result={{success: true, receipt: {version: 1, operation: "update", resource: "Example account", id: "preview"}}} />
      </div>
    </div>
  </main>;
}
