import {z} from "../../schema.js";

export default {
  slot: "content",
  order: (props) => props.level === "warning" ? "alert" : "prose",
  note: (props) => props.level === "info" ? props.text : null,
  description: "A short assistant explanation or warning. Clearly marked as assistant-authored; never use for draft status, editable values or write actions.",
  props: () => z.object({level: z.enum(["info", "warning"]), text: z.string().min(1).max(1000)}),
};
