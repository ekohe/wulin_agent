import {fromSource} from "../../schema.js";

export default {
  slot: "content",
  source: "draft",
  description: "Stable instructions for a draft ui_ref. Use with DraftEditor instead of Text or FollowUp; never freeze draft values or submission status in generated prose.",
  props: fromSource,
};
