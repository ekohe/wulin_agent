import {useContext} from "react";
import {PanelSourcesContext, VocabularyContext} from "./context.js";
import {ownedSources, panelOrder} from "./layout.js";

// A panel orders its children by tier and hides sibling views of a source that
// an owning component already discloses.
export function Panel({children, renderNode}) {
  const vocabulary = useContext(VocabularyContext);
  return <PanelSourcesContext.Provider value={ownedSources(children, vocabulary)}>
    <div className="wulin-agent-openui__stack">{renderNode(panelOrder(children, vocabulary))}</div>
  </PanelSourcesContext.Provider>;
}

// Tabs' children as {label, content} items for a tab widget.
export const tabItems = (props, renderNode) =>
  (props.items || []).filter((item) => item?.props).map((item) => ({label: item.props.label, content: renderNode(item)}));
