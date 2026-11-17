import {fromSource} from "../../schema.js";

export default {
  slot: "content",
  source: "analysis",
  primary: true,
  description: "Trusted analytical conclusions calculated from the actual source, including ranking leaders and eligible selected share. Analysis already includes these facts before its chart; use standalone Summary with a table or other layout, not as a duplicate after Analysis.",
  props: fromSource,
};
