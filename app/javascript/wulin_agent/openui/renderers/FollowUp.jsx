import {usePresentation} from "../OpenUIContext";

export default function FollowUp({props}) {
  const {followUp} = usePresentation();
  return <button type="button" className="wulin-agent-openui__follow-up" onClick={() => followUp(props.prompt)}>{props.label}</button>;
}
