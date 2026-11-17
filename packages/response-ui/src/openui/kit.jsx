// Everything a component's render.jsx may use. It imports from here, not from the
// architecture files, so the library can change underneath them.
import {useContext} from "react";
import {PanelSourcesContext} from "./internal/context.js";

export {useIsStreaming} from "@openuidev/react-lang";
export {useResultSource} from "./internal/context.js";
export {Panel, tabItems} from "./internal/panel.jsx";
export {ResponseTabs} from "./internal/ResponseTabs.jsx";
export {AnalysisResult} from "../components/AnalysisResult.jsx";
export {AnalysisSummary} from "../components/AnalysisSummary.jsx";
export {AnalysisDataTable} from "../components/AnalysisDetails.jsx";
export {RichText} from "../components/RichText.jsx";
export {ResultNotes} from "../components/ResultNotes.jsx";
export {formatNumber} from "../presentationFormat.js";
export {strings} from "../strings.js";

// Renders nothing when a sibling component already shows this source.
export function Uncovered({source, children}) {
  return useContext(PanelSourcesContext).has(source) ? null : children;
}
