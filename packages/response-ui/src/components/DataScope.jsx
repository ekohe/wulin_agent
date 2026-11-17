import {strings} from "../strings.js";
import {formatFilter} from "../presentationFormat.js";

export function DataScope({scope}) {
  if (!scope) return null;
  return <details className="wulin-agent-result-details"><summary>{strings.dataDetails}</summary>
    {scope.source && <p>{strings.analysisSource}: {scope.source}</p>}
    {scope.filters?.length ? <ul>{scope.filters.map((filter, i) => <li key={i}>{formatFilter(filter)}</li>)}</ul> : <p>{strings.scopeNoFilters}</p>}
  </details>;
}
