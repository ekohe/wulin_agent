import {tabItems} from "../../../../../packages/response-ui/src/openui/index.js";
import {ResponseTabs} from "../../components/ResponseTabs";

export default function Tabs({props, renderNode}) {
  return <ResponseTabs items={tabItems(props, renderNode)} />;
}
