import {z} from "../../schema.js";

export default {
  slot: "content",
  order: "prose",
  note: (props) => props.text,
  description: "Short explanatory text. Never restate editable values or recompute business totals.",
  props: () => z.object({text: z.string().max(2000)}),
};
