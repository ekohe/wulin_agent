import {z} from "../../schema.js";

export default {
  slot: "content",
  order: "actions",
  host: true,
  description: "A user-clicked follow-up question; starts a new conversation turn and does not directly execute business operations.",
  props: () => z.object({label: z.string().min(1).max(100), prompt: z.string().min(1).max(1000)}),
};
