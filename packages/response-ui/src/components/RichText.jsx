import {SupportingText} from "./SupportingText.jsx";
import {strings} from "../strings.js";
import {useMemo} from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {useOverflow} from "../useOverflow.js";
import {recordTableLayout} from "../recordTableLayout.js";

import {valueReferenceMarkdown} from "../valueReferences.js";

function MarkdownTable({node, children, "data-record-heading": heading, ...props}) {
  const {ref, horizontal} = useOverflow(children, heading);
  return <><div ref={ref} className="wulin-agent-markdown-table" tabIndex={horizontal ? 0 : undefined} role={horizontal ? "region" : undefined} aria-label={horizontal ? heading || "Table data" : undefined}><table {...props}>
    {heading && <caption>{heading}</caption>}{children}
  </table></div>{horizontal && <SupportingText>{strings.tableHorizontalScroll}</SupportingText>}</>;
}
const components = {table: MarkdownTable};

// One safe Markdown/GFM renderer; raw HTML remains disabled. Optional metadata
// controls table layout and explicit value references; source text stays unchanged.
export function RichText({text, className = "", fieldLabels, valueReferences}) {
  const plugins = useMemo(() => [remarkGfm,
    ...(fieldLabels?.length ? [[recordTableLayout, {fieldLabels}]] : []),
    [valueReferenceMarkdown, {bindings: valueReferences}],
  ], [fieldLabels, valueReferences]);
  return <div className={`wulin-agent-markdown ${className}`}><Markdown remarkPlugins={plugins} components={components}>{text}</Markdown></div>;
}
