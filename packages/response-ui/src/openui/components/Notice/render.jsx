import {ResultNotes, RichText} from "../../kit.jsx";

export default function Notice({props}) {
  return <ResultNotes messages={[props.text]} role={props.level === "warning" ? "alert" : undefined}
    renderMessage={text => <RichText text={text} />} />;
}
