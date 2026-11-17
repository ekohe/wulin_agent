import {EditDraft} from "../../components/EditDraft";
import {useResultSource} from "../OpenUIContext";

export default function DraftEditor({props}) {
  return <EditDraft result={useResultSource(props.source)} />;
}
