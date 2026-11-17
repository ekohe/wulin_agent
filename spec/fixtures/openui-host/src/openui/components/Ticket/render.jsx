import {useResultSource} from "@wulin/response-ui/openui-kit";

export default function Ticket({props}) {
  return <p className="fixture-ticket">{useResultSource(props.source).id}</p>;
}
