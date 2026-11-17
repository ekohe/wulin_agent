import {z} from "../../schema.js";

export default {
  slot: "view",
  description: "One labelled view in Tabs.",
  props: (slot) => z.object({label: z.string().max(80), children: z.array(slot("content", "group")).max(12)}),
};
