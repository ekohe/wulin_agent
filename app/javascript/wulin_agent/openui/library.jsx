import {Card} from "../ui/primitives";
import {useContext} from "react";
import {createResponseLibrary, tabItems} from "../../../../packages/response-ui/src/openui/index.js";
import {RichText} from "../components/RichText";
import {ResultNotes} from "../../../../packages/response-ui/src/components/ResultNotes.jsx";
import {EditDraft} from "../components/EditDraft";
import {ResponseTabs} from "../components/ResponseTabs";
import {strings} from "../strings";
import {usePresentation, useResultSource, ResultSourcesContext} from "./OpenUIContext";

function AssistantNote({text}) {
  const {selected} = usePresentation();
  if (selected) return null;
  return <details className="wulin-agent-result-details wulin-agent-composition-note"><summary>{strings.assistantNotes}</summary><RichText text={text} className="wulin-agent-original-note" /></details>;
}
function FollowUp({props}) {
  const {followUp} = usePresentation();
  return (
    <button
      type="button"
      className="wulin-agent-openui__follow-up"
      onClick={() => followUp(props.prompt)}
    >
      {props.label}
    </button>
  );
}


function SourceText({props}) {
  const bound = Object.keys(useContext(ResultSourcesContext)).length > 0;
  const {selected} = usePresentation();
  if (!bound) return <p>{props.text}</p>;
  if (selected) return null;
  return <details className="wulin-agent-original-note">
    <summary>{strings.assistantNotes}</summary>
    <RichText text={props.text} className="wulin-agent-original-note" />
  </details>;
}
const renderers = {
  Tabs: ({props, renderNode}) => <ResponseTabs items={tabItems(props, renderNode)} />,
  Card: ({props, renderNode}) => <Card className="wulin-agent-openui__card">
    {props.title && <h3 className="wulin-agent-card-heading">{props.title}</h3>}{renderNode(props.children)}</Card>,
  Text: SourceText,
  Notice: ({props}) => props.level === "info" ? <AssistantNote text={props.text} /> :
    <ResultNotes messages={[props.text]} role="alert" renderMessage={text => <RichText text={text} />} />,
  DraftEditor: ({props}) => <EditDraft result={useResultSource(props.source)} />,
  FollowUp,
};
export const uiLibrary = createResponseLibrary(renderers);
