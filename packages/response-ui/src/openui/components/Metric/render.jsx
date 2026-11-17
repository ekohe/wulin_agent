import {formatNumber, strings, useIsStreaming, useResultSource} from "../../kit.jsx";

export default function Metric({props}) {
  const source = useResultSource(props.source);
  const streaming = useIsStreaming();
  if (streaming) return <p role="status">{strings.loadingMetric}</p>;
  const {dataset} = source;
  return <dl className="wulin-agent-openui__metric"><dt>{strings.metricLabels[props.metric]}
    {props.metric === "group_count" ? "" : ` · ${dataset.measure.label}`}</dt>
    <dd>{formatNumber(dataset[props.metric], props.metric === "group_count" ? {precision: 0} : dataset.measure)}</dd></dl>;
}
