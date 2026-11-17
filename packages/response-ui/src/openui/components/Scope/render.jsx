import {Uncovered, strings, useIsStreaming, useResultSource} from "../../kit.jsx";

export default function Scope({props}) {
  const source = useResultSource(props.source);
  const streaming = useIsStreaming();
  return <Uncovered source={props.source}><details className="wulin-agent-result-details">
    <summary>{strings.dataDetails}</summary><p>{streaming ? strings.loadingScope : source.dataset.scope.description}</p>
  </details></Uncovered>;
}
