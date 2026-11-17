import {AnalysisResult, useResultSource} from "../../kit.jsx";

export default function Analysis({props}) {
  return <AnalysisResult result={useResultSource(props.source)} showSummary />;
}
