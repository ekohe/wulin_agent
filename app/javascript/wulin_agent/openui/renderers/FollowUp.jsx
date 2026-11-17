import {Suggestion} from "../../ui/suggestion";
import {usePresentation} from "../OpenUIContext";

export default function FollowUp({props}) {
  const {followUp} = usePresentation();
  return <Suggestion label={props.label} onSelect={() => followUp(props.prompt)} />;
}
