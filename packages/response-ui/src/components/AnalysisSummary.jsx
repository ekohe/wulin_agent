import {analysisFacts} from "../analysisSummary.js";
import {strings} from "../strings.js";

export function AnalysisSummary({result}) {
  const facts = analysisFacts(result).filter((fact) => !(result.presentation.composition && fact.kind === "total"));
  if (!facts.length) return null;
  return <div className="wulin-agent-analysis-summary" aria-label={strings.analysisHighlights}>
    {facts.map((fact, i) => fact.kind === "selection" && fact.share
      ? <p key={i} className="wulin-agent-analysis-summary__share"><strong>{fact.share}</strong><span>{strings.analysisShareCaption(fact.count)}</span><small>{fact.amount}</small></p>
      : <p key={i}>{fact.text}</p>)}
  </div>;
}
