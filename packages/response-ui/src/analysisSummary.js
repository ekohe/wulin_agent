import {isAnalysisResult} from "./analysisResult.js";
import {formatNumber, formatShare} from "./presentationFormat.js";
import {strings} from "./strings.js";

// Derived facts are calculated from the canonical snapshot, never model prose.
export function analysisFacts(result) {
  if (!isAnalysisResult(result)) return [];
  const {dataset: d, presentation: p} = result;
  if (!d.rows.length) return [];
  const facts = [];
  const measure = d.measure;
  const amount = (n) =>
    `${formatNumber(n, measure)}${measure.unit && !measure.currency ? ` ${measure.unit}` : ""}`;
  const lowest = p.order === "lowest";
  const extreme = lowest ? Math.min : Math.max;
  if (
    p.task === "ranking" &&
    d.rows.length &&
    d.rows[0].value === extreme(...d.rows.map((r) => r.value))
  ) {
    const leaders = d.rows.filter((r) => r.value === d.rows[0].value);
    facts.push({kind: "leader", text:
      (lowest ? strings.analysisLowest : strings.analysisLeader)(
        leaders.map((r) => r.label).join(", "),
        amount(d.rows[0].value),
        leaders.length > 1,
      )});
  }
  if (
    d.scope.coverage === "complete" &&
    measure.additive === true &&
    Number.isFinite(d.total)
  ) {
    if (d.selection.limited && Number.isFinite(d.selected_total)) {
      const share =
        measure.partitioned === true &&
        d.total > 0 &&
        d.rows.every((r) => r.value >= 0) &&
        d.selected_total >= 0 &&
        d.selected_total <= d.total
          ? formatShare(d.selected_total / d.total, measure.locale)
          : null;
      facts.push({kind: "selection", count: d.selection.returned, share,
        amount: amount(d.selected_total), text: strings.analysisSelected(
          d.selection.returned,
          amount(d.selected_total),
          share,
          p.task === "ranking",
          lowest,
        )});
    } else if (p.task !== "ranking" || !facts.length)
      facts.push({kind: "total", text: strings.analysisTotal(amount(d.total))});
  }
  return facts;
}

export const analysisSummary = (result) => analysisFacts(result).map((fact) => fact.text);
