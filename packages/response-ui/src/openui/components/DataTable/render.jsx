import {AnalysisDataTable, Uncovered, strings, useIsStreaming, useResultSource} from "../../kit.jsx";

export default function DataTable({props}) {
  const source = useResultSource(props.source);
  const streaming = useIsStreaming();
  return <Uncovered source={props.source}>
    {streaming ? <p role="status">{strings.loadingDetails}</p> : <AnalysisDataTable result={source} showScope />}
  </Uncovered>;
}
