import {Panel} from "../../kit.jsx";

export default function Stack({props, renderNode}) {
  return <Panel renderNode={renderNode}>{props.children}</Panel>;
}
