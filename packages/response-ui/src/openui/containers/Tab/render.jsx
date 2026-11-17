import {Panel} from "../../kit.jsx";

export default function Tab({props, renderNode}) {
  return <Panel renderNode={renderNode}>{props.children}</Panel>;
}
