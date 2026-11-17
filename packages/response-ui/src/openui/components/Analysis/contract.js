import {fromSource} from "../../schema.js";

export default {
  slot: "content",
  source: "analysis",
  primary: true,
  owns: true,
  shows: ["chart", "rows"],
  description: "Authoritative chart with conclusions, scope, totals, warnings and folded accessible data. Use the exact trusted source reference. Prefer standalone Analysis; do not repeat these facts in sibling Summary, DataTable, Scope or prose. Use Tabs for requested alternative views.",
  props: fromSource,
};
