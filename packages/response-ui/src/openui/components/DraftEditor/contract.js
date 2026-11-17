import {fromSource} from "../../schema.js";

export default {
  slot: "content",
  source: "draft",
  primary: true,
  host: true,
  description: "Complete durable editor for a prepare tool ui_ref: save, validate, preview, confirm and cancel. Never reconstruct its fields or submit controls.",
  props: fromSource,
};
