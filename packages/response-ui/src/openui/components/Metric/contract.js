import {sourceRef, z} from "../../schema.js";

export default {
  slot: "content",
  source: "analysis",
  primary: true,
  check: (props, source) => Number.isFinite(source?.dataset?.[props.metric]) ? null : "Metric is not available for this dataset.",
  description: "Read an authoritative metric from an analysis ui_ref. No model-authored numbers.",
  props: () => z.object({source: sourceRef, metric: z.enum(["total", "selected_total", "group_count"])}),
};
