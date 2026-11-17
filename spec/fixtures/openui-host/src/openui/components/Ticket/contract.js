import {fromSource} from "@wulin/response-ui/openui-schema";

export default {
  slot: "content",
  source: "ticket",
  primary: true,
  description: "One support ticket from a ticket ui_ref.",
  props: fromSource,
};
