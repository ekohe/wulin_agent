import {AnalysisSummary, Uncovered, strings, useIsStreaming, useResultSource} from "../../kit.jsx";

export default function Summary({props}) {
  const source = useResultSource(props.source);
  const streaming = useIsStreaming();
  return <Uncovered source={props.source}>
    {streaming ? <p role="status">{strings.loadingAnalysis}</p> : <AnalysisSummary result={source} />}
  </Uncovered>;
}
