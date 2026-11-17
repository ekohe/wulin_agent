import {SupportingText} from "./SupportingText.jsx";
import {DataScope} from "./DataScope.jsx";
import {receiptText} from "../operationReceipt.js";
import {formatNumber, formatScalar} from "../presentationFormat.js";
import {recordFields} from "../recordOutcome.js";
import {strings} from "../strings.js";

const value = (v) => v != null && typeof v === "object" ? JSON.stringify(v) : formatScalar(v);
export function RecordResult({result}) {
  const requested = recordFields(result);
  const primary = requested.filter((f) => !(f.name === "id" && result.receipt.id != null));
  const other = result.record.fields.filter((f) => !primary.includes(f) && !(f.name === "id" && result.receipt.id != null));
  const saved = result.record.state === "saved";
  const emptyCreateFields = saved && result.receipt.operation === "create";
  const label = saved ? strings.recordSaved : strings.recordSubmitted;
  const table = (items, includeId = false) => {
    const fields = includeId && result.receipt.id != null && !items.some((f) => f.name === "id")
      ? [{name: "id", label: "ID", value: result.receipt.id}, ...items] : items;
    if (!fields.length) return null;
    return <div className="wulin-agent-grid-result__scroll" role="region" aria-label={label} tabIndex={0}>
      <table className="wulin-agent-grid-result__table">
        <thead><tr>{fields.map((f) => <th key={f.name} scope="col">{f.label}</th>)}</tr></thead>
        <tbody><tr>{fields.map((f) => <td key={f.name}>{value(f.value)}</td>)}</tr></tbody>
      </table>
    </div>;
  };
  return <section className="wulin-agent-record-result" aria-label={receiptText(result)}>
    <p className="wulin-agent-record-result__status" role="status"><span aria-hidden="true">✓ </span>{strings.operationLabels[result.receipt.operation]} · {result.receipt.resource}</p>
    {table(primary, true)}
    {!saved && <SupportingText>{strings.recordSubmitted} · {result.record.state === "submitted" ? strings.recordHistoryUnavailable : strings.recordSnapshotUnavailable}</SupportingText>}
    {other.length > 0 && (emptyCreateFields
      ? <SupportingText>{strings.recordEmptyFields}: {other.map((field) => field.label).join(", ")}.</SupportingText>
      : <details className="wulin-agent-result-details"><summary>{strings.recordOtherFields}</summary>{table(other)}</details>)}
  </section>;
}
export function MetricResult({result}) {
  return <div className="wulin-agent-count-result" aria-label={result.title}>
    <p>{result.title}</p><strong>{formatNumber(result.value, {precision: 0})}</strong>
    <DataScope scope={result.scope} />
  </div>;
}
