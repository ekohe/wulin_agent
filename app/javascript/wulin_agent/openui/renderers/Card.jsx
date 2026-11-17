import {Card as Surface} from "../../ui/primitives";

export default function Card({props, renderNode}) {
  return <Surface className="wulin-agent-openui__card">
    {props.title && <h3 className="wulin-agent-card-heading">{props.title}</h3>}{renderNode(props.children)}
  </Surface>;
}
