import {z} from "../../schema.js";

export default {
  slot: "group",
  inline: true,
  description: "Group related information under a short title. Primary Analysis and DraftEditor already own their surfaces; avoid a second title around a single result.",
  props: (slot) => z.object({title: z.string().max(150), children: z.array(slot("content")).max(12)}),
};
