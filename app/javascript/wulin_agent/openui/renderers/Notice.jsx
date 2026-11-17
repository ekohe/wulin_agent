import {ResultNotes} from "../../../../../packages/response-ui/src/components/ResultNotes.jsx";
import {RichText} from "../../components/RichText";
import {strings} from "../../strings";
import {usePresentation} from "../OpenUIContext";

export default function Notice({props}) {
  const {selected} = usePresentation();
  if (props.level !== "info") return <ResultNotes messages={[props.text]} role="alert" renderMessage={text => <RichText text={text} />} />;
  if (selected) return null;
  return <details className="wulin-agent-result-details wulin-agent-composition-note">
    <summary>{strings.assistantNotes}</summary>
    <RichText text={props.text} className="wulin-agent-original-note" />
  </details>;
}
