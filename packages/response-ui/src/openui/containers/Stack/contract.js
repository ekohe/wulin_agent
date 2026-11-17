import {z} from "../../schema.js";

export default {
  root: true,
  description: "Root response layout; reference separately defined children for progressive rendering.",
  props: (slot) => z.object({children: z.array(slot("content", "group", "views")).min(1).max(20)}),
};
