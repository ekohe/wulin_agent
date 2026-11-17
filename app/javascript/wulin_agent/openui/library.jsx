import {createResponseLibrary} from "../../../../packages/response-ui/src/openui/index.js";
import renderers from "./generated/renderers.js";

export const uiLibrary = createResponseLibrary(renderers);
