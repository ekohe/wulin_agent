import {RichText} from "@wulin/response-ui/openui-kit";

export default function Callout({props}) {
  return <aside className="fixture-callout"><RichText text={props.text} /></aside>;
}
