import {z} from "@wulin/response-ui/openui-schema";

export default {
  slot: "content",
  order: "prose",
  description: "A highlighted tip. Prefer Notice for warnings.",
  props: () => z.object({text: z.string().max(200)}),
};
