import {ResponseTabs, tabItems} from "../../kit.jsx";

export default function Tabs({props, renderNode}) {
  return <ResponseTabs items={tabItems(props, renderNode)} />;
}
