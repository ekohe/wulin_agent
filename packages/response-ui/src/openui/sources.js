import {isAnalysisResult} from "../analysisResult.js";
import {isEditDraft} from "../draft.js";

// A source kind is a host result the model may reference but never author.
// `needs` names what a composition must show for a given result.
export const sourceKinds = Object.freeze({
  analysis: {
    display: "analysis",
    validate: isAnalysisResult,
    needs: (source) => [
      ["bar", "line", "pie", "donut"].includes(source?.presentation?.requested) &&
        {show: "chart", error: (id) => `Source ${id} has an explicit chart request; include its Analysis view.`},
      source?.presentation?.task === "ranking" && source?.dataset?.rows?.length > 1 &&
        {show: "rows", error: (id) => `Source ${id} is a ranking; show its selected rows in Analysis or DataTable.`},
    ].filter(Boolean),
  },
  draft: {display: "edit_draft", validate: isEditDraft, needs: () => []},
});
