import {fromSource} from "../../schema.js";

export default {
  slot: "content",
  source: "analysis",
  primary: true,
  shows: ["rows"],
  description: "Visible detail table for an analysis ui_ref, preserving IDs and selected rows.",
  props: fromSource,
};
