import {z} from "../../schema.js";

export default {
  slot: "views",
  description: "Alternative views of the same response, such as chart and details.",
  props: (slot) => z.object({items: z.array(slot("view")).min(1).max(5)}),
};
