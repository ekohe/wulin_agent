import {DataScope} from "./DataScope.jsx";
import { isGridResult, gridRows } from "../gridResult.js";
import {strings} from "../strings.js";

function formatCell(value) {
  if (value == null || value === "") return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export function GridResultTable({ result,formatValue,showSummary = true }) {
  if (!isGridResult(result)) return null;

  const { columns, total, offset = 0, rows } = result;
  const data = gridRows(result);
  const from = rows.length ? offset + 1 : 0;
  const to = offset + rows.length;

  return (
    <div className="wulin-agent-grid-result">
      {showSummary && <p className="wulin-agent-grid-result__meta">
        {strings.gridSummary(total)}
        {rows.length > 0 && ` · ${strings.gridWindow(from, to)}`}
      </p>}
      <DataScope scope={result.scope} />
      {rows.length === 0 ? (
        <p className="wulin-agent-grid-result__empty">{strings.gridEmpty}</p>
      ) : (
        <div className="wulin-agent-grid-result__scroll">
          <table className="wulin-agent-grid-result__table">
            <thead>
              <tr>
                {columns.map((col) => (
                  <th key={col.name} scope="col">{col.label || col.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, colIndex) => (
                    <td key={colIndex}>{columns[colIndex].name==="value" && formatValue ? formatValue(cell) : formatCell(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
