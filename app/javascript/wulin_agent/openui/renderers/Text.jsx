import {useContext} from "react";
import {RichText} from "../../components/RichText";
import {strings} from "../../strings";
import {usePresentation, ResultSourcesContext} from "../OpenUIContext";

// Beside trusted results, model prose folds away as an assistant note.
export default function Text({props}) {
  const bound = Object.keys(useContext(ResultSourcesContext)).length > 0;
  const {selected} = usePresentation();
  if (!bound) return <p>{props.text}</p>;
  if (selected) return null;
  return <details className="wulin-agent-original-note">
    <summary>{strings.assistantNotes}</summary>
    <RichText text={props.text} className="wulin-agent-original-note" />
  </details>;
}
